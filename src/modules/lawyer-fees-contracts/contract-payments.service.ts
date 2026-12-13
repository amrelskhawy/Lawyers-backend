import { Prisma } from "@prisma/client";
import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { round2, sumAmounts, toAmount } from "../../core/utils/money.js";
import { ensureCustomerFolder } from "../../core/services/google/customer-folder.js";
import { driveService } from "../../core/services/google/drive.js";
import {
    ALLOWED_CASE_ATTACHMENT_EXTENSIONS,
    fileExtension,
    fixFileNameEncoding,
} from "../../core/utils/wa-file.js";
import type {
    CreateContractPaymentPayload,
    UpdateContractPaymentPayload,
} from "./lawyer-fees-contracts.validator.js";

const paymentInclude = {
    recordedBy: { select: { id: true, name: true } },
    attachments: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.ContractPaymentInclude;

type PaymentRow = Prisma.ContractPaymentGetPayload<{ include: typeof paymentInclude }>;

/** API shape — money as plain numbers, never Prisma Decimals. */
function serialize(p: PaymentRow) {
    return { ...p, amount: toAmount(p.amount) };
}

export interface ContractPaymentsSummary {
    contractId: string;
    /** The contract's agreed fees. 0 when the contract has no total set yet. */
    totalFees: number;
    paidTotal: number;
    remaining: number;
    payments: ReturnType<typeof serialize>[];
}

type UploadedFile = { originalname: string; buffer: Buffer; mimetype: string; size: number };

export class ContractPaymentsService {
    /** Load the contract that owns the payments, or 404. */
    private async requireContract(contractId: string) {
        const contract = await prisma.lawyerFeesContract.findUnique({
            where: { id: contractId },
            select: {
                id: true,
                customerId: true,
                case: { select: { customerId: true } },
                totalFees: true,
                isDeleted: true,
                currency: true,
            },
        });
        if (!contract || contract.isDeleted) {
            throw new AppResponse(false, "LAWYER_FEES_CONTRACT_NOT_FOUND", null, 404);
        }
        return contract;
    }

    /** All live payments on a contract plus the totals derived from them. */
    async listForContract(contractId: string): Promise<ContractPaymentsSummary> {
        const contract = await this.requireContract(contractId);
        const payments = await prisma.contractPayment.findMany({
            where: { contractId, isDeleted: false },
            include: paymentInclude,
            orderBy: { paidAt: "desc" },
        });

        const totalFees = toAmount(contract.totalFees);
        const paidTotal = sumAmounts(payments.map((p) => p.amount));

        return {
            contractId,
            totalFees,
            paidTotal,
            remaining: round2(totalFees - paidTotal),
            payments: payments.map(serialize),
        };
    }

    /**
     * A contract can only take payments once its fees are agreed, and the
     * collected total may never exceed them — there is nothing left to subtract
     * from. `excludePaymentId` lets an edit ignore its own current amount.
     */
    private async assertWithinTotal(
        contractId: string,
        totalFees: number,
        amount: number,
        excludePaymentId?: string,
    ) {
        if (totalFees <= 0) {
            throw new AppResponse(false, "CONTRACT_TOTAL_FEES_NOT_SET", null, 400);
        }
        const others = await prisma.contractPayment.findMany({
            where: {
                contractId,
                isDeleted: false,
                ...(excludePaymentId ? { id: { not: excludePaymentId } } : {}),
            },
            select: { amount: true },
        });
        const projected = round2(sumAmounts(others.map((o) => o.amount)) + amount);
        if (projected > totalFees) {
            throw new AppResponse(
                false,
                "PAYMENT_EXCEEDS_CONTRACT_TOTAL",
                { totalFees, alreadyPaid: sumAmounts(others.map((o) => o.amount)) },
                400,
            );
        }
    }

    async create(
        contractId: string,
        payload: CreateContractPaymentPayload,
        recordedById: string,
        files: UploadedFile[] = [],
    ) {
        const contract = await this.requireContract(contractId);
        const amount = toAmount(payload.amount);
        await this.assertWithinTotal(contractId, toAmount(contract.totalFees), amount);

        // Some older contracts were created from a case without also copying
        // its customerId onto the contract. The case still owns the same
        // customer folder, so use it as a backward-compatible fallback.
        const attachments = await this.uploadAttachments(
            contract.customerId ?? contract.case?.customerId ?? null,
            files,
        );

        await prisma.contractPayment.create({
            data: {
                contractId,
                amount: new Prisma.Decimal(amount),
                paidAt: new Date(payload.paidAt),
                note: payload.note ?? null,
                recordedById,
                attachments: attachments.length ? { create: attachments } : undefined,
            },
        });

        return this.listForContract(contractId);
    }

    /** Store receipt files in the customer's existing Drive folder. */
    private async uploadAttachments(customerId: string | null, files: UploadedFile[]) {
        if (!files.length) return [];
        if (!customerId) {
            throw new AppResponse(false, "CONTRACT_CUSTOMER_REQUIRED_FOR_PAYMENT_ATTACHMENTS", null, 400);
        }

        const prepared = files.map((file) => {
            const fileName = fixFileNameEncoding(file.originalname);
            if (!ALLOWED_CASE_ATTACHMENT_EXTENSIONS.includes(fileExtension(fileName))) {
                throw new AppResponse(
                    false,
                    "ATTACHMENT_UNSUPPORTED_TYPE",
                    { allowed: ALLOWED_CASE_ATTACHMENT_EXTENSIONS },
                    400,
                );
            }
            return { file, fileName };
        });

        const folderId = await ensureCustomerFolder(customerId);
        return Promise.all(prepared.map(async ({ file, fileName }) => {
            const uploaded = await driveService.uploadBuffer(fileName, file.buffer, folderId, file.mimetype);
            if (!uploaded.id) throw new AppResponse(false, "DRIVE_UPLOAD_FAILED", null, 500);
            const url = await driveService.makePublic(uploaded.id);
            return {
                fileName,
                mimeType: file.mimetype,
                sizeBytes: file.size,
                driveFileId: uploaded.id,
                url: url ?? uploaded.webViewLink ?? "",
            };
        }));
    }

    async update(contractId: string, paymentId: string, payload: UpdateContractPaymentPayload) {
        const contract = await this.requireContract(contractId);
        const existing = await prisma.contractPayment.findUnique({ where: { id: paymentId } });
        if (!existing || existing.isDeleted || existing.contractId !== contractId) {
            throw new AppResponse(false, "CONTRACT_PAYMENT_NOT_FOUND", null, 404);
        }

        const data: Prisma.ContractPaymentUpdateInput = {};
        if (payload.amount !== undefined) {
            const amount = toAmount(payload.amount);
            await this.assertWithinTotal(
                contractId,
                toAmount(contract.totalFees),
                amount,
                paymentId,
            );
            data.amount = new Prisma.Decimal(amount);
        }
        if (payload.paidAt !== undefined) data.paidAt = new Date(payload.paidAt);
        if (payload.note !== undefined) data.note = payload.note;

        await prisma.contractPayment.update({ where: { id: paymentId }, data });
        return this.listForContract(contractId);
    }

    async remove(contractId: string, paymentId: string) {
        await this.requireContract(contractId);
        const existing = await prisma.contractPayment.findUnique({ where: { id: paymentId } });
        if (!existing || existing.isDeleted || existing.contractId !== contractId) {
            throw new AppResponse(false, "CONTRACT_PAYMENT_NOT_FOUND", null, 404);
        }
        await prisma.contractPayment.update({
            where: { id: paymentId },
            data: { isDeleted: true },
        });
        return this.listForContract(contractId);
    }

    /**
     * Payment summaries for every live contract on a case, newest first. Backs
     * the payments icon in the cases list: one contract opens straight into the
     * dialog, several show a picker, none is a no-op.
     */
    async listForCase(caseId: string, includeHistory = false) {
        const contracts = await prisma.lawyerFeesContract.findMany({
            where: { caseId, isDeleted: false },
            select: {
                id: true,
                contractNumber: true,
                clientName: true,
                totalFees: true,
                currency: true,
                contractDate: true,
                payments: { where: { isDeleted: false }, select: { amount: true, paidAt: includeHistory } },
            },
            orderBy: { createdAt: "desc" },
        });

        return contracts.map((c) => {
            const totalFees = toAmount(c.totalFees);
            const paidTotal = sumAmounts(c.payments.map((p) => p.amount));
            return {
                id: c.id,
                contractNumber: c.contractNumber,
                clientName: c.clientName,
                contractDate: c.contractDate,
                currency: c.currency,
                totalFees,
                paidTotal,
                remaining: round2(totalFees - paidTotal),
                ...(includeHistory ? { payments: c.payments.map(p => ({ amount: toAmount(p.amount), paidAt: p.paidAt })) } : {}),
            };
        });
    }
}
