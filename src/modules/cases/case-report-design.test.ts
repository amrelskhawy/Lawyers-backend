import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const read = (relative: string) => fs.readFileSync(fileURLToPath(new URL(relative, import.meta.url)));

describe("case report preview/PDF design parity", () => {
    it("ships identical meeting artwork to the frontend and backend", () => {
        expect(read("../../views/cases/meeting-summary.jpg").equals(
            read("../../../../frontend/public/assets/dashboard-v2/letterhead/meeting-summary.jpg"),
        )).toBe(true);
    });

    it("uses identical document styles, including note baselines and continuation pages", () => {
        const preview = read("../../../../frontend/src/app/layout-dashbord/client-cases/case-report-template/case-report-template.scss")
            .toString();
        expect(read("../../views/cases/case-report.css").toString()).toBe(preview);
    });

    it("injects the current document stylesheet rather than maintaining separate PDF positioning", () => {
        const template = read("../../views/cases/combined-forms.hbs").toString();
        expect(template).toContain("{{{report_styles}}}");
        expect(template).toContain("--case-report-background: url('{{{background_image_url}}}')");
        expect(template).not.toContain("client-form-bg.jpg");
        expect(template).not.toContain("notes-add-bg.png");
    });
});

import { buildReportContext } from './case-pdf.service.js';

describe('case type beneath the report label', () => {
    it.each([
        ['GENERAL', null, 'عامة'],
        ['LABOR', null, 'عمالية'],
        ['OTHER', 'مطالبة مالية', 'مطالبة مالية'],
        ['OTHER', null, ''],
    ])('prints the actual description for %s', (caseType, otherCaseType, expected) => {
        const context = buildReportContext({ caseType, otherCaseType } as Parameters<typeof buildReportContext>[0]);
        expect(context.case_type_description).toBe(expected);
    });
});
