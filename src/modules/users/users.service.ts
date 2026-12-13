import { CaseAssignmentStatus, Prisma, Role } from "@prisma/client";
import bcrypt from "bcrypt";
import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { buildMeta, parseListQuery, PageMeta } from "../../core/utils/pagination.js";
import { CreateUserPayload, UpdateUserPayload } from "./users.types.js";
import { driveService } from "../../core/services/google/drive.js";
import { ensureProfileImagesFolder } from "../../core/services/google/profile-images-folder.js";
import { SESSION_TTL_MS } from "../../core/utils/token.js";

const USER_SELECT = {
    id: true,
    name: true,
    nameAr: true,
    nameEn: true,
    phone: true,
    location: true,
    picture: true,
    email: true,
    role: true,
    isVerified: true,
    lastLoginAt: true,
    lastLogoutAt: true,
    createdAt: true,
    updatedAt: true,
} as const;

/** Derive `isLoggedIn`: last login is within the session lifetime and not followed by a logout. */
const withLoginStatus = <T extends { lastLoginAt: Date | null; lastLogoutAt: Date | null }>(user: T) => {
    const { lastLoginAt, lastLogoutAt } = user;
    const isLoggedIn =
        !!lastLoginAt &&
        Date.now() - lastLoginAt.getTime() < SESSION_TTL_MS &&
        (!lastLogoutAt || lastLogoutAt < lastLoginAt);
    return { ...user, isLoggedIn };
};

export class UsersService {
    /**
     * Upload a profile image to the shared Drive folder, make it public, and
     * return a URL that renders inline in an `<img>`. The returned URL is what
     * the caller stores on `User.picture`.
     */
    async uploadProfileImage(file: Express.Multer.File) {
        if (!file.mimetype.startsWith("image/")) {
            throw new AppResponse(false, "IMAGE_INVALID_TYPE", null, 400);
        }

        const folderId = await ensureProfileImagesFolder();
        const safeName = file.originalname.replace(/[^\w.\-]+/g, "_").slice(-80);
        const fileName = `profile-${Date.now()}-${safeName}`;

        const uploaded = await driveService.uploadBuffer(
            fileName,
            file.buffer,
            folderId,
            file.mimetype,
        );
        if (!uploaded.id) {
            throw new AppResponse(false, "DRIVE_UPLOAD_FAILED", null, 500);
        }

        await driveService.makePublic(uploaded.id);
        // The thumbnail endpoint serves the image inline (the uc?export=download
        // link prompts a download / is blocked for hotlinking in <img>).
        const url = `https://drive.google.com/thumbnail?id=${uploaded.id}&sz=w512`;
        return { url, fileId: uploaded.id };
    }

    async getUserById(id: string) {
        const user = await prisma.user.findUnique({ where: { id }, select: USER_SELECT });
        if (!user) throw new AppResponse(false, "USER_NOT_FOUND", null, 404);
        return withLoginStatus(user);
    }

    /**
     * Attach per-user accepted-case assignment counts (total + by litigation
     * degree) to a set of selected user rows. Closed cases (completedAt set)
     * are excluded so counts reflect only open accepted cases.
     */
    private async enrichWithCaseCounts<
        T extends { id: string; lastLoginAt: Date | null; lastLogoutAt: Date | null },
    >(users: T[]) {
        const userIds = users.map((u) => u.id);
        if (userIds.length === 0) return [];

        // Count accepted case assignments per user across both the lawyer slot
        // (preferredLawyer/assignmentStatus) and the consultant slot
        // (consultant/consultantAssignmentStatus), broken down by litigation
        // degree (caseDegree, null = not set yet).
        const [lawyerCounts, consultantCounts, lawyerClosed, consultantClosed] = await Promise.all([
            prisma.case.groupBy({
                by: ["preferredLawyerId", "caseDegree"],
                where: {
                    preferredLawyerId: { in: userIds },
                    assignmentStatus: CaseAssignmentStatus.ACCEPTED,
                    completedAt: null,
                    isDeleted: false,
                },
                _count: { _all: true },
            }),
            prisma.case.groupBy({
                by: ["consultantId", "caseDegree"],
                where: {
                    consultantId: { in: userIds },
                    consultantAssignmentStatus: CaseAssignmentStatus.ACCEPTED,
                    completedAt: null,
                    isDeleted: false,
                },
                _count: { _all: true },
            }),
            // Closed (completed) accepted cases per user — counterpart to the open
            // counts above, surfaced as its own badge.
            prisma.case.groupBy({
                by: ["preferredLawyerId"],
                where: {
                    preferredLawyerId: { in: userIds },
                    assignmentStatus: CaseAssignmentStatus.ACCEPTED,
                    completedAt: { not: null },
                    isDeleted: false,
                },
                _count: { _all: true },
            }),
            prisma.case.groupBy({
                by: ["consultantId"],
                where: {
                    consultantId: { in: userIds },
                    consultantAssignmentStatus: CaseAssignmentStatus.ACCEPTED,
                    completedAt: { not: null },
                    isDeleted: false,
                },
                _count: { _all: true },
            }),
        ]);

        const countMap = new Map<string, number>();
        const degreeMap = new Map<string, Record<string, number>>();
        const add = (userId: string | null, degree: string | null, count: number) => {
            if (!userId) return;
            countMap.set(userId, (countMap.get(userId) ?? 0) + count);
            const byDegree = degreeMap.get(userId) ?? {};
            const key = degree ?? "UNASSIGNED";
            byDegree[key] = (byDegree[key] ?? 0) + count;
            degreeMap.set(userId, byDegree);
        };
        for (const row of lawyerCounts) {
            add(row.preferredLawyerId, row.caseDegree, row._count._all);
        }
        for (const row of consultantCounts) {
            add(row.consultantId, row.caseDegree, row._count._all);
        }

        const closedMap = new Map<string, number>();
        const addClosed = (userId: string | null, count: number) => {
            if (!userId) return;
            closedMap.set(userId, (closedMap.get(userId) ?? 0) + count);
        };
        for (const row of lawyerClosed) addClosed(row.preferredLawyerId, row._count._all);
        for (const row of consultantClosed) addClosed(row.consultantId, row._count._all);

        return users.map((u) => ({
            ...withLoginStatus(u),
            acceptedCasesCount: countMap.get(u.id) ?? 0,
            acceptedCasesByDegree: degreeMap.get(u.id) ?? {},
            closedCasesCount: closedMap.get(u.id) ?? 0,
        }));
    }

