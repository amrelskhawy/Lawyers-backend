import { beforeEach, describe, expect, it, vi } from 'vitest';

const prisma = {
    holiday: { findMany: vi.fn(), create: vi.fn() },
    booking: { findMany: vi.fn() },
};
vi.mock('../../core/db/prisma.js', () => ({ default: prisma }));
const { HolidaysService } = await import('./holidays.service.js');
const service = new HolidaysService();
const payload = { date: new Date('2099-06-15T12:00:00'), name: 'Holiday', isFullDay: false, startTime: '10:00 AM', endTime: '11:00 AM', blocksBookings: true };

beforeEach(() => {
    vi.resetAllMocks();
    prisma.holiday.findMany.mockResolvedValue([]);
    prisma.booking.findMany.mockResolvedValue([]);
    prisma.holiday.create.mockImplementation(async ({ data }) => ({ id: 'holiday', ...data }));
});

describe('holiday booking policy', () => {
    it('permits an informational holiday without checking or blocking bookings', async () => {
        await service.createHoliday({ ...payload, blocksBookings: false });
        expect(prisma.booking.findMany).not.toHaveBeenCalled();
        expect(prisma.holiday.findMany).not.toHaveBeenCalled();
        expect(prisma.holiday.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ blocksBookings: false }) }));
    });
    it.each([
        { startTime: '10:30', endTime: '11:30' },
        { startTime: '10:30 AM', endTime: '11:30 AM' },
        { startTime: null, endTime: null },
    ])('rejects a blocking holiday overlapping an active booking: %j', async booking => {
        prisma.booking.findMany.mockResolvedValue([booking]);
        await expect(service.createHoliday(payload)).rejects.toMatchObject({ statusCode: 409, message: 'HOLIDAY_BOOKING_CONFLICT' });
        expect(prisma.holiday.create).not.toHaveBeenCalled();
    });
    it('allows adjacent bookings and excludes canceled bookings in the query', async () => {
        prisma.booking.findMany.mockResolvedValue([{ startTime: '09:00', endTime: '10:00' }, { startTime: '11:00', endTime: '12:00' }]);
        await service.createHoliday(payload);
        expect(prisma.booking.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: { in: ['PENDING', 'CONFIRMED'] } }) }));
        expect(prisma.holiday.create).toHaveBeenCalled();
    });
    it('rejects any active booking for a full day holiday', async () => {
        prisma.booking.findMany.mockResolvedValue([{ startTime: '08:00', endTime: '09:00' }]);
        await expect(service.createHoliday({ ...payload, isFullDay: true })).rejects.toMatchObject({ statusCode: 409 });
    });
});
