import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = { service: { count: vi.fn(), findMany: vi.fn(), create: vi.fn() } };
vi.mock('../../core/db/prisma.js', () => ({ default: prismaMock }));
vi.mock('../../core/utils/events.js', () => ({ appEvents: { emitDataChange: vi.fn() }, SystemEvents: { SERVICE_CREATED: 'created' } }));
const { ServiceService } = await import('./services.service.js');
const service = new ServiceService();
beforeEach(() => { vi.clearAllMocks(); prismaMock.service.count.mockResolvedValue(1); prismaMock.service.findMany.mockResolvedValue([{ id: 'service' }]); });

describe('dashboard service list', () => {
  it('combines category and search filters for both rows and pagination totals', async () => {
    const result = await service.listServices({ page: '2', limit: '10', categoryId: 'REAL_ESTATE', search: 'legal' });
    const where = prismaMock.service.count.mock.calls[0]![0].where;
    expect(where.categoryId).toBe('REAL_ESTATE');
    expect(where.AND[0].OR).toContainEqual({ name_ar: { contains: 'legal', mode: 'insensitive' } });
    expect(prismaMock.service.findMany).toHaveBeenCalledWith(expect.objectContaining({ where, skip: 10, take: 10 }));
    expect(result.meta?.total).toBe(1);
  });
  it('filters by the installment-plan switch when the dashboard asks for it', async () => {
    await service.listServices({ page: '1', isInstallmentPlans: 'true' } as never);
    expect(prismaMock.service.count.mock.calls[0]![0].where).toEqual({ isInstallmentPlans: true });
  });
  it('keeps the public non-paginated service response unchanged', async () => {
    const result = await service.listServices({ categoryId: 'REAL_ESTATE' });
    expect(prismaMock.service.findMany).toHaveBeenCalledWith({ orderBy: { createdAt: 'desc' } });
    expect(prismaMock.service.count).not.toHaveBeenCalled();
    expect(result.meta).toBeNull();
  });
  it('does not pass arbitrary category input into Prisma', async () => {
    await service.listServices({ page: '1', categoryId: { not: null } });
    expect(prismaMock.service.count).toHaveBeenCalledWith({ where: {} });
  });
});

describe('service creation', () => {
  it('persists the installment-plan switch selected in the form', async () => {
    prismaMock.service.create.mockResolvedValue({ id: 'new-service' });
    await service.createService({ name_ar: 'خدمة', name_en: 'Service', price: 20, isInstallmentPlans: true });
    expect(prismaMock.service.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ isInstallmentPlans: true }) }));
  });
});
