import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
const sass = require('sass');
const root = new URL('../../', import.meta.url);
const designs = [
 ['field-visit/field-visit-report.hbs', 'layout-dashbord/field-visit-report/field-visit-report-template/field-visit-report-template.scss', 'fv-page', 'background_image_url'],
 ['cases/session-report.hbs', 'layout-dashbord/session-report/session-report-template/session-report-template.scss', 'sr-page', 'background_image_url'],
 ['lawyer-fees/lawyer-fees-contract.hbs', 'shared/lawyer-fees-contract-preview/lawyer-fees-contract-preview.scss', 'lfc-page', null],
];
for (const [template, stylesheet, page, background] of designs) {
 const templateUrl = new URL(`backend/src/views/${template}`, root);
 let css = sass.compile(new URL(`frontend/src/app/${stylesheet}`, root).pathname).css.replaceAll('::ng-deep ', '');
 css += `\n@page { size: A4; margin: 0; }\n* { box-sizing: border-box; }\nhtml, body { margin: 0; padding: 0; width: 210mm; font-family: 'IBM Plex Sans Arabic', Tahoma, Arial, sans-serif; direction: rtl; print-color-adjust: exact; -webkit-print-color-adjust: exact; }\n.${page} { width: 210mm; height: 297mm; max-width: none; box-shadow: none; border-radius: 0; break-after: page; }\n.${page}:last-child { break-after: auto; }\n`;
 if (background) css += `.${page} { background-image: url('{{{${background}}}}'); }\n`;
 else for (let i=1;i<=3;i++) css += `.lfc-page.page-${i} { background-image: url('{{{bg_url_${i}}}}'); }\n`;
 const font = fs.readFileSync(new URL('backend/src/views/shared/report-arabic.ttf', root)).toString('base64');
 css += `\n@font-face { font-family: 'IBM Plex Sans Arabic'; src: url(data:font/ttf;base64,${font}) format('truetype'); font-weight: 400; font-style: normal; }\n`;
 const html = fs.readFileSync(templateUrl,'utf8');
 fs.writeFileSync(templateUrl, html.replace(/<style>[\s\S]*?<\/style>/, `<style>\n${css}\n</style>`));
}
