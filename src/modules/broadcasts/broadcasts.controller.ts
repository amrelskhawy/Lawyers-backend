import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { BroadcastsService } from "./broadcasts.service.js";

const broadcastsService = new BroadcastsService();

function payload(req: Request) {
    let roles: string[] | undefined;
    if (typeof req.body?.roles === "string") {
        try {
            const parsed = JSON.parse(req.body.roles);
            if (!Array.isArray(parsed) || !parsed.every((role) => typeof role === "string")) {
                throw new Error("Invalid roles");
            }
            roles = parsed;
        } catch {
            throw new AppResponse(false, "BROADCAST_INVALID_ROLES", null, 400);
        }
    }
    return { label: req.body?.label, message: req.body?.message, search: req.body?.search, role: req.body?.role, roles, file: req.file };
}

export const listBroadcastDeliveries = asyncHandler(async (req: Request, res: Response) => {
    const { data, meta } = await broadcastsService.listDeliveries(req.query);
    res.status(200).json(new AppResponse(true, "BROADCAST_DELIVERIES_RETRIEVED", data, 200, meta));
});

export const refreshBroadcastDeliveryStatuses = asyncHandler(async (req: Request, res: Response) => {
    const messageIds = Array.isArray(req.body?.messageIds) ? req.body.messageIds.map(String) : [];
    const updates = await broadcastsService.refreshDeliveryStatuses(messageIds);
    res.status(200).json(new AppResponse(true, "BROADCAST_DELIVERY_STATUSES_REFRESHED", updates));
});

export const broadcastToUsers = asyncHandler(async (req: Request, res: Response) => {
    const result = await broadcastsService.sendToUsers(payload(req));
    res.status(200).json(new AppResponse(true, "BROADCAST_SENT", result));
});

export const broadcastToCustomers = asyncHandler(async (req: Request, res: Response) => {
    const result = await broadcastsService.sendToCustomers(payload(req));
    res.status(200).json(new AppResponse(true, "BROADCAST_SENT", result));
});
