import { z } from 'zod';

export const FollowUpPayload = z.object({
    caseId: z.string().uuid(),
    content: z.string().trim().min(1).max(20000),
    attachmentId: z.string().uuid().nullable().optional(),
}).strict();

export type FollowUpInput = z.infer<typeof FollowUpPayload>;
