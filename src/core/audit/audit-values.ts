import { Prisma } from "@prisma/client";

export type AuditRow = Record<string, unknown>;

export const REDACTED = "[REDACTED]";

/** Fields whose values must never reach the audit trail (credentials, tokens, codes). */
const SECRET_FIELD = /password|token|secret|hash|otp/i;

/** Name of the single-column primary key of a Prisma model, or null if it has none. */
export function primaryKeyField(model: string): string | null {
    const found = Prisma.dmmf.datamodel.models.find((m) => m.name === model);
    return found?.fields.find((f) => f.isId)?.name ?? null;
}

/** Convert a Prisma value into a JSON-safe value (Date, BigInt, Decimal, Json, arrays). */
function toJsonValue(value: unknown): unknown {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "bigint") return value.toString();
    if (value instanceof Uint8Array) return `[BINARY ${value.byteLength} bytes]`;
    if (Array.isArray(value)) return value.map(toJsonValue);
    if (typeof value === "object") {
        const withJson = value as { toJSON?: () => unknown };
        if (typeof withJson.toJSON === "function") return withJson.toJSON();
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toJsonValue(v)]));
    }
    return value;
}

function safeValue(field: string, value: unknown): unknown {
    return SECRET_FIELD.test(field) ? REDACTED : toJsonValue(value);
}

/** Full row as a JSON-safe object with secret fields redacted. */
export function snapshot(row: AuditRow): AuditRow {
    return Object.fromEntries(Object.keys(row).map((k) => [k, safeValue(k, row[k])]));
}

/**
 * Fields whose value differs between two versions of a row. Change detection uses the
 * real values, so a changed password is reported as changed even though it is shown as
 * REDACTED.
 */
export function diffRows(before: AuditRow, after: AuditRow) {
    const changedFields: string[] = [];
    const oldValues: AuditRow = {};
    const newValues: AuditRow = {};

    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const was = JSON.stringify(toJsonValue(before[key]));
        const now = JSON.stringify(toJsonValue(after[key]));
        if (was === now) continue;
        changedFields.push(key);
        oldValues[key] = safeValue(key, before[key]);
        newValues[key] = safeValue(key, after[key]);
    }

    return { changedFields, oldValues, newValues };
}
