import { describe, it, expect, vi, beforeEach } from "vitest";

const prismaMock = {
    signingDocument: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
    },
    customer: { findUnique: vi.fn() },
};
const uploadBuffer = vi.fn();
const deleteFile = vi.fn();
const downloadFile = vi.fn();
const ensureCustomerFolder = vi.fn();
const sendDocument = vi.fn();

vi.mock("../../core/db/prisma.js", () => ({ default: prismaMock }));
vi.mock("../../core/services/google/drive.js", () => ({ driveService: { uploadBuffer, deleteFile, downloadFile } }));
vi.mock("../../core/services/google/customer-folder.js", () => ({ ensureCustomerFolder }));
vi.mock("../customers/customers.service.js", () => ({
    CustomerService: class {
        sendDocument = sendDocument;
    },
}));

const { SigningDocumentService } = await import("./signing-documents.service.js");
const service = new SigningDocumentService();
const query = { page: 1, limit: 10, skip: 0, take: 10, search: "", sortOrder: "desc" as const };
const pdf = { originalname: "contract.pdf", buffer: Buffer.from("pdf"), mimetype: "application/pdf", size: 3 };
const stored = {
    id: "d1",
    customerId: "cust1",
    originalName: "contract.pdf",
    originalMime: "application/pdf",
    originalDriveId: "drive-original",
    signedDriveId: null as string | null,
};

beforeEach(() => {
    vi.clearAllMocks();
    ensureCustomerFolder.mockResolvedValue("folder1");
    uploadBuffer.mockResolvedValue({ id: "drive-new" });
    deleteFile.mockResolvedValue(undefined);
});

describe("SigningDocumentService.list", () => {
    it("counts all, pending and signed documents for the same filters", async () => {
        prismaMock.signingDocument.findMany.mockResolvedValue([]);
        prismaMock.signingDocument.count.mockResolvedValueOnce(3).mockResolvedValueOnce(5).mockResolvedValueOnce(2);

        const { meta } = await service.list({ query, status: "pending" });

        expect(meta).toMatchObject({ total: 3, counts: { all: 5, pending: 3, signed: 2 } });
        const { where } = prismaMock.signingDocument.findMany.mock.calls[0][0];
        expect(where.AND[1]).toEqual({ signedDriveId: null });
    });

    it("filters by search, file kind, channel and sender", async () => {
        prismaMock.signingDocument.findMany.mockResolvedValue([]);
        prismaMock.signingDocument.count.mockResolvedValue(0);

        await service.list({ query: { ...query, search: "عقد" }, kind: "image", sentVia: "EMAIL", sentById: "u1" });

        const { where } = prismaMock.signingDocument.findMany.mock.calls[0][0];
        expect(where).toMatchObject({
            originalMime: { startsWith: "image/" },
            sentVia: "EMAIL",
            sentById: "u1",
        });
        expect(where.OR).toHaveLength(2);
    });
});

describe("SigningDocumentService.create", () => {
    it("uploads the original to the client's folder and records it", async () => {
        prismaMock.customer.findUnique.mockResolvedValue({ isDeleted: false });
        prismaMock.signingDocument.create.mockResolvedValue({ id: "d1" });

        await service.create("cust1", pdf, "u1");

        expect(uploadBuffer).toHaveBeenCalledWith("contract.pdf", pdf.buffer, "folder1", "application/pdf");
        expect(prismaMock.signingDocument.create.mock.calls[0][0].data).toMatchObject({
            customerId: "cust1",
            sentById: "u1",
            originalDriveId: "drive-new",
            originalSize: 3,
        });
    });

    it("rejects file types the client can't sign", async () => {
        prismaMock.customer.findUnique.mockResolvedValue({ isDeleted: false });

        await expect(service.create("cust1", { ...pdf, originalname: "song.mp3" }, "u1")).rejects.toMatchObject({
            message: "SIGNING_DOCUMENT_UNSUPPORTED_TYPE",
        });
        expect(uploadBuffer).not.toHaveBeenCalled();
    });

    it("rejects a deleted client", async () => {
        prismaMock.customer.findUnique.mockResolvedValue({ isDeleted: true });

        await expect(service.create("cust1", pdf, "u1")).rejects.toMatchObject({ message: "CUSTOMER_NOT_FOUND" });
    });

    it("signs a document with no client yet, stored under the case-reports root", async () => {
        process.env.GOOGLE_DRIVE_CASE_REPORTS_FOLDER_ID = "root-folder";
        prismaMock.signingDocument.create.mockResolvedValue({ id: "d2" });

        await service.create(null, pdf, "u1");

        expect(prismaMock.customer.findUnique).not.toHaveBeenCalled();
        expect(ensureCustomerFolder).not.toHaveBeenCalled();
        expect(uploadBuffer).toHaveBeenCalledWith("contract.pdf", pdf.buffer, "root-folder", "application/pdf");
        expect(prismaMock.signingDocument.create.mock.calls[0][0].data).toMatchObject({ customerId: null });
    });
});

