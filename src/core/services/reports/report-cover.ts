import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "pdf-lib";

const COVER_PATH = fileURLToPath(new URL("../../../views/shared/report-cover.jpg", import.meta.url));
const A4_POINTS = { width: 210 * 72 / 25.4, height: 297 * 72 / 25.4 };

export function getReportCoverUpdatedAt(): Date {
    const views = fileURLToPath(new URL("../../../views/", import.meta.url));
    const designFiles = fs.readdirSync(views, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => fs.statSync(`${entry.parentPath}/${entry.name}`).mtimeMs);
    return new Date(Math.max(fs.statSync(COVER_PATH).mtimeMs, ...designFiles));
}

/** Prepend a borderless cover without resizing or reflowing the report's existing pages. */
export async function prependReportCover(reportBytes: Uint8Array): Promise<Buffer> {
    const report = await PDFDocument.load(reportBytes);
    const artwork = await report.embedJpg(fs.readFileSync(COVER_PATH));
    const cover = report.insertPage(0, [A4_POINTS.width, A4_POINTS.height]);
    cover.drawImage(artwork, { x: 0, y: 0, ...A4_POINTS });
    return Buffer.from(await report.save());
}
