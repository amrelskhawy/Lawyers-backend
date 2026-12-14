import type { TaskPriority, TaskStatus } from "@prisma/client";

/** Which half of "my tasks" the caller wants; omitted means both. */
export type TaskOwnership = "created" | "assigned";

export interface TaskFilters {
    mine?: TaskOwnership;
    status?: TaskStatus;
    /** Excludes a single status — used by the main tasks list to hide DONE once a task moves to the completed tab. */
    excludeStatus?: TaskStatus;
    priority?: TaskPriority;
    caseId?: string;
    /** Narrows to tasks this user created or is assigned to — within the caller's own scope, never beyond it. */
    userId?: string;
    /** Narrows to tasks this user created — also within the caller's own scope. */
    createdById?: string;
}

export interface CreateTaskPayload {
    title: string;
    description?: string | null;
    notes?: string | null;
    status?: TaskStatus;
    priority?: TaskPriority;
    dueDate?: string | null;
    caseId?: string | null;
    assigneeIds?: string[];
    /** Honored only when the caller is an ADMIN or MODERATOR — see TasksService.create. */
    isVisibleForOtherAdmins?: boolean;
}

export type UpdateTaskPayload = Partial<CreateTaskPayload>;

/** The slice of a task an assignee may change: status and progress notes. */
export interface TaskProgressPayload {
    status?: TaskStatus;
    notes?: string | null;
}

/** The minimum a permission check needs to know about a task. */
export interface TaskParticipants {
    createdById: string;
    assignees: { userId: string }[];
}
