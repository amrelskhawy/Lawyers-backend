-- CreateEnum
CREATE TYPE "SigningDocumentChannel" AS ENUM ('WHATSAPP', 'EMAIL', 'DOWNLOAD');

-- CreateTable
CREATE TABLE "SigningDocument" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "originalMime" TEXT NOT NULL,
    "originalSize" INTEGER NOT NULL,
    "originalDriveId" TEXT NOT NULL,
    "signedName" TEXT,
    "signedMime" TEXT,
    "signedSize" INTEGER,
    "signedDriveId" TEXT,
    "signedAt" TIMESTAMP(3),
    "sentVia" "SigningDocumentChannel",
    "sentAt" TIMESTAMP(3),
    "sentById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SigningDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SigningDocument_customerId_idx" ON "SigningDocument"("customerId");

-- CreateIndex
CREATE INDEX "SigningDocument_createdAt_idx" ON "SigningDocument"("createdAt");

-- AddForeignKey
ALTER TABLE "SigningDocument" ADD CONSTRAINT "SigningDocument_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SigningDocument" ADD CONSTRAINT "SigningDocument_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
