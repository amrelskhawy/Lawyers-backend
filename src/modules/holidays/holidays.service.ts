import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { startOfDay, format } from "date-fns";
import { HolidayPayload } from "./holidays.types.js";
import { appEvents, SystemEvents } from "../../core/utils/events.js";
import { parseTimeTo24h } from "./holidays.types.js";
import { parseListQuery, buildMeta } from "../../core/utils/pagination.js";
import { dayRange } from "../../core/utils/day-range.js";

type HolidayWindow = { isFullDay: boolean; startTime: string | null; endTime: string | null };

function bookingMinutes(time: string) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(time);
    return match ? Number(match[1]) * 60 + Number(match[2]) : parseTimeTo24h(time);
}

export class HolidaysService {
    async createHoliday(payload: HolidayPayload) {
        const date = this.normalizedHolidayDate(payload.date);
        const window = this.holidayWindow(payload);
        const blocksBookings = payload.blocksBookings ?? true;
        if (blocksBookings) {
            await this.assertNoHolidayOverlap(date, window);
            await this.assertNoBookingOverlap(date, window);
        }
        const holiday = await prisma.holiday.create({
            data: { date, name: payload.name, ...window, blocksBookings },
        });
        appEvents.emitDataChange(SystemEvents.HOLIDAY_CREATED, { holidayId: holiday.id });
        return { ...holiday, date: format(holiday.date, "yyyy-MM-dd") };
    }

    async updateHoliday(id: string, payload: HolidayPayload) {
        const existing = await prisma.holiday.findUnique({ where: { id } });
        if (!existing) throw new AppResponse(false, "HOLIDAY_NOT_FOUND", null, 404);
        const date = this.normalizedHolidayDate(payload.date);
        const window = this.holidayWindow(payload);
        const blocksBookings = payload.blocksBookings ?? true;
        if (blocksBookings) {
            await this.assertNoHolidayOverlap(date, window, id);
            await this.assertNoBookingOverlap(date, window);
        }
        const holiday = await prisma.holiday.update({ where: { id }, data: { date, name: payload.name, ...window, blocksBookings } });
        appEvents.emitDataChange(SystemEvents.HOLIDAY_UPDATED, { holidayId: id });
        return { ...holiday, date: format(holiday.date, "yyyy-MM-dd") };
    }

    private normalizedHolidayDate(requestedDate: Date) {
        const parsedDate = new Date(requestedDate);
        if (isNaN(parsedDate.getTime())) throw new AppResponse(false, "INVALID_DATE", null, 400);
        const date = startOfDay(parsedDate);
        if (date < startOfDay(new Date())) throw new AppResponse(false, "DATE_IN_PAST", null, 400);
        return date;
    }

    private holidayWindow(payload: HolidayPayload) {
        const isFullDay = payload.isFullDay || (!payload.startTime && !payload.endTime);
        if (isFullDay) return { isFullDay, startTime: null, endTime: null };
        const startTime = payload.startTime || "00:00";
        const endTime = payload.endTime || "23:59";
        if (parseTimeTo24h(startTime) >= parseTimeTo24h(endTime)) {
            throw new AppResponse(false, "INVALID_TIME_RANGE", null, 400);
        }
        return { isFullDay, startTime, endTime };
    }

    private async assertNoHolidayOverlap(date: Date, window: HolidayWindow, excludeId?: string) {
        const existingHolidays = await prisma.holiday.findMany({ where: { date, blocksBookings: true, ...(excludeId ? { id: { not: excludeId } } : {}) } });
        for (const holiday of existingHolidays) {
            if (holiday.isFullDay || window.isFullDay) {
                throw new AppResponse(false, "HOLIDAY_FULL_DAY_EXISTS", null, 409);
            }
            const startsBeforeEnd = parseTimeTo24h(window.startTime || "00:00") < parseTimeTo24h(holiday.endTime || "23:59");
            const endsAfterStart = parseTimeTo24h(window.endTime || "23:59") > parseTimeTo24h(holiday.startTime || "00:00");
            if (startsBeforeEnd && endsAfterStart) throw new AppResponse(false, "HOLIDAY_OVERLAP", null, 409);
        }
    }

