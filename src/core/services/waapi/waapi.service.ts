/**
 * WAAPI WhatsApp integration service.
 * Docs: https://waapi.octopusteam.net/docs
 */

const WAAPI_BASE_URL = "https://waapi.octopusteam.net/api";
/** Without this, a stalled WAAPI request hangs forever and blocks every
 *  later recipient in the same broadcast, since sends happen sequentially. */
const WAAPI_TIMEOUT_MS = 30_000;

function withTimeout(): { signal: AbortSignal; cancel: () => void } {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`WAAPI request timed out after ${WAAPI_TIMEOUT_MS}ms`)), WAAPI_TIMEOUT_MS);
    return { signal: controller.signal, cancel: () => clearTimeout(timer) };
}

/** الحالات المتوقعة (docs): queued, sent, delivered, read, failed. */
export type WaapiDeliveryStatus = "queued" | "sent" | "delivered" | "read" | "failed";

interface WaapiSendResult {
    message_status: string;
    data?: {
        from: string;
        to: string;
        status_code: number;
        /** WAAPI returns this as a JSON number, not a string — callers must String() it before storing. */
        message_id: string | number;
        /** The actual message status at send time — same vocabulary as checkMessagesStatus. */
        status?: WaapiDeliveryStatus;
    };
}

/**
 * WAAPI returns HTTP 200 even when delivery fails — failures are only
 * reported in the JSON body. Treat an error-ish `message_status` as a
 * failure so callers don't mark messages as sent when they never were.
 */
async function parseWaapiResponse(res: Response, context: string): Promise<WaapiSendResult> {
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`WAAPI ${context} failed (${res.status}): ${text}`);
    }
    const body = (await res.json()) as WaapiSendResult;
    if (/error|fail/i.test(body.message_status ?? "")) {
        throw new Error(
            `WAAPI ${context} failed (status: ${body.message_status}, code: ${body.data?.status_code ?? "?"})`,
        );
    }
    return body;
}

function getKeys() {
    const appkey = process.env.WAAPI_APP_KEY;
    const authkey = process.env.WAAPI_AUTH_KEY;

    if (!appkey || !authkey) {
        throw new Error("WAAPI_APP_KEY and WAAPI_AUTH_KEY must be set");
    }
    return { appkey, authkey };
}

function getAuthKey() {
    const authkey = process.env.WAAPI_AUTH_KEY;
    if (!authkey) {
        throw new Error("WAAPI_AUTH_KEY must be set");
    }
    return authkey;
}

export interface WaapiMessageStatus {
    message_id: string;
    status: WaapiDeliveryStatus;
}

/**
 * Check delivery status for a batch of previously sent messages.
 * The send-time response only confirms WAAPI accepted the message — the
 * receiving number may still bounce it later, which only this endpoint reports.
 */
export async function checkMessagesStatus(messageIds: string[]): Promise<WaapiMessageStatus[]> {
    if (!messageIds.length) return [];
    const authkey = getAuthKey();

    const form = new FormData();
    for (const id of messageIds) form.append("message_ids[]", id);

    const { signal, cancel } = withTimeout();
    let res: Response;
    try {
        res = await fetch(`${WAAPI_BASE_URL}/messages/status`, {
            method: "POST",
            headers: { "X-Auth-Key": authkey },
            body: form,
            signal,
        });
    } finally {
        cancel();
    }
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`WAAPI message status check failed (${res.status}): ${text}`);
    }
    const body = await res.json();
    const list = Array.isArray(body) ? body : (body.data ?? []);
    const known = new Set<WaapiDeliveryStatus>(["queued", "sent", "delivered", "read", "failed"]);
    return list
        .filter((entry: any) => known.has(entry.status))
        .map((entry: any) => ({ message_id: String(entry.message_id), status: entry.status as WaapiDeliveryStatus }));
}

/**
 * Send a plain text WhatsApp message.
 */
export async function sendWhatsAppMessage(
    to: string,
    message: string,
): Promise<WaapiSendResult> {
    const { appkey, authkey } = getKeys();

    const form = new FormData();
    form.append("appkey", appkey);
    form.append("authkey", authkey);
    form.append("type", "text");
    form.append("to", to);
    form.append("message", message);

    const { signal, cancel } = withTimeout();
    let res: Response;
    try {
        res = await fetch(`${WAAPI_BASE_URL}/create-message`, {
            method: "POST",
            body: form,
            signal,
        });
    } finally {
        cancel();
    }

    return parseWaapiResponse(res, "send message");
}

/**
 * Send a file (PDF, image, etc.) via WhatsApp with an optional caption.
 * @param to   - Recipient phone number in international format (e.g. "966501234567")
 * @param fileUrl - Publicly accessible URL of the file
 * @param caption - Optional message text sent alongside the file
 */
export async function sendWhatsAppFile(
    to: string,
    fileUrl: string,
    caption?: string,
    fileName?: string,
): Promise<WaapiSendResult> {
    const { appkey, authkey } = getKeys();

    const form = new FormData();
    form.append("appkey", appkey);
    form.append("authkey", authkey);
    form.append("type", "media");
    form.append("to", to);
    form.append("file", fileUrl);
    if (fileName) {
        form.append("filename", fileName);
    }
    if (caption) {
        form.append("message", caption);
    }

    const { signal, cancel } = withTimeout();
    let res: Response;
    try {
        res = await fetch(`${WAAPI_BASE_URL}/create-message`, {
            method: "POST",
            body: form,
            signal,
        });
    } finally {
        cancel();
    }

    return parseWaapiResponse(res, "send file");
}
