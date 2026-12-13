CREATE TABLE "CaseFollowUp" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "attachmentId" TEXT,
    "createdById" TEXT NOT NULL,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CaseFollowUp_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CaseFollowUp_caseId_createdAt_idx" ON "CaseFollowUp"("caseId", "createdAt");
CREATE INDEX "CaseFollowUp_createdById_idx" ON "CaseFollowUp"("createdById");
ALTER TABLE "CaseFollowUp" ADD CONSTRAINT "CaseFollowUp_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CaseFollowUp" ADD CONSTRAINT "CaseFollowUp_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CaseFollowUp" ADD CONSTRAINT "CaseFollowUp_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "CaseAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