describe("SigningDocumentService.assignCustomer", () => {
    it("assigns a saved document after validating the chosen client", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue({ ...stored, customerId: null });
        prismaMock.customer.findUnique.mockResolvedValue({ isDeleted: false });
        prismaMock.signingDocument.update.mockResolvedValue(stored);

        await service.assignCustomer("d1", "cust1");

        expect(prismaMock.signingDocument.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: "d1" }, data: { customerId: "cust1" },
        }));
        expect(uploadBuffer).not.toHaveBeenCalled();
    });

    it("rejects a deleted client without changing the document", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue(stored);
        prismaMock.customer.findUnique.mockResolvedValue({ isDeleted: true });

        await expect(service.assignCustomer("d1", "deleted")).rejects.toMatchObject({ message: "CUSTOMER_NOT_FOUND" });
        expect(prismaMock.signingDocument.update).not.toHaveBeenCalled();
    });
});

describe("SigningDocumentService.attachSigned", () => {
    it("stores the signed copy and drops the one it replaces", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue({ ...stored, signedDriveId: "drive-old-signed" });
        prismaMock.signingDocument.update.mockResolvedValue({ id: "d1" });

        await service.attachSigned("d1", pdf);

        const { data } = prismaMock.signingDocument.update.mock.calls[0][0];
        expect(data).toMatchObject({ signedDriveId: "drive-new", signedName: "contract.pdf" });
        expect(data.signedAt).toBeInstanceOf(Date);
        expect(deleteFile).toHaveBeenCalledWith("drive-old-signed");
    });
});

describe("SigningDocumentService.send", () => {
    it("refuses to send a document that has no client yet", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue({ ...stored, customerId: null });

        await expect(service.send("d1", "whatsapp")).rejects.toMatchObject({ message: "SIGNING_DOCUMENT_NEEDS_CUSTOMER" });
        expect(sendDocument).not.toHaveBeenCalled();
    });

    it("sends the original from Drive and records the channel", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue(stored);
        downloadFile.mockResolvedValue(Buffer.from("pdf"));
        prismaMock.signingDocument.update.mockResolvedValue({ id: "d1" });

        await service.send("d1", "email");

        expect(sendDocument).toHaveBeenCalledWith(
            "cust1",
            { originalname: "contract.pdf", buffer: Buffer.from("pdf"), mimetype: "application/pdf" },
            undefined,
            "email",
        );
        expect(prismaMock.signingDocument.update.mock.calls[0][0].data).toMatchObject({ sentVia: "EMAIL" });
    });

    it("sends signed bytes with the requested filename and correct extension", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue({ ...stored, signedDriveId: "signed-drive", signedName: "contract-signed.png", signedMime: "image/png" });
        downloadFile.mockResolvedValue(Buffer.from("signed"));
        await service.send("d1", "email", "Client copy.pdf");
        expect(downloadFile).toHaveBeenCalledWith("signed-drive");
        expect(sendDocument).toHaveBeenCalledWith("cust1", { originalname: "Client copy.png", buffer: Buffer.from("signed"), mimetype: "image/png" }, undefined, "email");
    });

    it("uses the signed filename when the optional name is blank", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue({ ...stored, signedDriveId: "signed-drive", signedName: "contract-signed.pdf", signedMime: "application/pdf" });
        downloadFile.mockResolvedValue(Buffer.from("signed"));
        await service.send("d1", "whatsapp", "   ");
        expect(sendDocument.mock.calls[0][1].originalname).toBe("contract-signed.pdf");
    });

    it("leaves the record unsent when delivery fails", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue(stored);
        downloadFile.mockResolvedValue(Buffer.from("pdf"));
        sendDocument.mockRejectedValue(new Error("CUSTOMER_NO_PHONE"));

        await expect(service.send("d1", "whatsapp")).rejects.toThrow("CUSTOMER_NO_PHONE");
        expect(prismaMock.signingDocument.update).not.toHaveBeenCalled();
    });
});

describe("SigningDocumentService.file", () => {
    it("returns the stored signed bytes without requiring a customer", async () => {
        const bytes = Buffer.from("signed PDF with embedded stamp");
        prismaMock.signingDocument.findUnique.mockResolvedValue({ ...stored, customerId: null, signedDriveId: "signed-drive", signedName: "signed.pdf", signedMime: "application/pdf" });
        downloadFile.mockResolvedValue(bytes);
        const result = await service.file("d1", "signed");
        expect(downloadFile).toHaveBeenCalledWith("signed-drive");
        expect(result).toEqual({ name: "signed.pdf", mime: "application/pdf", content: bytes });
        await service.markDownloaded("d1");
        expect(prismaMock.signingDocument.update.mock.calls.at(-1)![0].data.sentVia).toBe("DOWNLOAD");
    });

    it("reports a missing signed copy", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue(stored);

        await expect(service.file("d1", "signed")).rejects.toMatchObject({ message: "SIGNED_COPY_MISSING" });
    });
});

describe("SigningDocumentService.remove", () => {
    it("deletes the record and both Drive files", async () => {
        prismaMock.signingDocument.findUnique.mockResolvedValue({ ...stored, signedDriveId: "drive-signed" });

        await service.remove("d1");

        expect(prismaMock.signingDocument.delete).toHaveBeenCalledWith({ where: { id: "d1" } });
        expect(deleteFile).toHaveBeenCalledWith("drive-original");
        expect(deleteFile).toHaveBeenCalledWith("drive-signed");
    });
});
