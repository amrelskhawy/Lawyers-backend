import fs from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
const require = createRequire(new URL('../../../../../frontend/package.json', import.meta.url));
const sass = require('sass');

describe('report preview/PDF style parity', () => {
    it.each([
        ['field-visit/field-visit-report.hbs', 'layout-dashbord/field-visit-report/field-visit-report-template/field-visit-report-template.scss'],
        ['cases/session-report.hbs', 'layout-dashbord/session-report/session-report-template/session-report-template.scss'],
        ['lawyer-fees/lawyer-fees-contract.hbs', 'shared/lawyer-fees-contract-preview/lawyer-fees-contract-preview.scss'],
    ])('embeds the compiled preview styles in %s', (template, stylesheet) => {
        const preview = new URL(`../../../../../frontend/src/app/${stylesheet}`, import.meta.url);
        const css = sass.compile(preview.pathname).css.replaceAll('::ng-deep ', '');
        const html = fs.readFileSync(new URL(`../../../views/${template}`, import.meta.url), 'utf8');
        expect(html).toContain(css);
        expect(html).toContain("font-family: 'IBM Plex Sans Arabic'");
        expect(html).toContain('src: url(data:font/ttf;base64,');
        expect(html).toContain('width: 210mm; height: 297mm;');
    });
});
