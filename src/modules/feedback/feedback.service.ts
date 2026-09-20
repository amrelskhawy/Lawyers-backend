import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { parseListQuery, buildMeta } from "../../core/utils/pagination.js";
import { CreateFeedbackPayload } from "./feedback.types.js";

export class FeedbackService {
  /** Public, unauthenticated submission — always lands as PENDING. */
  async create(payload: CreateFeedbackPayload) {
    return prisma.feedback.create({
      data: {
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        message: payload.message,
        rating: payload.rating ?? null,
      },
    });
  }

  /**
   * Public homepage feed — only APPROVED feedback, and only the fields safe
   * to show visitors (no email/phone).
   */
  async listApproved(limit = 20) {
    return prisma.feedback.findMany({
      where: { status: "APPROVED" },
      orderBy: { reviewedAt: "desc" },
      take: limit,
      select: {
        id: true,
        name: true,
        message: true,
        rating: true,
        createdAt: true,
      },
    });
  }

  /** Admin/moderator list, filterable by status, paginated. */
  async list(query: Record<string, unknown>) {
    const q = parseListQuery(query, { defaultSortBy: "createdAt", defaultSortOrder: "desc" });

    const where: any = {};
    const status = typeof query.status === "string" ? query.status : "";
    if (status && ["PENDING", "APPROVED", "REJECTED"].includes(status)) {
      where.status = status;
    }
    if (q.search) {
      where.OR = [
        { name: { contains: q.search, mode: "insensitive" } },
        { email: { contains: q.search, mode: "insensitive" } },
        { phone: { contains: q.search, mode: "insensitive" } },
        { message: { contains: q.search, mode: "insensitive" } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.feedback.count({ where }),
      prisma.feedback.findMany({
        where,
        orderBy: q.sortBy ? { [q.sortBy]: q.sortOrder } : { createdAt: "desc" },
        skip: q.skip,
        take: q.take,
        include: { reviewedBy: { select: { id: true, name: true } } },
      }),
    ]);

    return { data, meta: buildMeta(total, q.page, q.limit) };
  }

  private async setStatus(id: string, status: "APPROVED" | "REJECTED", reviewerId: string) {
    const existing = await prisma.feedback.findUnique({ where: { id } });
    if (!existing) {
      throw new AppResponse(false, "FEEDBACK_NOT_FOUND", null, 404);
    }

    return prisma.feedback.update({
      where: { id },
      data: { status, reviewedById: reviewerId, reviewedAt: new Date() },
    });
  }

  approve(id: string, reviewerId: string) {
    return this.setStatus(id, "APPROVED", reviewerId);
  }

  reject(id: string, reviewerId: string) {
    return this.setStatus(id, "REJECTED", reviewerId);
  }

  async remove(id: string) {
    const existing = await prisma.feedback.findUnique({ where: { id } });
    if (!existing) {
      throw new AppResponse(false, "FEEDBACK_NOT_FOUND", null, 404);
    }
    await prisma.feedback.delete({ where: { id } });
    return { id };
  }

  async removeMany(ids: string[]) {
    const result = await prisma.feedback.deleteMany({ where: { id: { in: ids } } });
    return { deletedCount: result.count };
  }
}