    private async assertNoBookingOverlap(date: Date, window: HolidayWindow) {
        const bookings = await prisma.booking.findMany({
            where: { date, status: { in: ['PENDING', 'CONFIRMED'] } },
            select: { startTime: true, endTime: true },
        });
        const conflicts = bookings.filter(booking => window.isFullDay || !booking.startTime || !booking.endTime || (
            bookingMinutes(booking.startTime) < bookingMinutes(window.endTime || '11:59 PM') &&
            bookingMinutes(booking.endTime) > bookingMinutes(window.startTime || '12:00 AM')
        )).length;
        if (conflicts) throw new AppResponse(false, 'HOLIDAY_BOOKING_CONFLICT', { count: conflicts }, 409);
    }

    async getHolidaysByRange(startDate: Date, endDate: Date) {
        const holidays = await prisma.holiday.findMany({
            where: {
                date: {
                    gte: startOfDay(startDate),
                    lte: startOfDay(endDate),
                },
            },
            orderBy: { date: "asc" },
        });

        return holidays.map(h => ({
            ...h,
            date: format(h.date, "yyyy-MM-dd")
        }));
    }

    async getHolidays() {
        const holidays = await prisma.holiday.findMany({
            orderBy: { date: "asc" },
        });

        return holidays.map(h => ({
            ...h,
            date: format(h.date, "yyyy-MM-dd")
        }));
    }

    async listHolidays(query: Record<string, unknown>) {
        const isPaginated = query.page !== undefined || query.limit !== undefined;

        const where: any = {};
        const search = typeof query.search === "string" ? query.search.trim() : "";
        if (search) {
            where.name = { contains: search, mode: "insensitive" };
        }

        if (!isPaginated) {
            const holidays = await prisma.holiday.findMany({
                where,
                orderBy: { date: "asc" },
            });
            return {
                data: holidays.map(h => ({ ...h, date: format(h.date, "yyyy-MM-dd") })),
                meta: null,
            };
        }

        // `date` picks one day; `dateFrom` / `dateTo` bound a range. Holiday dates are stored at UTC midnight.
        const range = dayRange(query.date ?? query.dateFrom, query.date ?? query.dateTo, "Z");
        if (range) where.date = range;
        const summaryWhere = { ...where };
        if (query.isFullDay === 'true' || query.isFullDay === 'false') where.isFullDay = query.isFullDay === 'true';
        const q = parseListQuery(query);
        const [total, holidays, kinds, unspecified] = await Promise.all([
            prisma.holiday.count({ where }),
            prisma.holiday.findMany({
                where,
                orderBy: q.sortBy && ["name", "date", "startTime", "endTime"].includes(q.sortBy) ? { [q.sortBy]: q.sortOrder } : { date: "asc" },
                skip: q.skip,
                take: q.take,
            }),
            prisma.holiday.groupBy({ by: ['isFullDay'], where: summaryWhere, _count: { _all: true } }),
            prisma.holiday.count({ where: { ...summaryWhere, isFullDay: false, OR: [{ startTime: null }, { endTime: null }] } }),
        ]);

        return {
            data: holidays.map(h => ({ ...h, date: format(h.date, "yyyy-MM-dd") })),
            meta: { ...buildMeta(total, q.page, q.limit), summary: {
                unspecified,
                total: kinds.reduce((sum, group) => sum + group._count._all, 0),
                fullDay: kinds.find(group => group.isFullDay)?._count._all ?? 0,
                partialDay: kinds.find(group => !group.isFullDay)?._count._all ?? 0,
            } },
        };
    }

    async deleteHoliday(id: string) {
        const existingHoliday = await prisma.holiday.findUnique({ where: { id } });
        if (!existingHoliday) {
            throw new AppResponse(false, "HOLIDAY_NOT_FOUND", null, 404);
        }

        const result = await prisma.holiday.delete({
            where: { id },
        });

        appEvents.emitDataChange(SystemEvents.HOLIDAY_DELETED, { holidayId: existingHoliday.id });

        return result;
    }

    async deleteMultipleHolidays(ids: string[]) {
        const results = await prisma.holiday.deleteMany({
            where: {
                id: {
                    in: ids
                }
            }
        })

        return { deletedCount: results.count };
    }
}
