import Handlebars from "handlebars";
import puppeteer from "puppeteer";
import fs from "node:fs";
import { PDFDocument } from "pdf-lib";
import { prependReportCover } from "../../core/services/reports/report-cover.js";

const letterhead = fs.readFileSync(
  new URL("../../views/shared/follow-up-report.jpg", import.meta.url),
);
const reportFont = fs.readFileSync(new URL('../../views/shared/report-arabic.ttf', import.meta.url)).toString('base64');

export function followUpHtml(report: {
  content: string;
  createdAt: Date;
  attachmentX?: number;
  attachmentY?: number;
  attachmentWidth?: number;
  attachmentHeight?: number;
  case: { caseNumber: string | null; customer: { fullName: string } };
}) {
  return Handlebars.compile(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير متابعة دورية</title><style>
      @font-face { font-family: 'Report Arabic'; src: url('data:font/ttf;base64,{{{reportFont}}}') format('truetype'); }
      @page { size: A4; margin: 87.912mm 12.6mm 35.64mm; }
      body { margin: 0; font: 600 3.885mm/10.76733mm 'Report Arabic', sans-serif; color: #1f1f2d; }
      .content { white-space: pre-wrap; overflow-wrap: anywhere; }
      footer { margin-top: 0; color: #6b7280; break-inside: avoid; }
    </style></head><body><main class="content">{{content}}</main><footer>{{date}}</footer></body></html>`)(
    {
      content: report.content,
      reportFont,
      date: report.createdAt.toLocaleDateString("ar-SA", {
        timeZone: "Asia/Riyadh",
      }),
    },
  );
}

export async function renderFollowUpPdf(
  report: Parameters<typeof followUpHtml>[0],
  attachment?: { buffer: Uint8Array; mimeType: string },
) {
  const browser = await puppeteer.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
    ],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(followUpHtml(report), { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const content = await PDFDocument.load(
      await page.pdf({
        format: "A4",
        printBackground: true,
        preferCSSPageSize: true,
      }),
    );
    const branded = await PDFDocument.create();
    const background = await branded.embedJpg(letterhead);
    // A separate full-page layer keeps the heading outside the content print margins.
    await page.setContent(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><style>
      @font-face { font-family: 'Report Arabic'; src: url(data:font/ttf;base64,${reportFont}); }
      @page { size: A4; margin: 0; }
      h1 { position: absolute; top: 58mm; left: 20%; width: 60%; height: 24mm; margin: 0;
        background: white; text-align: center; color: #191333; font: 700 7mm/20mm 'Report Arabic', sans-serif; }
      </style><h1>تقرير متابعة دورية</h1></html>`, { waitUntil: 'load' });
    await page.evaluate(async () => { await document.fonts.ready; });
    const titlePdf = await PDFDocument.load(await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
    const [title] = await branded.embedPages([titlePdf.getPage(0)]);
    // Apply artwork outside Chromium so print margins cannot clip the header and footer.
    const pages = await branded.embedPages(content.getPages());
    for (const text of pages) {
      const sheet = branded.addPage([text.width, text.height]);
      sheet.drawImage(background, {
        x: 0,
        y: 0,
        width: text.width,
        height: text.height,
      });
      sheet.drawPage(title!);
      sheet.drawPage(text);
    }
    if (attachment && branded.getPageCount()) {
      const image = attachment.mimeType === 'image/png'
        ? await branded.embedPng(attachment.buffer) : await branded.embedJpg(attachment.buffer);
      const sheet = branded.getPage(0);
      const width = (report.attachmentWidth ?? 0.28) * sheet.getWidth();
      const height = (report.attachmentHeight ?? 0.1) * sheet.getHeight();
      // Match object-fit: contain in the preview, keeping the original image proportions.
      const scale = Math.min(width / image.width, height / image.height);
      const imageWidth = image.width * scale;
      const imageHeight = image.height * scale;
      sheet.drawImage(image, {
        x: (report.attachmentX ?? 0.6) * sheet.getWidth() + (width - imageWidth) / 2,
        y: sheet.getHeight() * (1 - (report.attachmentY ?? 0.45)) - height + (height - imageHeight) / 2,
        width: imageWidth, height: imageHeight,
      });
    }
    branded.setTitle("تقرير متابعة دورية");
    return await prependReportCover(await branded.save());
  } finally {
    await browser.close();
  }
}
