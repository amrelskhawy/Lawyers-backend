import { z } from 'zod';

/** Optional bounded calendar window. `to` is exclusive. Legacy reads are unchanged. */
export const BookingCalendarQuery = z.object({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
}).refine(value => Boolean(value.from) === Boolean(value.to), 'Both dates are required')
    .refine(value => !value.from || !value.to || (
        value.from < value.to &&
        new Date(value.to).getTime() - new Date(value.from).getTime() <= 367 * 86400000
    ), 'Calendar range must be positive and no longer than one year');
