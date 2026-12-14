import { Response } from "express";
import asyncHandler from "express-async-handler";
import { TasksService } from "./tasks.service.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import type { AuthRequest } from "../../core/middlewares/authMiddleware.js";
import type { TaskFilters, TaskOwnership } from "./tasks.types.js";
import type { TaskPriority, TaskStatus } from "@prisma/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A malformed id is ignored rather than sent to the database. */
const readUuid = (value: unknown) =>
    typeof value === "string" && UUID.test(value) ? value : undefined;
const readUserId = (query: AuthRequest["query"]) => readUuid(query.userId);

const readFilters = (query: AuthRequest["query"]): TaskFilters => {
    const pick = <T extends string>(value: unknown, allowed: readonly string[]) =>
        typeof value === "string" && allowed.includes(value) ? (value as T) : undefined;

    return {
        mine: pick<TaskOwnership>(query.mine, ["created", "assigned"]),
        status: pick<TaskStatus>(query.status, ["TODO", "IN_PROGRESS", "DONE"]),
        excludeStatus: pick<TaskStatus>(query.excludeStatus, ["TODO", "IN_PROGRESS", "DONE"]),
        priority: pick<TaskPriority>(query.priority, ["LOW", "MEDIUM", "HIGH"]),
        caseId: typeof query.caseId === "string" ? query.caseId : undefined,
        userId: readUserId(query),
        createdById: readUuid(query.createdById),
    };
};

export const listTasks = asyncHandler(async (req: AuthRequest, res: Response) => {
    if (req.query.page !== undefined || req.query.limit !== undefined) {
        const result = await TasksService.listPage(req.user, readFilters(req.query), req.query);
        res.status(200).json(new AppResponse(true, 'TASKS_RETRIEVED_SUCCESS', result.data, 200, result.meta));
        return;
    }
    const data = await TasksService.list(req.user, readFilters(req.query));
    res.status(200).json(new AppResponse(true, "TASKS_RETRIEVED_SUCCESS", data));
});

export const listAssignableUsers = asyncHandler(async (_req: AuthRequest, res: Response) => {
    const data = await TasksService.listAssignableUsers();
    res.status(200).json(new AppResponse(true, "TASK_ASSIGNABLE_USERS_RETRIEVED_SUCCESS", data));
});

export const getOpenTasksCount = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await TasksService.openCount(req.user, readUserId(req.query));
    res.status(200).json(new AppResponse(true, "TASKS_OPEN_COUNT_RETRIEVED_SUCCESS", data));
});

export const getTask = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await TasksService.getOne(req.params.id as string, req.user);
    res.status(200).json(new AppResponse(true, "TASK_RETRIEVED_SUCCESS", data));
});

export const createTask = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await TasksService.create(req.user, req.body);
    res.status(201).json(new AppResponse(true, "TASK_CREATED_SUCCESS", data));
});

export const updateTask = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await TasksService.update(req.params.id as string, req.user, req.body);
    res.status(200).json(new AppResponse(true, "TASK_UPDATED_SUCCESS", data));
});

export const updateTaskProgress = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await TasksService.updateProgress(req.params.id as string, req.user.id, req.body);
    res.status(200).json(new AppResponse(true, "TASK_PROGRESS_UPDATED_SUCCESS", data));
});

export const deleteTask = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await TasksService.remove(req.params.id as string, req.user);
    res.status(200).json(new AppResponse(true, "TASK_DELETED_SUCCESS", data));
});

export const deleteMultipleTasks = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await TasksService.removeMany(req.body.ids, req.user);
    res.status(200).json(new AppResponse(true, "TASKS_DELETED_SUCCESS", data));
});
