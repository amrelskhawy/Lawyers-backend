import type { Case } from '@prisma/client';
import { sumAmounts, round2 } from '../../core/utils/money.js';

type SessionCase = Pick<Case, 'sessionDate' | 'completedAt'>;
type ContractBalance = { totalFees: Parameters<typeof sumAmounts>[0][number]; payments: { amount: Parameters<typeof sumAmounts>[0][number] }[] };

export function riyadhPeriodStart(now: Date, months: number): Date {
    const [year, month] = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }).split('-').map(Number);
    return new Date(Date.UTC(year!, month! - months, 1, -3));
}

export function upcomingSessions<T extends SessionCase>(cases: T[], now: Date): T[] {
    return cases.filter(c => c.sessionDate && c.sessionDate >= now && !c.completedAt)
        .sort((a, b) => a.sessionDate!.getTime() - b.sessionDate!.getTime());
}

export function contractBalances(contracts: ContractBalance[]) {
    const total = sumAmounts(contracts.map(c => c.totalFees));
    const collected = sumAmounts(contracts.flatMap(c => c.payments.map(p => p.amount)));
    return {
        total, collected, outstanding: round2(total - collected),
        unpaidContracts: contracts.filter(c => Number(c.totalFees ?? 0) > sumAmounts(c.payments.map(p => p.amount))).length,
    };
}
