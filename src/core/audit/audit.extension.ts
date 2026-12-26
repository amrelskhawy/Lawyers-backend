import type { PrismaClient } from "@prisma/client";
import { currentAuditRequest, type AuditRequest } from "./audit-context.js";
import { AuditRow, diffRows, primaryKeyField, snapshot } from "./audit-values.js";

/** The audit trail itself, plus high-volume system state that would only add noise. */
const EXCLUDED_MODELS = new Set(["AuditLog", "ActivityLog", "Token", "Reminder"]);

const WRITE_OPERATIONS = new Set([
    "create",
    "update",
    "upsert",
    "delete",
    "createMany",
    "updateMany",
    "deleteMany",
]);

type AnyClient = Record<string, any>;
type Action = "CREATE" | "UPDATE" | "DELETE";

interface AuditEntry {
    action: Action;
    entity: string;
    recordId: string | null;
    bulkCount?: number;
    changedFields: string[];
    oldValues?: AuditRow;
    newValues?: AuditRow;
}

interface Operation {
    client: AnyClient;
    model: string;
    operation: string;
    args: any;
    query: (args: any) => Promise<any>;
}

/** What one write did, as seen by the audit layer: the rows before it and what the query returned. */
interface WriteContext {
    delegate: AnyClient;
    model: string;
    pk: string;
    operation: string;
    before: AuditRow[];
    result: any;
}

const delegateName = (model: string) => model.charAt(0).toLowerCase() + model.slice(1);

function createEntry(model: string, pk: string, row: AuditRow): AuditEntry {
    return { action: "CREATE", entity: model, recordId: String(row[pk]), changedFields: [], newValues: snapshot(row) };
}

function deleteEntry(model: string, pk: string, row: AuditRow): AuditEntry {
    return { action: "DELETE", entity: model, recordId: String(row[pk]), changedFields: [], oldValues: snapshot(row) };
}

/** Null when the write changed nothing, so no-op writes leave no trail. */
function updateEntry(model: string, pk: string, before: AuditRow, after: AuditRow): AuditEntry | null {
    const diff = diffRows(before, after);
    if (diff.changedFields.length === 0) return null;
    return {
        action: "UPDATE",
        entity: model,
        recordId: String(after[pk]),
        changedFields: diff.changedFields,
        oldValues: diff.oldValues,
        newValues: diff.newValues,
    };
}

/** One summary entry for a bulk insert: the individual rows are not returned by Prisma. */
const bulkEntry = (model: string, count: number): AuditEntry => ({
    action: "CREATE",
    entity: model,
    recordId: null,
    bulkCount: count,
    changedFields: [],
});

/** Attach the request/actor context and write the entries in one statement. */
async function writeEntries(client: AnyClient, entries: AuditEntry[], request: AuditRequest | undefined) {
    if (entries.length === 0) return;
    const actor = request?.req.user;
    await client.auditLog.createMany({
        data: entries.map((e) => ({
            action: e.action,
            entity: e.entity,
            recordId: e.recordId,
            bulkCount: e.bulkCount,
            changedFields: e.changedFields,
            oldValues: e.oldValues,
            newValues: e.newValues,
            source: request ? "HTTP" : "SYSTEM",
            actorId: actor?.id ?? null,
            actorName: actor?.name ?? null,
            actorEmail: actor?.email ?? null,
            actorRole: actor?.role ?? null,
            requestId: request?.requestId ?? null,
            method: request?.method ?? null,
            path: request?.path ?? null,
            ipAddress: request?.ipAddress ?? null,
            userAgent: request?.userAgent ?? null,
        })),
    });
}

/**
 * Rows as they are before a write. Unique-where operations (update, upsert, delete) must
 * use findUnique: findMany rejects compound unique keys such as `caseId_date`.
 */
async function rowsBefore(delegate: AnyClient, operation: string, where: unknown): Promise<AuditRow[]> {
    if (operation === "create") return [];
    if (operation === "update" || operation === "upsert" || operation === "delete") {
        const row: AuditRow | null = await delegate.findUnique({ where });
        return row ? [row] : [];
    }
    return delegate.findMany({ where });
}

async function rowsByIds(delegate: AnyClient, pk: string, ids: unknown[]): Promise<AuditRow[]> {
    if (ids.length === 0) return [];
    return delegate.findMany({ where: { [pk]: { in: ids } } });
}

/**
 * The row after a single-record write. When the query did not select the primary key,
 * the returned value is the only view of the row there is.
 */
async function rowAfterWrite({ delegate, pk, result }: WriteContext): Promise<AuditRow | undefined> {
    const id = result?.[pk];
    if (id === undefined) return result;
    const [row] = await rowsByIds(delegate, pk, [id]);
    return row;
}

async function entriesForUpdates({ delegate, model, pk, before }: WriteContext): Promise<AuditEntry[]> {
    const afterById = new Map(
        (await rowsByIds(delegate, pk, before.map((r) => r[pk]))).map((r) => [String(r[pk]), r]),
    );
    return before.flatMap((row) => {
        const after = afterById.get(String(row[pk]));
        const entry = after && updateEntry(model, pk, row, after);
        return entry ? [entry] : [];
    });
}

async function entriesFor(write: WriteContext): Promise<AuditEntry[]> {
    const { model, pk, operation, before } = write;
    if (operation === "create") {
        const after = await rowAfterWrite(write);
        return after ? [createEntry(model, pk, after)] : [];
    }
    if (operation === "upsert") {
        const after = await rowAfterWrite(write);
        if (!after) return [];
        const entry = before.length > 0 ? updateEntry(model, pk, before[0], after) : createEntry(model, pk, after);
        return entry ? [entry] : [];
    }
    if (operation === "update" || operation === "updateMany") return entriesForUpdates(write);
    return before.map((row) => deleteEntry(model, pk, row));
}

/**
 * Run one Prisma write and record what it changed. The before/after reads and the audit
 * insert use the un-extended base client, so they are not part of any `$transaction`:
 * Prisma query hooks cannot reach the transaction client. The codebase opens no
 * transactions today; if one is added, its audit rows need a transaction-aware writer.
 */
export async function auditOperation({ client, model, operation, args, query }: Operation) {
    const pk = primaryKeyField(model);
    if (!WRITE_OPERATIONS.has(operation) || EXCLUDED_MODELS.has(model) || !pk) {
        return query(args);
    }

    const request = currentAuditRequest();
    if (operation === "createMany") {
        const result = await query(args);
        await writeEntries(client, [bulkEntry(model, result.count)], request);
        return result;
    }

    const delegate = client[delegateName(model)];
    const before = await rowsBefore(delegate, operation, args.where);
    const result = await query(args);
    const entries = await entriesFor({ delegate, model, pk, operation, before, result });
    await writeEntries(client, entries, request);
    return result;
}

/** The app's Prisma client with every model write audited. */
export function withAudit(base: PrismaClient) {
    return base.$extends({
        name: "audit",
        query: {
            $allModels: {
                $allOperations({ model, operation, args, query }) {
                    return auditOperation({ client: base as unknown as AnyClient, model, operation, args, query });
                },
            },
        },
    });
}