    async getAllUsers(role?: string) {
        const users = await prisma.user.findMany({
            select: USER_SELECT,
            where: role ? { role: role.toUpperCase() as Role } : undefined,
            orderBy: { createdAt: "desc" },
        });

        return this.enrichWithCaseCounts(users);
    }

    /**
     * Opt-in paginated list. When the request has `page` or `limit`, returns one
     * page plus {@link PageMeta}; otherwise returns the full enriched array with
     * `meta = null` (preserving non-dashboard callers).
     */
    async listUsers(
        query: Record<string, unknown>,
        roleParam?: string,
    ): Promise<{ data: unknown[]; meta: PageMeta | null }> {
        const q = parseListQuery(query);
        const orderField = q.sortBy && ['nameAr', 'nameEn', 'name', 'email', 'phone', 'role', 'createdAt', 'lastLoginAt'].includes(q.sortBy) ? q.sortBy : 'createdAt';

        const role = roleParam ?? (typeof query.role === "string" ? query.role : undefined);

        const andFilters: Prisma.UserWhereInput[] = [];
        if (role) andFilters.push({ role: role.toUpperCase() as Role });
        if (q.search) {
            andFilters.push({
                OR: [
                    { name: { contains: q.search, mode: "insensitive" } },
                    { nameAr: { contains: q.search, mode: "insensitive" } },
                    { nameEn: { contains: q.search, mode: "insensitive" } },
                    { email: { contains: q.search, mode: "insensitive" } },
                    { phone: { contains: q.search, mode: "insensitive" } },
                ],
            });
        }
        const where: Prisma.UserWhereInput = andFilters.length ? { AND: andFilters } : {};

        const paginated = query.page !== undefined || query.limit !== undefined;

        if (paginated) {
            const total = await prisma.user.count({ where });
            const users = await prisma.user.findMany({
                where,
                select: USER_SELECT,
                orderBy: [{ [orderField]: q.sortOrder }, { id: "asc" }],
                skip: q.skip,
                take: q.take,
            });
            const data = await this.enrichWithCaseCounts(users);
            return { data, meta: buildMeta(total, q.page, q.limit) };
        }

        const users = await prisma.user.findMany({
            where,
            select: USER_SELECT,
            orderBy: { createdAt: "desc" },
        });
        const data = await this.enrichWithCaseCounts(users);
        return { data, meta: null };
    }

    async createUser(data: CreateUserPayload) {
        const exists = await prisma.user.findUnique({ where: { email: data.email } });
        if (exists) throw new AppResponse(false, "AUTH_USER_ALREADY_EXISTS", null, 409);

        const { password, ...rest } = data;
        return prisma.user.create({
            data: { ...rest, password: await bcrypt.hash(password, 10), isVerified: true },
            select: USER_SELECT,
        });
    }

    async updateUser(id: string, data: UpdateUserPayload) {
        const user = await prisma.user.findUnique({ where: { id } });
        if (!user) throw new AppResponse(false, "USER_NOT_FOUND", null, 404);

        const { password, ...rest } = data;
        const updateData = {
            ...rest,
            ...(password && { password: await bcrypt.hash(password, 10) }),
        };

        return prisma.user.update({ where: { id }, data: updateData, select: USER_SELECT });
    }

    async deleteUser(id: string) {
        const user = await prisma.user.findUnique({ where: { id } });
        if (!user) throw new AppResponse(false, "USER_NOT_FOUND", null, 404);
        return prisma.user.delete({ where: { id } });
    }

    async deleteMultipleUsers(ids: string[]) {
        const { count } = await prisma.user.deleteMany({ where: { id: { in: ids } } });
        return { deletedCount: count };
    }
}
