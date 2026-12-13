import asyncHandler from 'express-async-handler';
import type { AuthRequest } from '../../core/middlewares/authMiddleware.js';
import prisma from '../../core/db/prisma.js';
import { AppResponse } from '../../core/utils/AppResponse.js';
import { CasesService } from './cases.service.js';
import { z } from 'zod';

function assertUuid(identifier: string) {
    if (!z.uuid().safeParse(identifier).success) throw new AppResponse(false, 'INVALID_ID', null, 400);
}

async function reportCaseId(kind: 'session' | 'visit', reportId: string, requestedCaseId?: string) {
    assertUuid(reportId);
    const reportQuery = { where: { id: reportId }, select: { caseId: true, isDeleted: true } };
    const report = kind === 'session'
        ? await prisma.sessionReport.findUnique(reportQuery)
        : await prisma.fieldVisitReport.findUnique(reportQuery);
    if (!report || report.isDeleted) throw new AppResponse(false, 'CASE_NOT_FOUND', null, 404);
    if (requestedCaseId && requestedCaseId !== report.caseId) throw new AppResponse(false, 'FORBIDDEN', null, 403);
    return report.caseId;
}

/** Reports inherit the same assignment scope as the case they belong to. */
export function caseReportAccess(kind: 'session' | 'visit') {
    return asyncHandler(async (req: AuthRequest, _res, next) => {
        if (req.user.role === 'ADMIN' || req.user.role === 'MODERATOR') { next(); return; }
        const requestedCaseId = (req.params.caseId ?? req.body?.caseId) as string | undefined;
        const caseId = typeof req.params.id === 'string'
            ? await reportCaseId(kind, req.params.id, requestedCaseId)
            : requestedCaseId;
        if (!caseId) throw new AppResponse(false, 'CASE_NOT_FOUND', null, 404);
        assertUuid(caseId);
        await new CasesService().getById(caseId, req.user);
        next();
    });
}
