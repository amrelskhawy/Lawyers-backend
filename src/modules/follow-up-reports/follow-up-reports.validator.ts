import { z } from 'zod';

export const FollowUpPayload = z.object({
    caseId: z.string().uuid(),
    content: z.string().trim().min(1).max(20000),
    attachmentId: z.string().uuid().nullable().optional(),
    attachmentX: z.number().min(0).max(1).optional(),
    attachmentY: z.number().min(0).max(1).optional(),
    attachmentWidth: z.number().min(0.02).max(1).optional(),
    attachmentHeight: z.number().min(0.02).max(1).optional(),
}).strict().refine(p => {
    const coordinates = [p.attachmentX, p.attachmentY, p.attachmentWidth, p.attachmentHeight];
    return coordinates.every(v => v === undefined) || coordinates.every(v => v !== undefined);
}, { message: 'Provide all four image coordinates together' }).refine(p => (p.attachmentX ?? 0.6) + (p.attachmentWidth ?? 0.28) <= 1.000001
    && (p.attachmentY ?? 0.45) + (p.attachmentHeight ?? 0.1) <= 1.000001,
    { message: 'Image must fit inside the report page' });

export type FollowUpInput = z.infer<typeof FollowUpPayload>;
