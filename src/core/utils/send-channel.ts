import { AppResponse } from "./AppResponse.js";

/** How a document is delivered to the client. */
export type SendChannel = "whatsapp" | "email";

/**
 * Read the `channel` from a send request body. Omitted → WhatsApp, so older
 * callers that only knew WhatsApp keep working.
 */
export function parseSendChannel(value: unknown): SendChannel {
    if (value === undefined || value === null || value === "") return "whatsapp";
    if (value === "whatsapp" || value === "email") return value;
    throw new AppResponse(false, "INVALID_SEND_CHANNEL", null, 400);
}
