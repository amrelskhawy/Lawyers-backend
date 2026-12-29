import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks for external collaborators -------------------------------------
const prismaMock = {
    caseAttachment: {
        findUnique: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        create: vi.fn(),
        findMany: vi.fn(),
    },
    case: { findUnique: vi.fn() },
    caseUploadLink: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    lawyerFeesContract: { findFirst: vi.fn() },
};
const sendWhatsAppFile = vi.fn();
const makePublic = vi.fn();
const uploadBuffer = vi.fn();
const deleteFile = vi.fn();
const ensureCustomerFolder = vi.fn();
const downloadFile = vi.fn();
const sendEmailWithTemplate = vi.fn();

vi.mock("../../core/db/prisma.js", () => ({ default: prismaMock }));
vi.mock("../../core/services/waapi/waapi.service.js", () => ({ sendWhatsAppFile }));
vi.mock("../../core/services/google/drive.js", () => ({
    driveService: { makePublic, uploadBuffer, deleteFile, downloadFile },
}));
vi.mock("../../core/utils/email.js", () => ({ sendEmailWithTemplate }));
vi.mock("../../core/services/google/customer-folder.js", () => ({ ensureCustomerFolder }));

const { AttachmentService } = await import("./attachments.service.js");
const service = new AttachmentService();
const admin = { id: "u1", role: "ADMIN" as const };

const caseRow = {
    id: "c1",
    customerId: "cust1",
    preferredLawyerId: null,
    sessionReceiverId: null,
    isDeleted: false,
    customer: { fullName: "Sara", phone: "966500000000" },
};

beforeEach(() => vi.clearAllMocks());

describe('AttachmentService.downloadImage', () => {
    beforeEach(() => {
        prismaMock.caseAttachment.findUnique.mockResolvedValue({ id: 'image', caseId: 'c1', driveFileId: 'drive1', mimeType: 'image/png', sizeBytes: 100 });
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
    });
    it('downloads image bytes from Drive after checking case access', async () => {
        const buffer = Buffer.from('image');
        downloadFile.mockResolvedValue(buffer);
        await expect(service.downloadImage('image', admin)).resolves.toEqual({ buffer, mimeType: 'image/png' });
        expect(downloadFile).toHaveBeenCalledWith('drive1');
    });
    it('does not download images from cases outside the lawyer scope', async () => {
        await expect(service.downloadImage('image', { id: 'other', role: 'LAWYER' })).rejects.toMatchObject({ statusCode: 403 });
        expect(downloadFile).not.toHaveBeenCalled();
    });
    it('rejects non-image attachments', async () => {
        prismaMock.caseAttachment.findUnique.mockResolvedValue({ id: 'pdf', caseId: 'c1', mimeType: 'application/pdf', sizeBytes: 100 });
        await expect(service.downloadImage('pdf', admin)).rejects.toMatchObject({ statusCode: 400 });
        expect(downloadFile).not.toHaveBeenCalled();
    });
});

