#!/usr/bin/env bash
set -euo pipefail

: "${RECOVERY_DATABASE_URL:?RECOVERY_DATABASE_URL must point to a disposable PostgreSQL database}"

readonly BASELINE_DIR="$(mktemp -d)"
trap 'rm -rf "$BASELINE_DIR"' EXIT

# Exact successfully applied Prisma migration ledger inspected in the GrowthManager
# production database on 2026-12-31. The sole repository migration still pending
# in production is 20261107170000_add_n8n_settings_fields.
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
  20261107160000_add_n8n_workflow_model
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
  20261108120000_n8n_execution_sync_cursor
  20261108123000_automation_alert_fair_scheduler
  20261108230000_social_analytics_retry_ledger
  20261111130000_bounded_automation_alert_escalations
  20261111150000_bounded_social_incident_escalations
  20261111170000_phase3_content_campaign_management
  20261111170000_resumable_social_incident_sync
  20261111180000_phase4_ai_content_growth_assistant
  20261111190000_website_tracking
  20261118150000_workspace_webhook_outbound_events
  20261118153000_webhook_delivery_retry_rounds
  20261118160000_workspace_api_keys_idempotency
  20261118161000_idempotency_lease_fencing
  20261212080000_reconcile_prisma_schema
)

if [[ "${#APPLIED_MIGRATIONS[@]}" -ne 50 ]]; then
  echo "Expected exactly 50 production-applied migrations; found ${#APPLIED_MIGRATIONS[@]}." >&2
  exit 1
fi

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

if [[ -s "$BASELINE_DIR/migrations/20261107170000_add_n8n_settings_fields/migration.sql" ]]; then
  echo "The pending n8n settings migration must not be included in the production baseline." >&2
  exit 1
fi

export DATABASE_URL="$RECOVERY_DATABASE_URL"
export DIRECT_URL="$RECOVERY_DATABASE_URL"

echo "Recreating the current production Prisma migration ledger (50 applied, one pending)."
npx prisma migrate deploy --schema "$BASELINE_DIR/schema.prisma"

echo "Verifying the n8n settings migration is genuinely pending in the baseline."
psql "$RECOVERY_DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DO $baseline$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'Integration'
      AND column_name IN ('syncEnabled', 'syncIntervalMinutes', 'retentionDays')
  ) THEN
    RAISE EXCEPTION 'n8n settings columns unexpectedly exist before the pending migration';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM "_prisma_migrations"
    WHERE migration_name = '20261212080000_reconcile_prisma_schema'
      AND finished_at IS NOT NULL
      AND rolled_back_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Production schema recovery migration is absent from the baseline';
  END IF;
END
$baseline$;
SQL

echo "Seeding representative records before the pending migration runs."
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

echo "Applying the pending repository migration from the current production ledger state."
npx prisma migrate deploy --schema prisma/schema.prisma

echo "Verifying preserved records, newly added defaults, and the complete migration ledger."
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
    RAISE EXCEPTION 'Brand data was not preserved across the upgrade';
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
  IF (SELECT COUNT(*) FROM "Integration" WHERE "id" = 'migration-upgrade-integration' AND "syncEnabled" = false AND "syncIntervalMinutes" = 60 AND "retentionDays" = 30) <> 1 THEN
    RAISE EXCEPTION 'n8n settings defaults were not applied to the existing Integration row';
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
      RAISE EXCEPTION 'Expected production schema object is missing: %', expected_table;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE migration_name = '20261107170000_add_n8n_settings_fields'
      AND finished_at IS NOT NULL
      AND rolled_back_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Pending n8n settings migration was not recorded as successfully applied';
  END IF;

  IF (SELECT COUNT(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) <> 51 THEN
    RAISE EXCEPTION 'Expected 51 successfully applied migrations after upgrade';
  END IF;
END
$upgrade$;
SQL

echo "Current-production-ledger migration upgrade and populated-data preservation checks passed."
