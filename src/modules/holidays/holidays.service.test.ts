import { beforeEach, describe, expect, it, vi } from 'vitest';
const prismaMock = { holiday: { count: vi.fn(), findMany: vi.fn(), groupBy: vi.fn(), findUnique: vi.fn(), update: vi.fn() }, booking: { findMany: vi.fn() } };
vi.mock('../../core/db/prisma.js', () => ({ default: prismaMock }));
vi.mock('../../core/utils/events.js', () => ({ appEvents: { emitDataChange: vi.fn() }, SystemEvents: { HOLIDAY_UPDATED: 'updated' } }));
const { HolidaysService } = await import('./holidays.service.js');
const service = new HolidaysService();
beforeEach(() => { vi.clearAllMocks(); prismaMock.holiday.count.mockResolvedValue(1); prismaMock.holiday.findMany.mockResolvedValue([]); prismaMock.holiday.groupBy.mockResolvedValue([{ isFullDay: true, _count: { _all: 2 } }, { isFullDay: false, _count: { _all: 1 } }]); prismaMock.booking.findMany.mockResolvedValue([]); });

describe('holiday type filtering', () => {
  it('filters rows and pagination while retaining totals for the summary cards', async () => {
    const result = await service.listHolidays({ page: '1', isFullDay: 'false', search: 'holiday' });
    expect(prismaMock.holiday.count).toHaveBeenCalledWith({ where: { name: { contains: 'holiday', mode: 'insensitive' }, isFullDay: false } });
    expect(prismaMock.holiday.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { name: { contains: 'holiday', mode: 'insensitive' } } }));
    expect(result.meta?.summary).toEqual({ total: 3, fullDay: 2, partialDay: 1, unspecified: 1 });
  });
});

describe('holiday editing', () => {
  const date = new Date('2099-06-10T12:00:00Z');
  const payload = { name: 'Holiday', date, isFullDay: true, blocksBookings: true };
  it('excludes the holiday being edited from overlap checks', async () => {
    prismaMock.holiday.findUnique.mockResolvedValue({ id: 'holiday' });
    prismaMock.holiday.update.mockResolvedValue({ id: 'holiday', date });
    await service.updateHoliday('holiday', payload);
    expect(prismaMock.holiday.findMany).toHaveBeenCalledWith({ where: { date: expect.any(Date), blocksBookings: true, id: { not: 'holiday' } } });
    expect(prismaMock.holiday.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'holiday' }, data: expect.objectContaining({ startTime: null, endTime: null, blocksBookings: true }) }));
  });
  it('does not save an edit that conflicts with an existing booking', async () => {
    prismaMock.holiday.findUnique.mockResolvedValue({ id: 'holiday' });
    prismaMock.booking.findMany.mockResolvedValue([{ startTime: '09:00', endTime: '10:00' }]);
    await expect(service.updateHoliday('holiday', payload)).rejects.toThrow();
    expect(prismaMock.holiday.update).not.toHaveBeenCalled();
  });
  it('returns a missing-record error before attempting updates', async () => {
    prismaMock.holiday.findUnique.mockResolvedValue(null);
    await expect(service.updateHoliday('missing', payload)).rejects.toThrow();
    expect(prismaMock.holiday.update).not.toHaveBeenCalled();
  });
});