describe("AttachmentService.send", () => {
    it("sends the file to the client and stamps sentAt", async () => {
        prismaMock.caseAttachment.findUnique.mockResolvedValue({
            id: "a1",
            caseId: "c1",
            driveFileId: "drive1",
            url: "https://drive/x",
            fileName: "doc.pdf",
            mimeType: "application/pdf",
        });
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
        makePublic.mockResolvedValue("https://drive.google.com/uc?export=download&id=drive1");
        prismaMock.caseAttachment.update.mockResolvedValue({ id: "a1", sentAt: new Date() });

        await service.send("a1", admin);

        expect(makePublic).toHaveBeenCalledWith("drive1");
        expect(sendWhatsAppFile).toHaveBeenCalledWith(
            "966500000000",
            "https://drive.google.com/uc?export=download&id=drive1&filename=doc.pdf",
            "doc.pdf",
        );
        expect(prismaMock.caseAttachment.update).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: "a1" }, data: { sentAt: expect.any(Date) } }),
        );
    });

    it("URL-encodes filenames with spaces and Arabic characters in the WAAPI url", async () => {
        prismaMock.caseAttachment.findUnique.mockResolvedValue({
            id: "a1",
            caseId: "c1",
            driveFileId: "drive1",
            url: "https://drive/x",
            fileName: "انذار قبل البيع.pdf",
            mimeType: "application/pdf",
        });
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
        makePublic.mockResolvedValue("https://drive.google.com/uc?export=download&id=drive1");
        prismaMock.caseAttachment.update.mockResolvedValue({ id: "a1", sentAt: new Date() });

        await service.send("a1", admin, "تفضل المرفق");

        const sentUrl = sendWhatsAppFile.mock.calls[0][1] as string;
        expect(sentUrl).toBe(
            "https://drive.google.com/uc?export=download&id=drive1&filename=" +
                encodeURIComponent("انذار قبل البيع.pdf"),
        );
        expect(sentUrl).not.toMatch(/\s/);
    });

    it("rejects when the client has no phone on file", async () => {
        prismaMock.caseAttachment.findUnique.mockResolvedValue({ id: "a1", caseId: "c1" });
        prismaMock.case.findUnique.mockResolvedValue({
            ...caseRow,
            customer: { fullName: "Sara", phone: null },
        });

        await expect(service.send("a1", admin)).rejects.toMatchObject({
            message: "ATTACHMENT_NO_RECIPIENT",
        });
        expect(sendWhatsAppFile).not.toHaveBeenCalled();
    });

    it("emails the file as an attachment when the channel is email", async () => {
        prismaMock.caseAttachment.findUnique.mockResolvedValue({
            id: "a1",
            caseId: "c1",
            driveFileId: "drive1",
            fileName: "doc.pdf",
            mimeType: "application/pdf",
        });
        prismaMock.case.findUnique.mockResolvedValue({
            ...caseRow,
            customer: { ...caseRow.customer, email: "sara@example.com" },
        });
        const bytes = Buffer.from("pdf");
        downloadFile.mockResolvedValue(bytes);
        prismaMock.caseAttachment.update.mockResolvedValue({ id: "a1", sentAt: new Date() });

        await service.send("a1", admin, "تفضل المرفق", "email");

        expect(sendEmailWithTemplate).toHaveBeenCalledWith(
            "sara@example.com",
            expect.any(String),
            "clientDocument",
            expect.objectContaining({ message: "تفضل المرفق" }),
            [{ filename: "doc.pdf", content: bytes, contentType: "application/pdf" }],
        );
        expect(sendWhatsAppFile).not.toHaveBeenCalled();
        expect(prismaMock.caseAttachment.update).toHaveBeenCalled();
    });

    it("rejects an email send when the client has no email on file", async () => {
        prismaMock.caseAttachment.findUnique.mockResolvedValue({ id: "a1", caseId: "c1" });
        prismaMock.case.findUnique.mockResolvedValue(caseRow);

        await expect(service.send("a1", admin, undefined, "email")).rejects.toMatchObject({
            message: "CUSTOMER_EMAIL_MISSING",
        });
        expect(sendEmailWithTemplate).not.toHaveBeenCalled();
    });
});

