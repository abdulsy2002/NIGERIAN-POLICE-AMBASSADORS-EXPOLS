CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "referenceNumber" TEXT NOT NULL,
    "verificationCode" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "recipient" TEXT,
    "fromName" TEXT NOT NULL,
    "fromDesignation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "chapterCode" TEXT NOT NULL DEFAULT 'KNC',
    "issuedAt" TIMESTAMP(3),
    "issuingOfficeId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DocumentSequence" (
    "officeCode" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DocumentSequence_pkey" PRIMARY KEY ("officeCode","year")
);

CREATE UNIQUE INDEX "Document_referenceNumber_key" ON "Document"("referenceNumber");
CREATE UNIQUE INDEX "Document_verificationCode_key" ON "Document"("verificationCode");
CREATE INDEX "Document_issuingOfficeId_status_idx" ON "Document"("issuingOfficeId", "status");
CREATE INDEX "Document_createdById_idx" ON "Document"("createdById");

ALTER TABLE "Document"
ADD CONSTRAINT "Document_issuingOfficeId_fkey"
FOREIGN KEY ("issuingOfficeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Document"
ADD CONSTRAINT "Document_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Document"
ADD CONSTRAINT "Document_approvedById_fkey"
FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
