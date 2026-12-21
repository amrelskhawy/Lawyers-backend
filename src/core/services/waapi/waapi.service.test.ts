import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { checkMessagesStatus, sendWhatsAppFile, sendWhatsAppMessage } from "./waapi.service.js";

const fetchMock = vi.fn();

function waapiResponse(body: unknown, ok = true) {
    return {
        ok,
        status: ok ? 200 : 500,
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(JSON.stringify(body)),
    };
}

beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    process.env.WAAPI_APP_KEY = "app";
    process.env.WAAPI_AUTH_KEY = "auth";
    fetchMock.mockReset();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("sendWhatsAppFile", () => {
    it("passes the uploaded filename separately from the URL and caption", async () => {
        fetchMock.mockResolvedValue(waapiResponse({ message_status: "Success" }));
        const name = "عقد العميل.pdf";
        await sendWhatsAppFile("966500000000", "https://drive.google.com/uc?id=123", "Please sign", name);
        const form = fetchMock.mock.calls[0][1].body as FormData;
        expect(form.get("filename")).toBe(name);
        expect(form.get("file")).toBe("https://drive.google.com/uc?id=123");
        expect(form.get("message")).toBe("Please sign");
    });

    it("resolves when WAAPI reports success", async () => {
        fetchMock.mockResolvedValue(
            waapiResponse({ message_status: "Success", data: { status_code: 200 } }),
        );

        await expect(
            sendWhatsAppFile("966500000000", "https://files/x.pdf", "hi"),
        ).resolves.toMatchObject({ message_status: "Success" });
    });

    it("throws when WAAPI returns HTTP 200 but message_status is an error", async () => {
        fetchMock.mockResolvedValue(
            waapiResponse({ message_status: "Error", data: { status_code: 400 } }),
        );

        await expect(
            sendWhatsAppFile("966500000000", "https://files/x.pdf", "hi"),
        ).rejects.toThrow(/WAAPI/);
    });
});

describe("sendWhatsAppMessage", () => {
    it("throws when WAAPI returns HTTP 200 but message_status is an error", async () => {
        fetchMock.mockResolvedValue(
            waapiResponse({ message_status: "Failed", data: { status_code: 400 } }),
        );

        await expect(sendWhatsAppMessage("966500000000", "hi")).rejects.toThrow(/WAAPI/);
    });

    it("aborts and throws instead of hanging forever when WAAPI never responds", async () => {
        vi.useFakeTimers();
        fetchMock.mockImplementation(
            (_url: string, options: { signal: AbortSignal }) =>
                new Promise((_resolve, reject) => {
                    options.signal.addEventListener("abort", () => reject(options.signal.reason));
                }),
        );

        const promise = sendWhatsAppMessage("966500000000", "hi");
        const assertion = expect(promise).rejects.toThrow(/timed out/);
        await vi.advanceTimersByTimeAsync(30_000);
        await assertion;

        vi.useRealTimers();
    });
});

describe("checkMessagesStatus", () => {
    it("returns empty without calling WAAPI when there are no ids", async () => {
        await expect(checkMessagesStatus([])).resolves.toEqual([]);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("authenticates with X-Auth-Key and maps the returned statuses", async () => {
        fetchMock.mockResolvedValue(
            waapiResponse({ data: [{ message_id: 89, status: "delivered" }, { message_id: 90, status: "failed" }] }),
        );

        await expect(checkMessagesStatus(["89", "90"])).resolves.toEqual([
            { message_id: "89", status: "delivered" },
            { message_id: "90", status: "failed" },
        ]);

        const [url, options] = fetchMock.mock.calls[0];
        expect(url).toBe("https://waapi.octopusteam.net/api/messages/status");
        expect(options.headers).toMatchObject({ "X-Auth-Key": "auth" });
    });

    it("throws when WAAPI responds with a non-ok status", async () => {
        fetchMock.mockResolvedValue(waapiResponse({ message: "nope" }, false));

        await expect(checkMessagesStatus(["89"])).rejects.toThrow(/WAAPI/);
    });

    it("drops entries whose status isn't one of the five documented values", async () => {
        fetchMock.mockResolvedValue(
            waapiResponse({
                data: [
                    { message_id: 89, status: "delivered" },
                    { message_id: 91, status: "some_future_value" },
                ],
            }),
        );

        await expect(checkMessagesStatus(["89", "91"])).resolves.toEqual([
            { message_id: "89", status: "delivered" },
        ]);
    });
});
