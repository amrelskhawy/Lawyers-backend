import type { Role } from "@prisma/client";
import prisma from "../../core/db/prisma.js";
import { CasesService } from "../cases/cases.service.js";
import { buildTaskScopeWhere, canChangeTaskStatus } from "../tasks/tasks.service.js";
import { round2 } from "../../core/utils/money.js";
import { contractBalances, riyadhPeriodStart } from "./dashboard-summary.js";

type DashboardActor = { id: string; role: Role };

async function financialOverview(months: number, now: Date) {
    const since = riyadhPeriodStart(now, months);
    const [contracts, payments, consulting] = await Promise.all([
        prisma.lawyerFeesContract.findMany({ where: { isDeleted: false, OR: [{ currency: "SAR" }, { currency: null }] }, select: {
            totalFees: true, payments: { where: { isDeleted: false }, select: { amount: true } },
        } }),
        prisma.contractPayment.aggregate({ where: { isDeleted: false, paidAt: { gte: since, lte: now }, contract: { isDeleted: false, OR: [{ currency: "SAR" }, { currency: null }] } }, _sum: { amount: true } }),
        prisma.consultingRecord.aggregate({ where: { isDeleted: false, date: { gte: since, lte: now } }, _sum: { value: true } }),
    ]);
    const feesRevenue = Number(payments._sum.amount ?? 0);
    const consultingRevenue = Number(consulting._sum.value ?? 0);
    return { ...contractBalances(contracts), feesRevenue, consultingRevenue,
        revenue: round2(feesRevenue + consultingRevenue) };
}

export async function dashboardOverview(actor: DashboardActor, months: number) {
    const manager = actor.role === "ADMIN" || actor.role === "MODERATOR";
    const frontDesk = manager || actor.role === "RECEPTIONIST";
    const now = new Date();
    const monthStart = riyadhPeriodStart(now, 1);
    const prevMonthStart = riyadhPeriodStart(now, 2);
    const todayStart = new Date(now.toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }) + 'T00:00:00+03:00');
    const tomorrowStart = new Date(todayStart.getTime() + 86400000);
    const weekEnd = new Date(todayStart.getTime() + 7 * 86400000);
    const taskScope = buildTaskScopeWhere(actor, {});
    const [caseSummary, tasks, taskGroups, customers, prevCustomers, bookings, activity, finance] = await Promise.all([
        new CasesService().overview(actor, todayStart, tomorrowStart, weekEnd),
        prisma.task.findMany({ where: taskScope, take: 4,
            orderBy: [{ status: 'asc' }, { dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
            select: { id: true, title: true, status: true, dueDate: true, createdById: true,
                assignees: { select: { userId: true } } } }),
        prisma.task.groupBy({ by: ['status'], where: taskScope, _count: { _all: true } }),
        frontDesk ? prisma.customer.count({ where: { isDeleted: false, createdAt: { gte: monthStart } } }) : Promise.resolve(null),
        frontDesk ? prisma.customer.count({ where: { isDeleted: false, createdAt: { gte: prevMonthStart, lt: monthStart } } }) : Promise.resolve(null),
        frontDesk ? prisma.booking.findMany({ where: { date: { gte: todayStart }, status: { in: ["PENDING", "CONFIRMED"] } },
            include: { customer: { select: { fullName: true } }, service: { select: { name_ar: true, name_en: true } } }, orderBy: { date: "asc" }, take: 3 }) : Promise.resolve([]),
        actor.role === "ADMIN" ? prisma.activityLog.findMany({ include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 4 }) : Promise.resolve([]),
        actor.role === "ADMIN" ? financialOverview(months, now) : Promise.resolve(null),
    ]);
    const taskSummary = { total: 0, pending: 0, completed: 0 };
    for (const group of taskGroups) {
        taskSummary.total += group._count._all;
        if (group.status === 'DONE') taskSummary.completed += group._count._all;
        else taskSummary.pending += group._count._all;
    }
    return {
        counts: { tasks: taskSummary.pending, newCustomers: customers, prevNewCustomers: prevCustomers,
            todaySessions: caseSummary.todaySessions, activeCases: caseSummary.activeCases,
            weekSessions: caseSummary.weekSessions },
        taskSummary,
        sessions: caseSummary.sessions,
        tasks: tasks.map(t => ({ id: t.id, title: t.title, status: t.status, dueDate: t.dueDate,
            canChangeStatus: canChangeTaskStatus(t, actor.id) })),
        prospects: caseSummary.prospects, bookings, activity, finance,
    };
}
