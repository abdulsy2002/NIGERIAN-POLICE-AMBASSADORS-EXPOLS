CREATE TYPE "MemberStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

ALTER TABLE "User"
ADD COLUMN "memberStatus" "MemberStatus" NOT NULL DEFAULT 'ACTIVE';

CREATE INDEX "User_role_memberStatus_createdAt_idx"
ON "User"("role", "memberStatus", "createdAt");

CREATE INDEX "User_role_stateBaseCode_memberStatus_createdAt_idx"
ON "User"("role", "stateBaseCode", "memberStatus", "createdAt");
