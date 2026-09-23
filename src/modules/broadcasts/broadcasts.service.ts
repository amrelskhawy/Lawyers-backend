import { BroadcastAudience, BroadcastDeliveryStatus, Prisma, Role } from "@prisma/client";
import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { driveService } from "../../core/services/google/drive.js";
import { ensureProfileImagesFolder } from "../../core/services/google/profile-images-folder.js";
import { checkMessagesStatus, sendWhatsAppFile, sendWhatsAppMessage } from "../../core/services/waapi/waapi.service.js";
import { fixFileNameEncoding } from "../../core/utils/wa-file.js";
import { buildMeta, parseListQuery } from "../../core/utils/pagination.js";

type MediaFile = { originalname: string; buffer: Buffer; mimetype: string };
type BroadcastInput = { label?: string; message?: string; search?: string; roles?: string[]; role?: string; file?: MediaFile };
type Recipient = { id: string; name: string; phone: string | null };

const roleValues = new Set(Object.values(Role));

/** WhatsApp's own per-type caps (Meta docs) — enforced here since multer only knows one flat limit. */
const MEDIA_SIZE_LIMITS = [
    { test: (mime: string) => mime.startsWith("image/"), max: 5 * 1024 * 1024, label: "الصورة" },
    { test: (mime: string) => mime.startsWith("video/"), max: 16 * 1024 * 1024, label: "الفيديو" },
    { test: (mime: string) => mime === "application/pdf", max: 100 * 1024 * 1024, label: "الملف" },
];

function assertSupportedMedia(file: MediaFile) {
    const rule = MEDIA_SIZE_LIMITS.find(({ test }) => test(file.mimetype));
    if (!rule) throw new AppResponse(false, "BROADCAST_MEDIA_UNSUPPORTED", null, 400);
    if (file.buffer.byteLength > rule.max) {
        throw new AppResponse(false, "BROADCAST_MEDIA_TOO_LARGE", null, 400);
    }
}

function safeFailureReason(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    const httpCode = message.match(/^WAAPI .* failed \((\d{3})\)/);
    if (httpCode) return `WAAPI HTTP ${httpCode[1]}`;
    const providerCode = message.match(/^WAAPI .* failed \(status: .*, code: (\d{3}|\?)\)/);
    if (providerCode) return `WAAPI rejected (code ${providerCode[1]})`;
    return "WhatsApp request failed";
}

