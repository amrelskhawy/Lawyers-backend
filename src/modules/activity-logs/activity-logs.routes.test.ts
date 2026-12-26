import type { Request } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
    case: { findMany: vi.fn() },
    activityLog: { findMany: vi.fn(), count: vi.fn() },
}));
vi.mock('../../core/db/prisma.js', () => ({ default: db }));
vi.mock('../../core/middlewares/authMiddleware.js', () => ({
    protect: vi.fn(), requireRole: () => vi.fn(),
}));
import router from './activity-logs.routes.js';

const route = router.stack.find((layer: any) => layer.route?.path === '/');
const handler = route!.route!.stack.at(-1)!.handle;
async function list(query: Record<string, string>) {
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();
    await handler({ query } as Request, res, next);
    expect(next).not.toHaveBeenCalled();
    return db.activityLog.findMany.mock.calls[0][0];
}

beforeEach(() => {
    vi.clearAllMocks();
    db.case.findMany.mockResolvedValue([{ id: 'case-1' }]);
    db.activityLog.findMany.mockResolvedValue([]);
    db.activityLog.count.mockResolvedValue(0);
});

describe('audit log filters', () => {
    it('combines case number, actor, dates, search and pagination for both rows and count', async () => {
        const { where, skip, take } = await list({
            caseNumber: ' 123 ', userId: 'actor-1', from: '2026-12-01', to: '2026-12-02',
            search: 'Ahmed', page: '2', limit: '10', resource: 'Case,SessionReport',
        });
        expect(db.case.findMany).toHaveBeenCalledWith({
            where: { caseNumber: { contains: '123', mode: 'insensitive' } }, select: { id: true },
        });
        expect(where.userId).toBe('actor-1');
        expect(where.createdAt).toEqual({
            gte: new Date('2026-11-30T21:00:00Z'), lt: new Date('2026-12-02T21:00:00Z'),
        });
        expect(where.OR).toContainEqual({ user: { name: { contains: 'Ahmed', mode: 'insensitive' } } });
        expect(where.AND[0].OR).toContainEqual({ resource: 'Case', resourceId: { in: ['case-1'] } });
        expect(where.AND[0].OR).toContainEqual({ details: { path: ['case'], equals: 'case-1' } });
        expect(skip).toBe(10);
        expect(take).toBe(10);
        expect(db.activityLog.count).toHaveBeenCalledWith({ where });
    });
    it('keeps historical case-number matches when the case has been deleted', async () => {
        db.case.findMany.mockResolvedValue([]);
        const { where } = await list({ caseNumber: '123' });
        expect(where.AND[0].OR).toContainEqual({ details: { path: ['caseNumber'], string_contains: '123' } });
    });
    it('does not resolve cases when no case-number filter is supplied', async () => {
        const { where } = await list({ userId: 'actor-1' });
        expect(db.case.findMany).not.toHaveBeenCalled();
        expect(where).toEqual({ userId: 'actor-1' });
    });
});
