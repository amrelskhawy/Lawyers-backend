import fs from 'node:fs';
import { PDFDict, PDFDocument, PDFName, PDFRawStream, PDFStream } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { pdf } = vi.hoisted(() => ({ pdf: vi.fn() }));
vi.mock('puppeteer', () => ({ default: { launch: async () => ({
    newPage: async () => ({
        pdf, goto: vi.fn(), setContent: vi.fn(), evaluate: vi.fn(),
        setViewport: vi.fn(), waitForFunction: vi.fn(),
    }),
    close: vi.fn(),
}) } }));

import { renderCaseReportPdf } from '../../../modules/cases/case-pdf.service.js';
import { renderSessionReportPdf } from '../../../modules/session-reports/session-report-pdf.service.js';
import { renderFieldVisitReportPdf } from '../../../modules/field-visit-reports/field-visit-pdf.service.js';
import { renderFollowUpPdf } from '../../../modules/follow-up-reports/follow-up-report-pdf.js';
import { renderLawyerFeesContractPdf } from '../../../modules/lawyer-fees-contracts/lawyer-fees-pdf.service.js';

beforeEach(async () => {
    const content = await PDFDocument.create();
    content.addPage([595, 842]).drawText('Report begins here');
    content.addPage([595, 842]).drawText('Report continuation');
    pdf.mockResolvedValue(await content.save());
});

describe('shared cover across report generators', () => {
    const generators = [
        ['case', () => renderCaseReportPdf({} as Parameters<typeof renderCaseReportPdf>[0])],
        ['session', () => renderSessionReportPdf({ id: 'test-report' } as Parameters<typeof renderSessionReportPdf>[0])],
        ['field visit', () => renderFieldVisitReportPdf({} as Parameters<typeof renderFieldVisitReportPdf>[0])],
        ['follow-up', () => renderFollowUpPdf({
            content: 'Report', createdAt: new Date('2026-12-20'),
            case: { caseNumber: '123', customer: { fullName: 'Client' } },
        })],
        ['lawyer fees', () => renderLawyerFeesContractPdf({} as Parameters<typeof renderLawyerFeesContractPdf>[0])],
    ] as const;

    it.each(generators)('%s places exactly one shared cover before all content pages', async (_name, generate) => {
        const document = await PDFDocument.load(await generate());
        expect(document.getPageCount()).toBe(3);
        const cover = document.getPage(0);
        expect(cover.getWidth()).toBeCloseTo(210 * 72 / 25.4);
        expect(cover.getHeight()).toBeCloseTo(297 * 72 / 25.4);
        const images = cover.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
        expect(images.keys()).toHaveLength(1);
        const image = images.lookup(images.keys()[0]!, PDFStream);
        expect(image).toBeInstanceOf(PDFRawStream);
        if (!(image instanceof PDFRawStream)) throw new Error('Cover must contain the shared JPEG');
        const artwork = fs.readFileSync(new URL('../../../views/shared/report-cover.jpg', import.meta.url));
        expect(Buffer.from(image.getContents()).equals(artwork)).toBe(true);
    });
});
