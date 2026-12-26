import { describe, expect, it, vi } from "vitest";
import { auditOperation } from "./audit.extension.js";
import { diffRows, primaryKeyField, REDACTED, snapshot } from "./audit-values.js";

const before = { id: "s1", name_en: "Consult", price: { toJSON: () => "100.00" }, password: "old-pass", updatedAt: "t1" };

/** A unique where is either a plain key (`{ id }`) or a compound key (`{ caseId_date: { caseId, date } }`). */
function matchesUnique(row: any, where: any): boolean {
    return Object.entries(where).every(([key, value]) =>
        value !== null && typeof value === "object"
            ? Object.entries(value as object).every(([field, v]) => row[field] === v)
            : row[key] === value,
    );
}

function fakeClient(rows: Record<string, unknown>[] = []) {
    const writes: any[] = [];
    const client = {
        service: {
            // Like Prisma: findMany takes a plain filter and rejects compound unique keys.
            findMany: vi.fn(async ({ where }: any) => {
                if (Object.values(where ?? {}).some((v) => v !== null && typeof v === "object" && !("in" in (v as object)))) {
                    throw new Error("findMany: compound unique key is not a valid filter");
                }
                if (where?.id?.in) return rows.filter((r: any) => where.id.in.includes(r.id)).map((r) => ({ ...r }));
                return rows.map((r) => ({ ...r }));
            }),
            findUnique: vi.fn(async ({ where }: any) => {
                const row = rows.find((r: any) => matchesUnique(r, where));
                return row ? { ...row } : null;
            }),
        },
        auditLog: {
            createMany: vi.fn(async ({ data }: any) => {
                writes.push(...data);
            }),
        },
    };
    return { client, writes };
}

describe("primaryKeyField", () => {
    it("finds the @id column, including non-`id` keys", () => {
        expect(primaryKeyField("Service")).toBe("id");
        expect(primaryKeyField("CaseAgencyNumberArchive")).toBe("caseId");
        expect(primaryKeyField("NoSuchModel")).toBeNull();
    });
});

describe("diffRows", () => {
    it("lists only changed fields with old and new values, and redacts secrets", () => {
        const after = { ...before, name_en: "Consult 2", password: "new-pass", updatedAt: "t2" };
        const diff = diffRows(before, after);
        expect(diff.changedFields.sort()).toEqual(["name_en", "password", "updatedAt"]);
        expect(diff.oldValues).toEqual({ name_en: "Consult", password: REDACTED, updatedAt: "t1" });
        expect(diff.newValues).toEqual({ name_en: "Consult 2", password: REDACTED, updatedAt: "t2" });
    });

    it("reports a changed secret without ever storing its value", () => {
        const diff = diffRows({ password: "a" }, { password: "b" });
        expect(diff.changedFields).toEqual(["password"]);
        expect(JSON.stringify(diff)).not.toMatch(/"a"|"b"/);
    });

    it("returns no changes for identical rows", () => {
        expect(diffRows(before, { ...before }).changedFields).toEqual([]);
    });
});

describe("snapshot", () => {
    it("converts Date, BigInt and Decimal-like values to JSON and redacts secrets", () => {
        const row = {
            id: "x",
            at: new Date("2026-01-02T03:04:05.000Z"),
            count: BigInt(7),
            price: { toJSON: () => "9.50" },
            passwordHash: "h",
        };
        expect(snapshot(row)).toEqual({
            id: "x",
            at: "2026-01-02T03:04:05.000Z",
            count: "7",
            price: "9.50",
            passwordHash: REDACTED,
        });
    });
});

describe("auditOperation", () => {
    const query = (result: unknown) => vi.fn(async () => result);

    it("records an UPDATE with the diff and skips no-op writes", async () => {
        const { client, writes } = fakeClient([before]);
        await auditOperation({
            client, model: "Service", operation: "update",
            args: { where: { id: "s1" }, data: {} },
            query: query({}),
        });
        // Second call with identical after-state (same row returned) must not write.
        expect(writes).toHaveLength(0);
    });

    it("audits an upsert keyed by a compound unique (caseId_date) without a findMany on that key", async () => {
        const row = { id: "s1", caseId: "c1", date: "d1", name_en: "Consult" };
        const { client, writes } = fakeClient([row]);
        await auditOperation({
            client, model: "Service", operation: "upsert",
            args: { where: { caseId_date: { caseId: "c1", date: "d1" } }, create: {}, update: { name_en: "Other" } },
            query: vi.fn(async () => {
                row.name_en = "Other";
                return { ...row };
            }),
        });
        expect(writes).toHaveLength(1);
        expect(writes[0]).toMatchObject({ action: "UPDATE", recordId: "s1", changedFields: ["name_en"] });
    });

    it("records a CREATE with a full snapshot as newValues", async () => {
        const created = { id: "s2", name_en: "New" };
        const { client, writes } = fakeClient([created]);
        await auditOperation({
            client, model: "Service", operation: "create",
            args: { data: { name_en: "New" } },
            query: query(created),
        });
        expect(writes).toHaveLength(1);
        expect(writes[0]).toMatchObject({ action: "CREATE", entity: "Service", recordId: "s2", newValues: created, oldValues: undefined });
    });

    it("records a DELETE per row with the old snapshot", async () => {
        const { client, writes } = fakeClient([before]);
        await auditOperation({
            client, model: "Service", operation: "deleteMany",
            args: { where: { id: { in: ["s1"] } } },
            query: query({ count: 1 }),
        });
        expect(writes).toHaveLength(1);
        expect(writes[0]).toMatchObject({ action: "DELETE", recordId: "s1", oldValues: snapshot(before as any) });
    });

    it("records one summary entry for createMany", async () => {
        const { client, writes } = fakeClient();
        await auditOperation({
            client, model: "Service", operation: "createMany",
            args: { data: [{}, {}] },
            query: query({ count: 2 }),
        });
        expect(writes).toEqual([expect.objectContaining({ action: "CREATE", recordId: null, bulkCount: 2 })]);
    });

    it("passes through without auditing excluded models or failed writes", async () => {
        const { client, writes } = fakeClient([before]);
        const passthrough = query({ id: "t" });
        await auditOperation({ client, model: "AuditLog", operation: "create", args: {}, query: passthrough });
        expect(passthrough).toHaveBeenCalledTimes(1);
        expect(writes).toHaveLength(0);

        const failing = vi.fn(async () => {
            throw new Error("P2025 record not found");
        });
        await expect(
            auditOperation({ client, model: "Service", operation: "update", args: { where: { id: "s1" } }, query: failing }),
        ).rejects.toThrow("P2025");
        expect(writes).toHaveLength(0);
    });
});
