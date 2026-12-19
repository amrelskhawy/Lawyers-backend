import Handlebars from "handlebars";
import puppeteer from "puppeteer";
import fs from "node:fs";
import { PDFDocument } from "pdf-lib";
import { prependReportCover } from "../../core/services/reports/report-cover.js";

const letterhead = fs.readFileSync(
  new URL("../../views/shared/follow-up-report.jpg", import.meta.url),
);

export function followUpHtml(report: {
  content: string;
  createdAt: Date;
  case: { caseNumber: string | null; customer: { fullName: string } };
}) {
  return Handlebars.compile(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير متابعة دورية</title><style>
      @page { size: A4; margin: 95mm 13mm 36mm; }
      body { margin: 0; font: 11px/30.5px sans-serif; color: #1f1f2d; }
      header { color: #6b7280; } header p { margin: 0; }
      .content { white-space: pre-wrap; overflow-wrap: anywhere; }
      footer { margin-top: 10px; color: #6b7280; font-size: 10px; break-inside: avoid; }
    </style></head><body><header><p>العميل: {{customer}} · رقم القضية: {{caseNumber}}</p></header><main class="content">{{content}}</main><footer>{{date}}</footer></body></html>`)(
    {
      customer: report.case.customer.fullName,
      caseNumber: report.case.caseNumber ?? "—",
      content: report.content,
      date: report.createdAt.toLocaleDateString("ar-SA", {
        timeZone: "Asia/Riyadh",
      }),
    },
  );
}

export async function renderFollowUpPdf(
  report: Parameters<typeof followUpHtml>[0],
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
      sheet.drawPage(text);
    }
    branded.setTitle("تقرير متابعة دورية");
    return await prependReportCover(await branded.save());
  } finally {
    await browser.close();
  }
}
