import { beforeEach, describe, expect, it, vi } from "vitest";

const signature = { id: "sig-1", fileName: "signature.png", driveFileId: "drive-1", mimeType: "image/png", createdAt: new Date() };
const prismaMock = { signature: { findMany: vi.fn(), findUnique: vi.fn(), delete: vi.fn() } };
const downloadFile = vi.fn();
const deleteFile = vi.fn();
vi.mock("../../core/db/prisma.js", () => ({ default: prismaMock }));
vi.mock("../../core/services/google/drive.js", () => ({ driveService: { downloadFile, deleteFile } }));
vi.mock("../../core/services/google/signatures-folder.js", () => ({ ensureSignaturesFolder: vi.fn() }));

let service: import("./signatures.service.js").SignatureService;
beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    const { SignatureService } = await import("./signatures.service.js");
    service = new SignatureService();
    prismaMock.signature.findMany.mockResolvedValue([signature]);
    prismaMock.signature.findUnique.mockResolvedValue(signature);
    prismaMock.signature.delete.mockResolvedValue(signature);
    downloadFile.mockResolvedValue(Buffer.from("signature-image"));
    deleteFile.mockResolvedValue(undefined);
});

describe("signature image cache", () => {
    it("shares one Drive download across simultaneous and repeated list requests", async () => {
        const lists = await Promise.all([service.list(), service.list()]);
        expect(lists[0]).toEqual(lists[1]);
        expect(lists[0][0].dataUrl).toBe("data:image/png;base64,c2lnbmF0dXJlLWltYWdl");
        await service.list();
        expect(downloadFile).toHaveBeenCalledTimes(1);
    });

    it("retries failed downloads rather than caching an unavailable signature", async () => {
        downloadFile.mockRejectedValueOnce(new Error("Drive unavailable"));
        const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
        try {
            expect(await service.list()).toEqual([]);
            expect(await service.list()).toHaveLength(1);
            expect(downloadFile).toHaveBeenCalledTimes(2);
        } finally {
            consoleError.mockRestore();
        }
    });

    it("evicts the cached image when its signature is removed", async () => {
        await service.list();
        await service.remove(signature.id);
        await service.list();
        expect(downloadFile).toHaveBeenCalledTimes(2);
        expect(prismaMock.signature.delete).toHaveBeenCalledWith({ where: { id: signature.id } });
    });
});
