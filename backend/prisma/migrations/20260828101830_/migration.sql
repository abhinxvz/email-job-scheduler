-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('QUEUED', 'IN_PROGRESS', 'DELIVERED', 'FAILED', 'DELAYED_LIMIT');

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "profilePicture" TEXT,
    "ssoId" TEXT,
    "slackWebhookUrl" TEXT,
    "slackConnectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutreachTask" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "targetEmail" TEXT NOT NULL,
    "messageSubject" TEXT NOT NULL,
    "messageBody" TEXT NOT NULL,
    "executeAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "status" "TaskStatus" NOT NULL DEFAULT 'QUEUED',
    "failureReason" TEXT,
    "senderIdentity" TEXT NOT NULL,
    "bullmqJobId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutreachTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Account_email_key" ON "Account"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Account_ssoId_key" ON "Account"("ssoId");

-- CreateIndex
CREATE UNIQUE INDEX "OutreachTask_bullmqJobId_key" ON "OutreachTask"("bullmqJobId");

-- CreateIndex
CREATE INDEX "OutreachTask_accountId_idx" ON "OutreachTask"("accountId");

-- CreateIndex
CREATE INDEX "OutreachTask_status_idx" ON "OutreachTask"("status");

-- CreateIndex
CREATE INDEX "OutreachTask_executeAt_idx" ON "OutreachTask"("executeAt");

-- CreateIndex
CREATE INDEX "OutreachTask_bullmqJobId_idx" ON "OutreachTask"("bullmqJobId");

-- AddForeignKey
ALTER TABLE "OutreachTask" ADD CONSTRAINT "OutreachTask_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
