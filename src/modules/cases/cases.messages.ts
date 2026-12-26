import type { CaseStage } from "@prisma/client";

/**
 * WhatsApp templates owned by the cases module. Mirrors the reminders module's
 * `reminders.messages.ts` — templates live next to the domain that sends them
 * and are resolved at send time, never persisted.
 */

/** Money as it appears inside a message body: grouped, no trailing ".00". */
function formatAmount(amount: number): string {
    return new Intl.NumberFormat("en-US", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(amount);
}

/**
 * Sent to the client when their case is marked fully completed while a balance
 * is still owed on the case's fees contracts. Automated — the closing note tells
 * the client to ignore it if they have already paid.
 *
 * `clientName` is the name on the contract that carries the balance, falling
 * back to the customer record. It is optional because older contracts and
 * customer rows can both be nameless; the greeting stays generic then.
 */
export function buildOutstandingBalanceMessage(
    remaining: number,
    clientName?: string | null,
): string {
    const greeting = clientName?.trim() ? `عزيزي العميل / ${clientName.trim()}` : "عزيزي العميل:";
    return `${greeting}

تهديكم شركة سعد البقمي للمحاماة والاستشارات القانونية أطيب التحايا

ونفيدكم بأنه قد تم الانتهاء من جميع الأعمال والإجراءات المتعلقة بالمعاملة الخاصة بكم وفقًا للعقد المبرم بيننا، ونشكر لكم ثقتكم الغالية التي نعتز بها.

ونود تذكيركم باستحقاق الدفعة الأخيرة من العقد ومقدارها ${formatAmount(remaining)} ريال سعودي، ونأمل التكرم بإتمام سدادها في أقرب وقت، وذلك لاستكمال إغلاق الملف وإنهاء جميع الإجراءات المالية الخاصة بالعقد.

ولأي استفسار أو رغبة في تزويدكم ببيان المبلغ أو وسائل السداد، يسعدنا خدمتكم في أي وقت.

ملاحظة: هذه رسالة آلية وتم إرسالها بشكل آلي من نظام التشغيل الداخلي، وفي حال تم سداد المبلغ المستحق مؤخرًا أو كانت هناك أي إتفاقات أُخرى ،يرجى تجاهل هذه الرسالة .. مع خالص شكرنا وتقديرنا.`;
}

export function buildCaseStatusChangeMessage(update: {
    customerName?: string | null;
    caseReference: string;
    changes: string[];
}): string {
    const greeting = update.customerName?.trim() ? `عزيزي العميل / ${update.customerName.trim()}` : "عزيزي العميل:";
    return `${greeting}

شركة سعد البقمي للمحاماة والاستشارات القانونية
نفيدكم بتحديث حالة القضية رقم ${update.caseReference}:

${update.changes.join("\n")}

هذه رسالة آلية لإبقائكم على اطلاع بمستجدات قضيتكم. لأي استفسار يسعدنا تواصلكم مع المكتب.`;
}

const CASE_STAGE_UPDATES: Record<CaseStage, string> = {
    FILE_REVIEW: "بأنه جارٍ العمل على دراسة الملفات، تمهيدًا لاستكمال الإجراءات اللازمة ورفعها عبر منصة ناجز.",
    FILED: "بأنه تم رفع الدعوى عبر منصة ناجز، ونتابع حاليًا ما يستجد بشأن إجراءاتها.",
    UNDER_REVIEW: "بأن الدعوى تخضع حاليًا للمراجعة لدى الجهة المختصة، ونتابع إجراءاتها بشكل مستمر.",
    ACCEPTED: "بأنه تم قبول قيد الدعوى، وبدأت إجراءات نظرها لدى الجهة المختصة، وسنوافيكم بما يستجد بشأنها.",
    FIRST_INSTANCE: "بأن القضية تسير حاليًا في مرحلتها الابتدائية، ونتابع إجراءاتها ونستكمل ونُحضر ما يلزم لكل جلسة قضائية وسيقوم النظام بإرسال رسائل آلية لتنبيهكم قبل موعد كل جلسة.",
    APPEAL: "بأن القضية في مرحلة الاستئناف، ونتابع إجراءاتها بالتنسيق معكم وندعوكم للتواصل معنا في حال وجود أي اقتراحات أو ملاحظات تخص هذه المرحلة.",
    CASSATION: "بأن القضية في مرحلة النقض، ونتابع إجراءاتها بالتنسيق معكم وندعوكم للتواصل معنا في حال وجود أي اقتراحات أو ملاحظات تخص هذه المرحلة.",
    RETRIAL: "بأن القضية في مرحلة التماس إعادة النظر، ونتابع إجراءاتها بالتنسيق معكم وندعوكم للتواصل معنا في حال وجود أي اقتراحات أو ملاحظات تخص هذه المرحلة.",
    ENFORCEMENT: "بأن القضية دخلت مرحلة التنفيذ، وسيتم تقديم طلب التنفيذ ونتابع الإجراءات المتعلقة بالتنسيق معكم وندعوكم للتواصل معنا في حال وجود أي اقتراحات أو ملاحظات تخص هذه المرحلة.",
    ENFORCEMENT_ACCEPTED: "بأنه تم قبول طلب التنفيذ، ونتابع الإجراءات المرتبطة به، وسنوافيكم بأي مستجدات.",
};

export function buildCaseStageMessage(stage: CaseStage, caseNumber?: string | null): string {
    const reference = caseNumber?.trim();
    return `عزيزنا العميل،
تهديكم شركة سعد البقمي للمحاماة والاستشارات القانونية أطيب التحايا، وتشكر لكم ثقتكم الغالية. وحرصًا منا على إبقائكم على اطلاع دائم بمجريات معاملتكم لدينا، نفيدكم ${CASE_STAGE_UPDATES[stage]}${reference ? `\nرقم القضية: ${reference}` : ""}
مع تحيات شركة سعد البقمي للمحاماة والاستشارات القانونية
-رفيقك القانوني-`;
}
