import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { renderCaseReportPdf } from '../src/modules/cases/case-pdf.service.js';
import { renderFieldVisitReportPdf } from '../src/modules/field-visit-reports/field-visit-pdf.service.js';
import { renderSessionReportPdf } from '../src/modules/session-reports/session-report-pdf.service.js';
import { renderLawyerFeesContractPdf } from '../src/modules/lawyer-fees-contracts/lawyer-fees-pdf.service.js';
import { renderFollowUpPdf } from '../src/modules/follow-up-reports/follow-up-report-pdf.js';
// Synthetic review data only. These generators do not save records or send messages.
const out = new URL('../../output/pdf/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
const clientName = 'شركة العميل التجريبية';
const date = new Date('2026-12-23T09:00:00+03:00');
const customer = { fullName: clientName, phone: '0500000000', email: 'demo@example.com', location: 'جدة - حي الشاطئ', nationalId: '1000000000', nationality: 'سعودية' };
const caseData = { customer, caseType: 'GENERAL', caseNumber: '1234567890', courtName: 'المحكمة العامة بجدة' };
const notes = [
 'تم الاجتماع مع العميل ومراجعة المستندات وتحديد نطاق العمل المطلوب.',
 'تمت مناقشة الوقائع والتسلسل الزمني للأحداث والمستندات الداعمة لها.',
 'نقاط القوة: توافر المستندات الأصلية والمراسلات الداعمة لموقف العميل.',
 'المطلوب استكماله: نسخة من العقد والمراسلات وإيصالات السداد.',
 'الخطوة القادمة: إعداد مذكرة بالملاحظات ومراجعتها مع العميل.',
 'تم الاتفاق على متابعة المستجدات وإبلاغ العميل بموعد الاجتماع القادم.',
].join('\n');
const fixtures = [
 ['01-case-report', () => renderCaseReportPdf({ ...caseData, sessionReceiverName: 'المحامي التجريبي', sessionHijriDate: '14 / 07 / 1448', sessionDate: date, freeNotes: notes } as any)],
 ['02-field-visit-report', () => renderFieldVisitReportPdf({reviewLawyer:'المحامي التجريبي',reviewPlace:'المحكمة العامة بجدة',agencyNumber:'1234567890',clientName,caseNumber:'1234567890',reviewDate:date,reportSummary:'تمت مراجعة الجهة المختصة والاطلاع على مستجدات المعاملة.\nتم التحقق من بيانات القضية والمرفقات ومراجعة المستندات المقدمة.\nأفادت الجهة بضرورة استكمال نسخة من الوكالة والمستندات المؤيدة للطلب.\nتم تدوين الملاحظات وتحديد المستندات المطلوبة وإبلاغ العميل بها.\nستتم متابعة المعاملة بعد استكمال المستندات وتقديمها إلى الجهة المختصة.\nيوصى بالاحتفاظ بنسخة من المستندات وإثبات تقديمها للرجوع إليها.'} as any)],
 ['03-court-hearing-report', () => renderSessionReportPdf({id:'demo-hearing',reportNumber:'1234',case:caseData,sessionDate:date,courtCircuit:'الدائرة العامة الأولى',caseData:'مطالبة مالية',caseCharge:'الدائرة العامة الأولى',sessionOrdinal:'المحكمة العامة بجدة',opponentName:'شركة الطرف الآخر التجريبية',attendanceOrdinal:'الأولى',sessionTime:'09:00 ص',hijriDate:'14 / 07 / 1448',sessionSummary:'تم إثبات حضور الأطراف ومراجعة المذكرات والمستندات المودعة في ملف القضية.\nقدم ممثل العميل مذكرة تتضمن الوقائع والطلبات والمستندات المؤيدة لها.\nطلب الطرف الآخر مهلة للاطلاع والرد، وقررت الدائرة منحه المهلة المطلوبة.\nتم تحديد موعد لاحق لاستكمال المرافعة وتبادل المذكرات وفق توجيهات الدائرة.',closingNote:'يرجى استكمال المستندات المطلوبة ومراجعة مسودة الرد قبل موعد الجلسة القادمة.'} as any)],
 ['04-legal-fees-agreement', () => renderLawyerFeesContractPdf({contractNumber:'12345',contractDay:'الأربعاء',contractDate:date,hijriDate:'14 / 07 / 1448',clientName,clientIdNumber:'1000000000',clientPhone:'0500000000',serviceDescription:'تقديم الاستشارات القانونية ومراجعة المستندات ومتابعة القضية.',totalFees:10000,firstInstallment:5000,secondInstallment:5000,firstInstallmentNote:'عند توقيع العقد',otherFees:'تسدد الدفعة الثانية عند انتهاء العمل.'} as any)],
 ['05-follow-up-report', () => renderFollowUpPdf({createdAt:date,case:{caseNumber:'1234567890',customer:{fullName:clientName}},content:'تقرير متابعة أعمال القضية رقم 1234567890\nالعميل: شركة العميل التجريبية\nتمت مراجعة ملف القضية والتحقق من اكتمال المستندات المطلوبة للمرحلة الحالية.\nتم التواصل مع العميل لاستكمال نسخة من المستندات المؤيدة للطلبات.\nتم إعداد مسودة المذكرة ومراجعة الوقائع والمرفقات وترتيبها بحسب التسلسل الزمني.\nالإجراء القادم: مراجعة المسودة النهائية وإيداعها لدى الجهة المختصة في الموعد المحدد.\nستتم متابعة المستجدات وإبلاغ العميل بأي إجراء أو طلب جديد يتعلق بالقضية.'})],
] as const;
const combined = await PDFDocument.create();
const manifest: {file:string;pages:number;startPage:number}[] = [];
for (const [name, render] of fixtures) {
 const bytes = await render();
 const document = await PDFDocument.load(bytes);
 fs.writeFileSync(new URL(`${name}.pdf`,out),bytes);
 manifest.push({file:`${name}.pdf`,pages:document.getPageCount(),startPage:combined.getPageCount()+1});
 for (const page of await combined.copyPages(document, document.getPageIndices())) combined.addPage(page);
 console.log(`Rendered ${name}: ${document.getPageCount()} pages`);
}
combined.setTitle('Static report samples - synthetic review data');
fs.writeFileSync(new URL('all-report-samples.pdf',out),await combined.save());
fs.writeFileSync(new URL('samples.json',out),JSON.stringify(manifest,null,2));
