import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { clientIp } from "../utils/client-ip.js";
import type { AuthRequest } from "../middlewares/authMiddleware.js";

export interface AuditRequest {
    requestId: string;
    method: string;
    path: string;
    ipAddress: string | null;
    userAgent: string | null;
    /** Read lazily: `protect` sets `req.user` after this middleware runs. */
    req: AuthRequest;
}

const storage = new AsyncLocalStorage<AuditRequest>();

const MAX_REQUEST_ID_LENGTH = 200;
const MAX_USER_AGENT_LENGTH = 400;

/** Opens the audit scope for one HTTP request. Mount once, before the routes. */
export function auditRequestContext(req: Request, res: Response, next: NextFunction) {
    const incoming = req.headers["x-request-id"];
    const requestId =
        typeof incoming === "string" && incoming.trim() && incoming.length <= MAX_REQUEST_ID_LENGTH
            ? incoming.trim()
            : randomUUID();
    res.setHeader("X-Request-Id", requestId);

    const userAgent = req.headers["user-agent"];
    storage.run(
        {
            requestId,
            method: req.method,
            path: req.originalUrl.split("?")[0],
            ipAddress: clientIp(req),
            userAgent: typeof userAgent === "string" ? userAgent.slice(0, MAX_USER_AGENT_LENGTH) : null,
            req,
        },
        next,
    );
}

/** The request being served, or undefined for background work (cron, scripts). */
export function currentAuditRequest(): AuditRequest | undefined {
    return storage.getStore();
}
