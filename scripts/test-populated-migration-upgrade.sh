#!/usr/bin/env bash
set -euo pipefail

: "${RECOVERY_DATABASE_URL:?RECOVERY_DATABASE_URL must point to a disposable PostgreSQL database}"

readonly BASELINE_DIR="$(mktemp -d)"
trap 'rm -rf "$BASELINE_DIR"' EXIT

# Exact Prisma migration ledger observed in the GrowthManager production database.
# Two repository migrations before the last recorded migration are intentionally
# absent here; this test verifies Prisma's behavior when they are still pending.
readonly -a APPLIED_MIGRATIONS=(
  20261106153000_init_growthmanager
  20261106170000_workspace_invitations
  20261106180000_enforce_workspace_brand_integrity
  20261106190000_encrypt_integration_credentials
  20261106200000_integration_health_metadata
  20261106210000_automation_alerts
  20261106213000_automation_alert_integration_fk
  20261106220000_automation_alert_email_outbox
  20261106223000_resend_webhook_tracking
  20261106230000_automation_alert_delivery_attempts
  20261107090000_secure_social_account_credentials
  20261107100000_social_publishing_pipeline
  20261107110000_media_assets
  20261107120000_content_post_media
  20261107130000_content_approval_revisions
  20261107140000_instagram_reels_processing
  20261107143000_content_review_assignments
  20261107150000_content_review_email_outbox
  20261107180000_workspace_notification_preferences
  20261107180000_youtube_resumable_upload
  20261107190000_notification_quiet_hours
  20261107200000_notification_digests
  20261107200000_pinterest_analytics_snapshots
  20261107210000_automation_alert_resolution
  20261107210000_pinterest_pin_analytics
  20261107230000_meta_analytics_snapshots
  20261107233000_linkedin_analytics_snapshots
  20261107234000_n8n_execution_snapshots
  20261108001000_n8n_execution_sync_rotation
  20261108010000_tiktok_analytics_snapshots
  20261108020000_youtube_analytics_snapshots
  20261108030000_x_analytics
  20261108090000_social_incident_monitoring
  20261108110000_social_incident_email_and_preferences
  20261108113000_social_incident_acknowledgement
)

cp prisma/schema.prisma "$BASELINE_DIR/schema.prisma"
cp -R prisma/migrations "$BASELINE_DIR/migrations"

declare -A applied_migrations=()
for migration in "${APPLIED_MIGRATIONS[@]}"; do
  applied_migrations["$migration"]=1
done

while IFS= read -r migration_dir; do
  migration_name="$(basename "$migration_dir")"
  if [[ -z "${applied_migrations[$migration_name]+present}" ]]; then
    rm -rf "$migration_dir"
  fi
done < <(find "$BASELINE_DIR/migrations" -mindepth 1 -maxdepth 1 -type d -print | sort)

for migration in "${APPLIED_MIGRATIONS[@]}"; do
  if [[ ! -s "$BASELINE_DIR/migrations/$migration/migration.sql" ]]; then
    echo "Production-applied migration is missing from the repository: $migration" >&2
    exit 1
  fi
done

export DATABASE_URL="$RECOVERY_DATABASE_URL"
export DIRECT_URL="$RECOVERY_DATABASE_URL"

echo "Recreating the exact 35-entry production Prisma migration ledger."
npx prisma migrate deploy --schema "$BASELINE_DIR/schema.prisma"

echo "Reproducing the independently applied Supabase schema alignment."
psql "$RECOVERY_DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
ALTER TABLE "Brand" ADD COLUMN IF NOT EXISTS "industry" TEXT;
ALTER TABLE "Brand" ADD COLUMN IF NOT EXISTS "targetAudience" TEXT;
ALTER TABLE "AutomationAlertPolicy" ADD COLUMN IF NOT EXISTS "lastEvaluatedAt" TIMESTAMP(3);
ALTER TABLE "AutomationAlertPolicy" ADD COLUMN IF NOT EXISTS "lastEscalationAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "AutomationAlertPolicy_enabled_lastEvaluatedAt_idx"
  ON "AutomationAlertPolicy"("enabled", "lastEvaluatedAt");
CREATE INDEX IF NOT EXISTS "automation_alert_policy_escalation_idx"
  ON "AutomationAlertPolicy"("enabled", "lastEscalationAt", "createdAt");
SQL

