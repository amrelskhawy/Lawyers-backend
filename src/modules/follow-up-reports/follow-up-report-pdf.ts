import Handlebars from 'handlebars';
import puppeteer from 'puppeteer';
import { prependReportCover } from "../../core/services/reports/report-cover.js";

export function followUpHtml(report: { content: string; createdAt: Date; case: { caseNumber: string | null; customer: { fullName: string } } }) {
    return Handlebars.compile(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير متابعة دورية</title><style>
      @page { size: A4; margin: 22mm; } body { font: 15px/2 sans-serif; color: #1f1f2d; }
      header { border-bottom: 2px solid #8a7033; padding-bottom: 18px; } h1 { font-size: 24px; }
      .content { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 24px; } footer { margin-top: 40px; color: #6b7280; font-size: 12px; }
    </style></head><body><header><b>شركة سعد البقمي للمحاماة والاستشارات القانونية</b><h1>تقرير متابعة دورية</h1><p>العميل: {{customer}} · رقم القضية: {{caseNumber}}</p></header><main class="content">{{content}}</main><footer>{{date}}</footer></body></html>`)(
        { customer: report.case.customer.fullName, caseNumber: report.case.caseNumber ?? '—', content: report.content,
            date: report.createdAt.toLocaleDateString('ar-SA', { timeZone: 'Asia/Riyadh' }) },
    );
}

export async function renderFollowUpPdf(report: Parameters<typeof followUpHtml>[0]) {
    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] });
    try {
        const page = await browser.newPage();
        await page.setContent(followUpHtml(report), { waitUntil: 'domcontentloaded' });
        await page.evaluate(async () => { await document.fonts.ready; });
        return await prependReportCover(await page.pdf({ format: 'A4', printBackground: true }));
    } finally { await browser.close(); }
}
