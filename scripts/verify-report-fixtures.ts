import fs from 'node:fs';
import { renderCaseReportPdf } from '../src/modules/cases/case-pdf.service.js';
import { renderFieldVisitReportPdf } from '../src/modules/field-visit-reports/field-visit-pdf.service.js';
import { renderLawyerFeesContractPdf } from '../src/modules/lawyer-fees-contracts/lawyer-fees-pdf.service.js';
const out = new URL('../../tmp/pdfs/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
const clientName = 'سعيد علي سعيد الشهراني';
const fixtures = [
 ['case-v2', () => renderCaseReportPdf({customer:{fullName:clientName,phone:'966540034455',location:'بيشة'},caseType:'GENERAL',sessionReceiverName:'المحامي أحمد',freeNotes:'ملخص الاجتماع ومناقشة المستندات والخطوات القادمة.\nمتابعة الإجراءات مع العميل.'} as any)],
 ['field-v2', () => renderFieldVisitReportPdf({reviewLawyer:'المحامي أحمد',reviewPlace:'المحكمة العامة',agencyNumber:'12345678',clientName,caseNumber:'123456',reviewDate:new Date('2026-12-22'),reportSummary:'تمت مراجعة الجهة المختصة والاطلاع على المستندات.\nتم إبلاغ العميل بالخطوات القادمة.'} as any)],
 ['fees-v2', () => renderLawyerFeesContractPdf({contractNumber:'12345',contractDay:'الثلاثاء',contractDate:new Date('2026-12-22'),hijriDate:'13 / 7 / 1448',clientName,clientIdNumber:'1234567890',clientPhone:'0555555555',serviceDescription:'تقديم الاستشارات القانونية ومتابعة القضية.',totalFees:10000,firstInstallment:5000,secondInstallment:5000,firstInstallmentNote:'عند توقيع العقد',otherFees:'تسدد الدفعة الثانية عند انتهاء العمل.'} as any)],
] as const;
for (const [name, render] of fixtures) {
 fs.writeFileSync(new URL(`${name}.pdf`,out),await render());
 console.log(`Rendered ${name}`);
}
