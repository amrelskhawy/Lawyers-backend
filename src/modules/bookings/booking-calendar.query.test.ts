import { describe, expect, it } from 'vitest';
import { BookingCalendarQuery } from './booking-calendar.query.js';

describe('booking calendar query', () => {
    it('preserves legacy reads and permits leap years', () => {
        expect(BookingCalendarQuery.parse({ customerId: 'existing-customer' })).toEqual({});
        expect(BookingCalendarQuery.parse({ from: '2028-01-01', to: '2029-01-01' })).toEqual({ from: '2028-01-01', to: '2029-01-01' });
    });
    it.each([
        { from: '2026-01-01' }, { from: '2026-02-30', to: '2026-03-01' },
        { from: '2026-02-01', to: '2026-01-01' }, { from: '2026-01-01', to: '2026-01-01' },
        { from: '2026-01-01', to: '2030-01-01' }, { from: ['2026-01-01'], to: '2026-02-01' },
    ])('rejects malformed or unbounded windows: %j', query => {
        expect(BookingCalendarQuery.safeParse(query).success).toBe(false);
    });
});