/** Sends a single announcement to every matching phone number, once per number. */
export class BroadcastsService {
    async sendToUsers(input: BroadcastInput) {
        const filters: Prisma.UserWhereInput[] = [];
        const requestedRoles = (input.roles ?? []).filter((role): role is Role => roleValues.has(role as Role));
        if (input.roles && (input.roles.length === 0 || requestedRoles.length !== input.roles.length)) {
            throw new AppResponse(false, "BROADCAST_INVALID_ROLES", null, 400);
        }
        if (requestedRoles.length) filters.push({ role: { in: requestedRoles } });
        if (input.role) {
            const pageRole = input.role.toUpperCase() as Role;
            if (!roleValues.has(pageRole)) throw new AppResponse(false, "BROADCAST_INVALID_ROLE", null, 400);
            filters.push({ role: pageRole });
        }
        if (input.search?.trim()) {
            const search = input.search.trim();
            filters.push({ OR: [
                { name: { contains: search, mode: "insensitive" } },
                { nameAr: { contains: search, mode: "insensitive" } },
                { nameEn: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
                { phone: { contains: search, mode: "insensitive" } },
            ] });
        }
        const users = await prisma.user.findMany({
            where: filters.length ? { AND: filters } : undefined,
            select: { id: true, name: true, phone: true },
        });
        return this.deliver(users, BroadcastAudience.USER, input);
    }

    async sendToCustomers(input: BroadcastInput) {
        const filters: Prisma.CustomerWhereInput[] = [{ isDeleted: false }];
        if (input.search?.trim()) {
            const search = input.search.trim();
            filters.push({ OR: [
                { fullName: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
                { phone: { contains: search, mode: "insensitive" } },
                { location: { contains: search, mode: "insensitive" } },
            ] });
        }
        const customers = await prisma.customer.findMany({
            where: { AND: filters },
            select: { id: true, fullName: true, phone: true },
        });
        return this.deliver(customers.map(({ id, fullName, phone }) => ({ id, name: fullName, phone })), BroadcastAudience.CUSTOMER, input);
    }

    async listDeliveries(query: Record<string, unknown>) {
        const q = parseListQuery(query);
        const audience = query.audience;
        if (audience && audience !== "USER" && audience !== "CUSTOMER") {
            throw new AppResponse(false, "BROADCAST_INVALID_AUDIENCE", null, 400);
        }
        const status = query.status;
        if (status && !Object.values(BroadcastDeliveryStatus).includes(status as BroadcastDeliveryStatus)) {
            throw new AppResponse(false, "BROADCAST_INVALID_STATUS", null, 400);
        }
        const where: Prisma.BroadcastDeliveryWhereInput = {
            ...(audience ? { broadcast: { audience: audience as BroadcastAudience } } : {}),
            ...(status ? { status: status as BroadcastDeliveryStatus } : {}),
            ...(q.search ? { OR: [
                { broadcast: { label: { contains: q.search, mode: "insensitive" } } },
                { recipientName: { contains: q.search, mode: "insensitive" } },
                { phone: { contains: q.search, mode: "insensitive" } },
                { messageId: { contains: q.search, mode: "insensitive" } },
            ] } : {}),
        };
        const [total, rows] = await Promise.all([
            prisma.broadcastDelivery.count({ where }),
            prisma.broadcastDelivery.findMany({
                where,
                include: { broadcast: { select: { id: true, label: true, audience: true, createdAt: true } } },
                orderBy: { createdAt: "desc" },
                skip: q.skip,
                take: q.take,
            }),
        ]);
        return { data: rows, meta: buildMeta(total, q.page, q.limit) };
    }

    /**
     * Re-checks provider status for the given WAAPI message ids. `SUBMITTED`
     * only means WAAPI accepted the message at send time — the number may
     * still bounce it afterwards, which this is the only way to detect.
     */
    async refreshDeliveryStatuses(messageIds: string[]) {
        const ids = [...new Set(messageIds.filter(Boolean))];
        if (!ids.length) return [];

        const statuses = await checkMessagesStatus(ids);
        const updates = await Promise.all(
            statuses.map(async ({ message_id, status }) => {
                const data: Prisma.BroadcastDeliveryUpdateManyMutationInput =
                    status === "failed"
                        ? { status: "FAILED", providerStatus: status, failureReason: "WAAPI: تعذر تسليم الرسالة" }
                        : { providerStatus: status };
                const { count } = await prisma.broadcastDelivery.updateMany({
                    where: { messageId: message_id, status: { not: "FAILED" } },
                    data,
                });
                return count ? { messageId: message_id, status: status === "failed" ? "FAILED" : undefined, providerStatus: status } : null;
            }),
        );
        return updates.filter((update): update is NonNullable<typeof update> => update !== null);
    }

    private async deliver(people: Recipient[], audience: BroadcastAudience, input: BroadcastInput) {
        const label = input.label?.trim() ?? "";
        if (!label || label.length > 120) throw new AppResponse(false, "BROADCAST_LABEL_REQUIRED", null, 400);
        const message = input.message?.trim() ?? "";
        if (!message && !input.file) throw new AppResponse(false, "BROADCAST_CONTENT_REQUIRED", null, 400);

        const byPhone = new Map<string, Recipient>();
        for (const person of people) {
            const phone = person.phone?.trim();
            if (phone && !byPhone.has(phone)) byPhone.set(phone, { ...person, phone });
        }
        const recipients = [...byPhone.values()];
        if (!recipients.length) throw new AppResponse(false, "BROADCAST_NO_RECIPIENTS", null, 400);

        let driveFileId: string | undefined;
        let publicUrl: string | undefined;
        let sent = 0;
        let failed = 0;
        let broadcastId: string | undefined;
        try {
            if (input.file) {
                assertSupportedMedia(input.file);
                const folderId = await ensureProfileImagesFolder();
                const fileName = `broadcast-${Date.now()}-${fixFileNameEncoding(input.file.originalname).replace(/[^\w.\-]+/g, "_").slice(-80)}`;
                const uploaded = await driveService.uploadBuffer(fileName, input.file.buffer, folderId, input.file.mimetype);
                if (!uploaded.id) throw new AppResponse(false, "DRIVE_UPLOAD_FAILED", null, 500);
                driveFileId = uploaded.id;
                publicUrl = await driveService.makePublic(driveFileId);
                publicUrl += `&filename=${encodeURIComponent(fileName)}`;
            }

            const broadcast = await prisma.broadcast.create({
                data: {
                    label,
                    audience,
                    deliveries: { create: recipients.map((person) => ({
                        recipientId: person.id,
                        recipientName: person.name,
                        phone: person.phone!,
                    })) },
                },
                select: { id: true },
            });
            broadcastId = broadcast.id;

            for (const person of recipients) {
                const phone = person.phone!;
                let result;
                try {
                    result = publicUrl
                        ? await sendWhatsAppFile(phone, publicUrl, message || undefined)
                        : await sendWhatsAppMessage(phone, message);
                } catch (error: any) {
                    failed++;
                    const reason = safeFailureReason(error);
                    await prisma.broadcastDelivery.update({
                        where: { broadcastId_phone: { broadcastId, phone } },
                        data: { status: "FAILED", failureReason: reason },
                    });
                    continue;
                }
                await prisma.broadcastDelivery.update({
                    where: { broadcastId_phone: { broadcastId, phone } },
                    data: {
                        status: "SUBMITTED",
                        messageId: result.data?.message_id != null ? String(result.data.message_id) : null,
                        providerStatus: result.data?.status ?? result.message_status ?? null,
                    },
                });
                sent++;
            }
        } finally {
            if (driveFileId) {
                await driveService.deleteFile(driveFileId).catch((error) =>
                    console.error("Broadcast media cleanup failed:", error),
                );
            }
        }

        return { broadcastId, recipients: recipients.length, sent, failed };
    }
}
