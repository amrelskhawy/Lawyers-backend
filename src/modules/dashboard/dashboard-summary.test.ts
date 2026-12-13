import { describe, expect, it } from 'vitest';
import { contractBalances, upcomingSessions, riyadhPeriodStart } from './dashboard-summary.js';

describe('dashboard summary', () => {
    it('uses the Saudi calendar month across UTC midnight and year boundaries', () => {
        const newYearInRiyadh = new Date('2026-12-31T22:30:00Z');
        expect(riyadhPeriodStart(newYearInRiyadh, 1).toISOString()).toBe('2026-12-31T21:00:00.000Z');
        expect(riyadhPeriodStart(newYearInRiyadh, 6).toISOString()).toBe('2026-07-31T21:00:00.000Z');
    });
    it('excludes completed, past and unscheduled cases and orders upcoming sessions', () => {
        const now = new Date('2026-12-08T09:00:00Z');
        const cases = [
            { id: 'future', sessionDate: new Date('2026-12-09T09:00:00Z'), completedAt: null },
            { id: 'completed', sessionDate: new Date('2026-12-10T09:00:00Z'), completedAt: now },
            { id: 'past', sessionDate: new Date('2026-12-07T09:00:00Z'), completedAt: null },
            { id: 'unscheduled', sessionDate: null, completedAt: null },
            { id: 'now', sessionDate: now, completedAt: null },
        ];
        expect(upcomingSessions(cases, now).map(c => c.id)).toEqual(['now', 'future']);
        expect(cases[0].id).toBe('future');
    });

    it('totals decimal amounts without counting paid or overpaid contracts as unpaid', () => {
        const contracts = [
            { totalFees: '100.30', payments: [{ amount: '0.10' }, { amount: '0.20' }] },
            { totalFees: '50', payments: [{ amount: '50' }] },
            { totalFees: '10', payments: [{ amount: '15' }] },
            { totalFees: null, payments: [] },
        ];
        expect(contractBalances(contracts)).toEqual({ total: 160.3, collected: 65.3, outstanding: 95, unpaidContracts: 1 });
    });

    it('reports empty accounts as zero without inventing revenue', () => {
        expect(contractBalances([])).toEqual({ total: 0, collected: 0, outstanding: 0, unpaidContracts: 0 });
    });
});
