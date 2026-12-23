import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => fs.readFileSync(new URL(path, import.meta.url));

describe('v2 report artwork parity', () => {
    it.each([
        ['cases/client-information.jpg', 'client-information.jpg'],
        ['field-visit/field-visit-v2.jpg', 'field-visit.jpg'],
        ['cases/session-report-v2.jpg', 'session-report.jpg'],
        ['lawyer-fees/legal-fees-01.jpg', 'legal-fees-01.jpg'],
        ['lawyer-fees/legal-fees-02-approved.jpg', 'legal-fees-02-approved.jpg'],
        ['lawyer-fees/legal-fees-03-approved.jpg', 'legal-fees-03-approved.jpg'],
    ])('uses identical preview and PDF artwork for %s', (backend, frontend) => {
        expect(read(`../../../views/${backend}`).equals(
            read(`../../../../../frontend/public/assets/dashboard-v2/letterhead/${frontend}`),
        )).toBe(true);
    });
});

 it('ships the same local IBM font to the preview and PDF generators', () => {
     expect(read('../../../views/shared/report-arabic.ttf').equals(
         read('../../../../../frontend/public/assets/dashboard-v2/letterhead/report-arabic.ttf'),
     )).toBe(true);
 });
