import { describe, expect, it, vi } from 'vitest';
vi.mock('./financials.controller.js', () => ({
    getFinancialsSummary: vi.fn(), getFinancialsContracts: vi.fn(), getFinancialsYears: vi.fn(),
}));
vi.mock('./financials.validator.js', () => ({ validateFinancialsQuery: vi.fn() }));
import router from './financials.routes.js';

// The role middleware is shared by every financial endpoint.
const gate = router.stack[1].handle;
describe('financial access', () => {
    it('rejects moderators before any financial handler runs', async () => {
        const next = vi.fn();
        await gate({ user: { role: 'MODERATOR' } } as any, {} as any, next);
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    });
    it.each(['ADMIN', 'RECEPTIONIST', 'LAWYER', 'CONSULTANT'])('preserves access for %s', async role => {
        const next = vi.fn();
        await gate({ user: { role } } as any, {} as any, next);
        expect(next).toHaveBeenCalledWith();
    });
});
