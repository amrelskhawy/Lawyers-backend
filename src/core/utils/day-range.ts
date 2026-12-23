const DAY_MS = 86_400_000;

/** Midnight of a `YYYY-MM-DD` query value in the given offset, or undefined when it is not one. */
function dayStart(value: unknown, offset: string): Date | undefined {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const date = new Date(`${value}T00:00:00${offset}`);
    return isNaN(date.getTime()) ? undefined : date;
}

/** Date filter covering both named days in full; undefined when neither bound is usable. */
export function dayRange(from: unknown, to: unknown, offset: "Z" | "+03:00"): { gte?: Date; lt?: Date } | undefined {
    const gte = dayStart(from, offset);
    const last = dayStart(to, offset);
    if (!gte && !last) return undefined;
    return { ...(gte && { gte }), ...(last && { lt: new Date(last.getTime() + DAY_MS) }) };
}