describe("AttachmentService.upload", () => {
    it("uploads to the customer folder, makes it public, and records the row", async () => {
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
        ensureCustomerFolder.mockResolvedValue("folder1");
        uploadBuffer.mockResolvedValue({ id: "drive1", webViewLink: "https://view" });
        makePublic.mockResolvedValue("https://public");
        prismaMock.caseAttachment.create.mockResolvedValue({ id: "a1" });

        await service.upload(
            "c1",
            { originalname: "f.pdf", buffer: Buffer.from("x"), mimetype: "application/pdf", size: 1 },
            admin,
        );

        expect(ensureCustomerFolder).toHaveBeenCalledWith("cust1");
        expect(makePublic).toHaveBeenCalledWith("drive1");
        expect(prismaMock.caseAttachment.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ driveFileId: "drive1", url: "https://public" }),
            }),
        );
    });

    it("repairs multer's latin1-mangled Arabic filenames before storing", async () => {
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
        ensureCustomerFolder.mockResolvedValue("folder1");
        uploadBuffer.mockResolvedValue({ id: "drive1", webViewLink: "https://view" });
        makePublic.mockResolvedValue("https://public");
        prismaMock.caseAttachment.create.mockResolvedValue({ id: "a1" });

        // multer decodes the multipart filename as latin1, so UTF-8 Arabic
        // arrives as mojibake — exactly what the service receives.
        const mangled = Buffer.from("انذار قبل البيع.pdf", "utf8").toString("latin1");

        await service.upload(
            "c1",
            { originalname: mangled, buffer: Buffer.from("x"), mimetype: "application/pdf", size: 1 },
            admin,
        );

        expect(uploadBuffer).toHaveBeenCalledWith(
            "انذار قبل البيع.pdf",
            expect.anything(),
            "folder1",
            "application/pdf",
        );
        expect(prismaMock.caseAttachment.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ fileName: "انذار قبل البيع.pdf" }),
            }),
        );
    });

    it("keeps plain ASCII filenames unchanged", async () => {
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
        ensureCustomerFolder.mockResolvedValue("folder1");
        uploadBuffer.mockResolvedValue({ id: "drive1", webViewLink: "https://view" });
        makePublic.mockResolvedValue("https://public");
        prismaMock.caseAttachment.create.mockResolvedValue({ id: "a1" });

        await service.upload(
            "c1",
            { originalname: "report v2.pdf", buffer: Buffer.from("x"), mimetype: "application/pdf", size: 1 },
            admin,
        );

        expect(prismaMock.caseAttachment.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ fileName: "report v2.pdf" }),
            }),
        );
    });

    it.each([
        "voice.mp3",
        "voice.ogg",
        "voice.opus",
        "recording.m4a",
        "recording.aac",
        "recording.amr",
        "recording.wav",
        "video.mp4",
        "video.3gp",
        "video.mov",
        "archive.zip",
        "archive.rar",
    ])("accepts supported case attachment type %s", async (originalname) => {
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
        ensureCustomerFolder.mockResolvedValue("folder1");
        uploadBuffer.mockResolvedValue({ id: "drive1", webViewLink: "https://view" });
        makePublic.mockResolvedValue("https://public");
        prismaMock.caseAttachment.create.mockResolvedValue({ id: "a1" });

        await service.upload(
            "c1",
            { originalname, buffer: Buffer.from("x"), mimetype: "application/octet-stream", size: 1 },
            admin,
        );

        expect(uploadBuffer).toHaveBeenCalled();
    });

    it("rejects an unsupported attachment type before Drive upload", async () => {
        prismaMock.case.findUnique.mockResolvedValue(caseRow);

        await expect(
            service.upload(
                "c1",
                { originalname: "program.exe", buffer: Buffer.from("x"), mimetype: "application/octet-stream", size: 1 },
                admin,
            ),
        ).rejects.toMatchObject({ message: "ATTACHMENT_UNSUPPORTED_TYPE" });
        expect(uploadBuffer).not.toHaveBeenCalled();
    });
});