echo "Seeding representative records before the missing migrations run."
psql "$RECOVERY_DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO "User" ("id", "email", "passwordHash", "createdAt", "updatedAt")
VALUES ('migration-upgrade-user', 'migration-upgrade@example.invalid', 'ci-only-hash', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "Workspace" ("id", "name", "slug", "createdAt", "updatedAt")
VALUES ('migration-upgrade-workspace', 'Migration Upgrade Fixture', 'migration-upgrade-fixture', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "Brand" ("id", "workspaceId", "name", "status", "createdAt", "updatedAt", "industry", "targetAudience")
VALUES ('migration-upgrade-brand', 'migration-upgrade-workspace', 'Upgrade Fixture Brand', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Software', 'Business operators');

INSERT INTO "Campaign" ("id", "workspaceId", "brandId", "name", "status", "createdAt", "updatedAt")
VALUES ('migration-upgrade-campaign', 'migration-upgrade-workspace', 'migration-upgrade-brand', 'Upgrade Fixture Campaign', 'PLANNING', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "ContentPost" ("id", "workspaceId", "brandId", "body", "status", "createdAt", "updatedAt")
VALUES ('migration-upgrade-content', 'migration-upgrade-workspace', 'migration-upgrade-brand', 'Pre-upgrade preservation fixture', 'DRAFT', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "Integration" ("id", "workspaceId", "provider", "name", "status", "createdAt", "updatedAt")
VALUES ('migration-upgrade-integration', 'migration-upgrade-workspace', 'MIGRATION_UPGRADE_TEST', 'Upgrade Fixture Integration', 'DISCONNECTED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
SQL

echo "Applying all pending repository migrations from the production ledger state."
npx prisma migrate deploy --schema prisma/schema.prisma

echo "Verifying preserved records and recovered schema objects."
psql "$RECOVERY_DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DO $upgrade$
DECLARE
  expected_table text;
BEGIN
  IF (SELECT COUNT(*) FROM "User" WHERE "id" = 'migration-upgrade-user') <> 1 THEN
    RAISE EXCEPTION 'User data was not preserved across the upgrade';
  END IF;
  IF (SELECT COUNT(*) FROM "Workspace" WHERE "id" = 'migration-upgrade-workspace') <> 1 THEN
    RAISE EXCEPTION 'Workspace data was not preserved across the upgrade';
  END IF;
  IF (SELECT COUNT(*) FROM "Brand" WHERE "id" = 'migration-upgrade-brand' AND "industry" = 'Software' AND "targetAudience" = 'Business operators') <> 1 THEN
    RAISE EXCEPTION 'Brand data or externally aligned columns were not preserved';
  END IF;
  IF (SELECT COUNT(*) FROM "Campaign" WHERE "id" = 'migration-upgrade-campaign') <> 1 THEN
    RAISE EXCEPTION 'Campaign data was not preserved across the upgrade';
  END IF;
  IF (SELECT COUNT(*) FROM "ContentPost" WHERE "id" = 'migration-upgrade-content') <> 1 THEN
    RAISE EXCEPTION 'ContentPost data was not preserved across the upgrade';
  END IF;
  IF (SELECT COUNT(*) FROM "Integration" WHERE "id" = 'migration-upgrade-integration') <> 1 THEN
    RAISE EXCEPTION 'Integration data was not preserved across the upgrade';
  END IF;

  FOREACH expected_table IN ARRAY ARRAY[
    'N8nWorkflow',
    'SocialAnalyticsRetry',
    'SocialIncidentSyncState',
    'MediaFolder',
    'CampaignSocialAccount',
    'WorkspaceAISettings',
    'WorkspaceAIUsage',
    'AIGeneration',
    'Website',
    'WebsiteVisitor',
    'WebsiteSession',
    'WebsiteEvent',
    'WebsiteIdentity',
    'WebhookSubscription',
    'WebhookDelivery',
    'WorkspaceApiKey',
    'ApiIdempotencyRecord',
    'Contact',
    'EmailCampaign',
    'BillingPlan',
    'SEOProject',
    'AIAgent',
    'SocialInboxItem'
  ]
  LOOP
    IF to_regclass(format('public.%I', expected_table)) IS NULL THEN
      RAISE EXCEPTION 'Expected recovered table is missing: %', expected_table;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE migration_name = '20261212080000_reconcile_prisma_schema'
      AND finished_at IS NOT NULL
      AND rolled_back_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Prisma schema recovery migration was not recorded as successfully applied';
  END IF;
END
$upgrade$;
SQL

echo "Production-ledger migration upgrade and populated-data preservation checks passed."
