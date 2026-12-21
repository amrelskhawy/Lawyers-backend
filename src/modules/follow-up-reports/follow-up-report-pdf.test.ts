import fs from "node:fs";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFStream, decodePDFRawStream } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";

const { pdf, close } = vi.hoisted(() => ({ pdf: vi.fn(), close: vi.fn() }));
vi.mock("puppeteer", () => ({
  default: {
    launch: vi.fn(async () => ({
      newPage: async () => ({ setContent: vi.fn(), evaluate: vi.fn(), pdf }),
      close,
    })),
  },
}));
import { renderFollowUpPdf } from "./follow-up-report-pdf.js";

describe("follow-up PDF branding", () => {
  it('stamps an image at the saved position on the first content page after the cover', async () => {
    const source = await PDFDocument.create();
    source.addPage([600, 800]).drawText('Text');
    source.addPage([600, 800]).drawText('Continuation');
    pdf.mockResolvedValue(await source.save());
    // A small square PNG makes the expected object-fit geometry deterministic.
    const buffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
    const result = await PDFDocument.load(await renderFollowUpPdf({
      content: 'Text', createdAt: new Date('2026-12-20'),
      case: { caseNumber: null, customer: { fullName: 'Client' } },
      attachmentX: .2, attachmentY: .4, attachmentWidth: .3, attachmentHeight: .2,
    }, { buffer, mimeType: 'image/png' }));
    expect(result.getPageCount()).toBe(3);
    const sheet = result.getPage(1);
    const resources = sheet.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    expect(resources.keys()).toHaveLength(4);
    const contents = sheet.node.Contents() as PDFArray;
    const stream = result.context.lookup(contents.get(0), PDFStream);
    if (!(stream instanceof PDFRawStream)) throw new Error('Expected a raw PDF content stream');
    const operations = Buffer.from(decodePDFRawStream(stream).decode()).toString();
    // 180x160 box contains a 160x160 square at x=130 and y=320 in PDF coordinates.
    expect(operations).toContain('130 320 cm');
    expect(operations).toContain('160 0 0 160');
    expect(result.getPage(2).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict).keys()).toHaveLength(3);
  });
  it("keeps the cover first and adds letterhead beneath every content page", async () => {
    const source = await PDFDocument.create();
    source.addPage([595, 842]).drawText("First page");
    source.addPage([595, 842]).drawText("Continuation");
    pdf.mockResolvedValue(await source.save());

    const result = await PDFDocument.load(
      await renderFollowUpPdf({
        content: "Follow-up",
        createdAt: new Date("2026-12-20"),
        case: { caseNumber: null, customer: { fullName: "Client" } },
      }),
    );
    expect(result.getPageCount()).toBe(3);
    const resources = result
      .getPages()
      .map((page) =>
        page.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict),
      );
    expect(resources[0]!.keys()).toHaveLength(1);
    for (const page of resources.slice(1)) {
      const types = page
        .keys()
        .map((key) =>
          page
            .lookup(key, PDFStream)
            .dict.get(PDFName.of("Subtype"))
            ?.toString(),
        );
      expect(types).toEqual(["/Image", "/Form", "/Form"]);
    }
    expect(close).toHaveBeenCalled();
  });

  it("uses the same letterhead as the report preview", () => {
    const backend = fs.readFileSync(
      new URL("../../views/shared/follow-up-report.jpg", import.meta.url),
    );
    const frontend = fs.readFileSync(
      new URL(
        "../../../../frontend/public/assets/dashboard-v2/letterhead/follow-up-report.jpg",
        import.meta.url,
      ),
    );
    expect(backend.equals(frontend)).toBe(true);
  });
});