describe("AttachmentService client upload link", () => {
    const future = () => new Date(Date.now() + 60_000);
    const linkRow = (over: Record<string, unknown> = {}) => ({
        id: "l1",
        token: "tok",
        caseId: "c1",
        clientIdNumber: "1012345678",
        expiresAt: future(),
        failedAttempts: 0,
        case: { id: "c1", customerId: "cust1", isDeleted: false, customer: { fullName: "Sara" } },
        ...over,
    });
    const file = { originalname: "id.pdf", buffer: Buffer.from("x"), mimetype: "application/pdf", size: 1 };

    it("refuses to create a link when the client has no national ID on a contract", async () => {
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
        prismaMock.caseUploadLink.findFirst.mockResolvedValue(null);
        prismaMock.lawyerFeesContract.findFirst.mockResolvedValue(null);

        await expect(service.createUploadLink("c1", admin)).rejects.toMatchObject({
            message: "CLIENT_ID_NUMBER_REQUIRED_FOR_UPLOAD_LINK",
        });
        expect(prismaMock.caseUploadLink.create).not.toHaveBeenCalled();
    });

    it("snapshots the contract's national ID onto a new link", async () => {
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
        prismaMock.caseUploadLink.findFirst.mockResolvedValue(null);
        prismaMock.lawyerFeesContract.findFirst.mockResolvedValue({ clientIdNumber: " 1012345678 " });
        prismaMock.caseUploadLink.create.mockImplementation(async ({ data }: any) => data);

        const res = await service.createUploadLink("c1", admin);

        expect(prismaMock.caseUploadLink.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ caseId: "c1", clientIdNumber: "1012345678", createdById: "u1" }),
        });
        expect(res.url).toMatch(/\/upload-files\/[0-9a-f]{64}$/);
    });

    it("counts a wrong national ID toward the lockout and rejects", async () => {
        prismaMock.caseUploadLink.findUnique.mockResolvedValue(linkRow());

        await expect(service.uploadViaLink("tok", "999", file)).rejects.toMatchObject({
            message: "IDENTITY_MISMATCH",
        });
        expect(prismaMock.caseUploadLink.update).toHaveBeenCalledWith({
            where: { id: "l1" },
            data: { failedAttempts: { increment: 1 } },
        });
        expect(uploadBuffer).not.toHaveBeenCalled();
    });

    it("rejects a locked link even with the right national ID", async () => {
        prismaMock.caseUploadLink.findUnique.mockResolvedValue(linkRow({ failedAttempts: 5 }));

        await expect(service.verifyUploadLink("tok", "1012345678")).rejects.toMatchObject({
            message: "UPLOAD_LINK_LOCKED",
        });
    });

    it("rejects an expired link", async () => {
        prismaMock.caseUploadLink.findUnique.mockResolvedValue(linkRow({ expiresAt: new Date(Date.now() - 1) }));

        await expect(service.verifyUploadLink("tok", "1012345678")).rejects.toMatchObject({
            message: "UPLOAD_LINK_EXPIRED",
        });
    });

    it("stores the client's file in their folder with no staff uploader", async () => {
        prismaMock.caseUploadLink.findUnique.mockResolvedValue(linkRow());
        ensureCustomerFolder.mockResolvedValue("folder1");
        uploadBuffer.mockResolvedValue({ id: "drive9" });
        makePublic.mockResolvedValue("https://drive/9");
        prismaMock.caseAttachment.create.mockResolvedValue({ id: "a9", fileName: "id.pdf", createdAt: new Date() });

        const res = await service.uploadViaLink("tok", " 1012345678 ", file);

        expect(ensureCustomerFolder).toHaveBeenCalledWith("cust1");
        expect(prismaMock.caseAttachment.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ caseId: "c1", driveFileId: "drive9", uploadedById: null }),
        });
        expect(res).toEqual({ id: "a9", fileName: "id.pdf", createdAt: expect.any(Date) });
    });
});

describe('Receptionist attachment access', () => {
    it('lists attachments on a case without being assigned to it', async () => {
        prismaMock.case.findUnique.mockResolvedValue(caseRow);
        prismaMock.caseAttachment.findMany.mockResolvedValue([{ id: 'attachment1' }]);
        await expect(service.listByCase('c1', { id: 'receptionist1', role: 'RECEPTIONIST' }))
            .resolves.toEqual([{ id: 'attachment1' }]);
    });

    it('still rejects deleted cases', async () => {
        prismaMock.case.findUnique.mockResolvedValue({ ...caseRow, isDeleted: true });
        await expect(service.listByCase('c1', { id: 'receptionist1', role: 'RECEPTIONIST' }))
            .rejects.toMatchObject({ statusCode: 404 });
    });
});
