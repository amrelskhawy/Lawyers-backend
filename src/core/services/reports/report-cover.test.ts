import fs from "node:fs";
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { prependReportCover } from "./report-cover.js";

describe("global report cover", () => {
    it("adds one full-page A4 cover and preserves the size and order of content pages", async () => {
        const original = await PDFDocument.create();
        original.setTitle("Client report");
        original.addPage([400, 500]).drawText("First report page");
        original.addPage([600, 700]).drawText("Second report page");

        const covered = await PDFDocument.load(await prependReportCover(await original.save()));
        const [cover, first, second] = covered.getPages();
        expect(covered.getPageCount()).toBe(3);
        expect(cover.getWidth()).toBeCloseTo(210 * 72 / 25.4);
        expect(cover.getHeight()).toBeCloseTo(297 * 72 / 25.4);
        expect(cover.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict).keys()).toHaveLength(1);
        expect(first.getSize()).toEqual({ width: 400, height: 500 });
        expect(second.getSize()).toEqual({ width: 600, height: 700 });
        expect(covered.getTitle()).toBe("Client report");
    });

    it("uses the same cover artwork as browser printing", () => {
        const backend = fs.readFileSync(new URL("../../../views/shared/report-cover.jpg", import.meta.url));
        const frontend = fs.readFileSync(new URL("../../../../../frontend/public/assets/dashboard-v2/letterhead/case-cover.jpg", import.meta.url));
        expect(backend.equals(frontend)).toBe(true);
    });
});
