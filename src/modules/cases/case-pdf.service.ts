import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Handlebars from "handlebars";
import puppeteer, { type Page } from "puppeteer";
import type { Case, Customer, User } from "@prisma/client";
import { formatSessionHijriDateForDisplay } from "../../core/utils/hijri.js";
import { CASE_TYPE_LABELS } from "./cases.constants.js";
import { prependReportCover } from "../../core/services/reports/report-cover.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATE_PATH = path.resolve(__dirname, "../../views/cases/combined-forms.hbs");
const REPORT_STYLES_PATH = path.resolve(__dirname, "../../views/cases/case-report.css");
const MEETING_SUMMARY_BG = path.resolve(__dirname, "../../views/cases/meeting-summary.jpg");

const CLIENT_INFORMATION_BG = path.resolve(__dirname, "../../views/cases/client-information.jpg");

const MEETING_SUMMARY_BG_URL = `file://${MEETING_SUMMARY_BG}`;

/** Template/artwork changes invalidate PDFs generated with an earlier design. */
export function getCaseReportDesignUpdatedAt(): Date {
    return new Date(Math.max(...[TEMPLATE_PATH, REPORT_STYLES_PATH, MEETING_SUMMARY_BG, CLIENT_INFORMATION_BG]
        .map((asset) => fs.statSync(asset).mtimeMs)));
}

function getTemplate(): HandlebarsTemplateDelegate {
    // Read + compile on every call. Cheap relative to Puppeteer launch and
    // means edits to the .hbs file are picked up without restarting the server.
    const source = fs.readFileSync(TEMPLATE_PATH, "utf-8");
    return Handlebars.compile(source);
}

type CaseForReport = Case & {
    customer: (Pick<Customer, "fullName" | "phone"> &
        Partial<Pick<Customer, "email" | "location" | "nationalId" | "nationality">>) | null;
    sessionReceiver: Pick<User, "name"> | null;
    // Free-text fallback used when the receiver isn't a system User
    // (e.g. a TEAM_MEMBER picked from the frontend dropdown).
    sessionReceiverName?: string | null;
};

function clientDetailsContext(customer: CaseForReport["customer"]) {
    return {
        client_name: customer?.fullName ?? "",
        mobile_number: customer?.phone ?? "",
        client_email: customer?.email ?? "",
        client_location: customer?.location ?? "",
        client_national_id: customer?.nationalId ?? "",
        client_nationality: customer?.nationality ?? "",
    };
}

function caseTypeContext(reportCase: CaseForReport) {
    return {
        case_type_description: reportCase.caseType === "OTHER"
            ? (reportCase.otherCaseType ?? "").trim()
            : CASE_TYPE_LABELS.find(type => type.value === reportCase.caseType)?.label ?? "",
        ct_criminal: reportCase.caseType === "CRIMINAL",
        ct_administrative: reportCase.caseType === "ADMINISTRATIVE",
        ct_labor: reportCase.caseType === "LABOR",
        ct_commercial: reportCase.caseType === "COMMERCIAL",
        ct_penal: reportCase.caseType === "PENAL",
        ct_general: reportCase.caseType === "GENERAL",
        ct_personal_status: reportCase.caseType === "PERSONAL_STATUS",
        ct_other: reportCase.caseType === "OTHER",
        other_case_type: reportCase.caseType === "OTHER" ? (reportCase.otherCaseType ?? "") : "",
    };
}

export function buildReportContext(reportCase: CaseForReport) {
    return {
        report_styles: fs.readFileSync(REPORT_STYLES_PATH, "utf-8"),
        report_font_url: `data:font/ttf;base64,${fs.readFileSync(path.resolve(__dirname, "../../views/shared/report-arabic.ttf")).toString("base64")}`,
        background_image_url: MEETING_SUMMARY_BG_URL,
        client_background_image_url: `file://${CLIENT_INFORMATION_BG}`,
        ...clientDetailsContext(reportCase.customer),
        ...caseTypeContext(reportCase),
        session_receiver: reportCase.sessionReceiver?.name ?? reportCase.sessionReceiverName ?? "",
        session_date: formatSessionHijriDateForDisplay(reportCase.sessionHijriDate, reportCase.sessionDate),
        free_notes: reportCase.freeNotes ?? "",
    };
}

async function loadReportFonts(page: Page): Promise<void> {
    // Explicit loading avoids a snapshot with fallback fonts while the webfont is still downloading.
    await page.evaluate(async () => {
        const weights = ["400", "500", "600", "700", "800", "900"];
        await Promise.all(weights.map((weight) => document.fonts.load(`${weight} 13px "IBM Plex Sans Arabic"`)));
        await document.fonts.ready;
    });
}

async function paginateMeetingNotes(page: Page): Promise<void> {
    await page.evaluate(async () => {
        const reportWindow = window as unknown as { __cf2Paginate: () => Promise<void> };
        await reportWindow.__cf2Paginate();
    });
    await page.waitForFunction(() => {
        const reportWindow = window as unknown as { __cf2PaginationDone: boolean };
        return reportWindow.__cf2PaginationDone === true;
    }, { timeout: 10000 });
}

export async function renderCaseReportPdf(reportCase: CaseForReport): Promise<Buffer> {
    const html = getTemplate()(buildReportContext(reportCase));

    // Puppeteer's `page.setContent` uses about:blank as the base URL, which
    // blocks file:// image loads. Navigating to a temp HTML file instead lets
    // the background JPGs resolve.
    const os = await import("node:os");
    const crypto = await import("node:crypto");
    const tmpHtml = path.join(os.tmpdir(), `case-report-${crypto.randomUUID()}.html`);
    fs.writeFileSync(tmpHtml, html, "utf-8");

    const browser = await puppeteer.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });

    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });
        await page.goto(`file://${tmpHtml}`, {
            waitUntil: ["networkidle0", "domcontentloaded"],
        });
        await loadReportFonts(page);
        await paginateMeetingNotes(page);

        const pdf = await page.pdf({
            width: "210mm",
            height: "297mm",
            printBackground: true,
            preferCSSPageSize: true,
            margin: { top: "0", right: "0", bottom: "0", left: "0" },
        });

        return await prependReportCover(pdf);
    } finally {
        await browser.close();
        try { fs.unlinkSync(tmpHtml); } catch { /* ignore */ }
    }
}
