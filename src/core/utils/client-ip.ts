import type { Request } from "express";

/** Client IP: first hop of `X-Forwarded-For` when a proxy set it, else the socket address. */
export function clientIp(req: Request): string | null {
    const forwarded = req.headers["x-forwarded-for"];
    const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    return first?.split(",")[0].trim() || req.ip || null;
}
