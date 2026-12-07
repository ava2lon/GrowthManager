-- CreateTable
CREATE TABLE "N8nWorkflow" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "tags" TEXT[] NOT NULL DEFAULT '{}',
    "nodeCount" INTEGER NOT NULL DEFAULT 0,
    "connectionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "syncedById" TEXT,

    CONSTRAINT "N8nWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "N8nWorkflow_workspaceId_integrationId_externalId_key" ON "N8nWorkflow"("workspaceId", "integrationId", "externalId");

-- CreateIndex
CREATE INDEX "N8nWorkflow_workspaceId_integrationId_active_idx" ON "N8nWorkflow"("workspaceId", "integrationId", "active");

-- CreateIndex
CREATE INDEX "N8nWorkflow_workspaceId_lastSyncedAt_idx" ON "N8nWorkflow"("workspaceId", "lastSyncedAt");

-- CreateIndex
CREATE INDEX "N8nWorkflow_integrationId_externalId_idx" ON "N8nWorkflow"("integrationId", "externalId");

-- AddForeignKey
ALTER TABLE "N8nWorkflow" ADD CONSTRAINT "N8nWorkflow_workspaceId_integrationId_fkey" FOREIGN KEY ("workspaceId", "integrationId") REFERENCES "Integration"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "N8nWorkflow" ADD CONSTRAINT "N8nWorkflow_syncedById_fkey" FOREIGN KEY ("syncedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
