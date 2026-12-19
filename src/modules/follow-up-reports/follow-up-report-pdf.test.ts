import fs from "node:fs";
import { PDFDict, PDFDocument, PDFName, PDFStream } from "pdf-lib";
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
      expect(types).toEqual(["/Image", "/Form"]);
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
