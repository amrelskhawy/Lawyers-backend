import { z } from "zod";

const phoneRegex = /^\+?[0-9\s\-()]{7,20}$/;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CreateFeedbackSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().regex(emailRegex, "Invalid email format"),
  phone: z.string().trim().regex(phoneRegex, "Invalid phone number format"),
  message: z.string().trim().min(5, "Message must be at least 5 characters").max(1000),
  rating: z.coerce.number().int().min(1).max(5).optional(),
});

export type CreateFeedbackPayload = z.infer<typeof CreateFeedbackSchema>;
