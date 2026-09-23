import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
    user: { findMany: vi.fn() },
    customer: { findMany: vi.fn() },
    broadcast: { create: vi.fn() },
    broadcastDelivery: { update: vi.fn(), updateMany: vi.fn(), count: vi.fn(), findMany: vi.fn() },
};
const sendWhatsAppMessage = vi.fn();
const sendWhatsAppFile = vi.fn();
const checkMessagesStatus = vi.fn();

vi.mock("../../core/db/prisma.js", () => ({ default: prismaMock }));
vi.mock("../../core/services/waapi/waapi.service.js", () => ({
    sendWhatsAppMessage,
    sendWhatsAppFile,
    checkMessagesStatus,
}));
vi.mock("../../core/services/google/drive.js", () => ({ driveService: {} }));
vi.mock("../../core/services/google/profile-images-folder.js", () => ({ ensureProfileImagesFolder: vi.fn() }));

const { BroadcastsService } = await import("./broadcasts.service.js");
const service = new BroadcastsService();

beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.broadcast.create.mockResolvedValue({ id: "broadcast-1" });
    prismaMock.broadcastDelivery.update.mockResolvedValue({});
});

describe("broadcast delivery tracking", () => {
    it("stores only identifiers and provider outcomes per recipient", async () => {
        prismaMock.user.findMany.mockResolvedValue([
            { id: "u1", name: "Ali", phone: "966500000001" },
            { id: "u2", name: "Nora", phone: "966500000002" },
        ]);
        sendWhatsAppMessage
            .mockResolvedValueOnce({ message_status: "Success", data: { message_id: 42762, status: "sent" } })
            .mockRejectedValueOnce(new Error('WAAPI send message failed (400): {"message":"secret text"}'));

        const result = await service.sendToUsers({ label: "التهنئة", message: "secret text", roles: ["LAWYER"] });

        expect(result).toEqual({ broadcastId: "broadcast-1", recipients: 2, sent: 1, failed: 1 });
        const created = prismaMock.broadcast.create.mock.calls[0][0].data;
        expect(created.label).toBe("التهنئة");
        expect(created.deliveries.create).toEqual([
            { recipientId: "u1", recipientName: "Ali", phone: "966500000001" },
            { recipientId: "u2", recipientName: "Nora", phone: "966500000002" },
        ]);
        expect(JSON.stringify(created)).not.toContain("secret text");
        expect(prismaMock.broadcastDelivery.update).toHaveBeenNthCalledWith(1, {
            where: { broadcastId_phone: { broadcastId: "broadcast-1", phone: "966500000001" } },
            data: { status: "SUBMITTED", messageId: "42762", providerStatus: "sent" },
        });
        expect(prismaMock.broadcastDelivery.update).toHaveBeenNthCalledWith(2, {
            where: { broadcastId_phone: { broadcastId: "broadcast-1", phone: "966500000002" } },
            data: { status: "FAILED", failureReason: "WAAPI HTTP 400" },
        });
    });
});

describe("refreshDeliveryStatuses", () => {
    it("does nothing when no message ids are given", async () => {
        await expect(service.refreshDeliveryStatuses([])).resolves.toEqual([]);
        expect(checkMessagesStatus).not.toHaveBeenCalled();
    });

    it("marks a submitted delivery FAILED when WAAPI now reports a bounce", async () => {
        checkMessagesStatus.mockResolvedValue([
            { message_id: "wa-1", status: "delivered" },
            { message_id: "wa-2", status: "failed" },
        ]);
        prismaMock.broadcastDelivery.updateMany.mockResolvedValue({ count: 1 });

        const updates = await service.refreshDeliveryStatuses(["wa-1", "wa-2"]);

        expect(checkMessagesStatus).toHaveBeenCalledWith(["wa-1", "wa-2"]);
        expect(prismaMock.broadcastDelivery.updateMany).toHaveBeenNthCalledWith(1, {
            where: { messageId: "wa-1", status: { not: "FAILED" } },
            data: { providerStatus: "delivered" },
        });
        expect(prismaMock.broadcastDelivery.updateMany).toHaveBeenNthCalledWith(2, {
            where: { messageId: "wa-2", status: { not: "FAILED" } },
            data: { status: "FAILED", providerStatus: "failed", failureReason: "WAAPI: تعذر تسليم الرسالة" },
        });
        expect(updates).toEqual([
            { messageId: "wa-1", status: undefined, providerStatus: "delivered" },
            { messageId: "wa-2", status: "FAILED", providerStatus: "failed" },
        ]);
    });

    it("skips rows already FAILED or otherwise unmatched", async () => {
        checkMessagesStatus.mockResolvedValue([{ message_id: "wa-3", status: "failed" }]);
        prismaMock.broadcastDelivery.updateMany.mockResolvedValue({ count: 0 });

        await expect(service.refreshDeliveryStatuses(["wa-3"])).resolves.toEqual([]);
    });
});
