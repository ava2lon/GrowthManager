#!/usr/bin/env bash
set -euo pipefail

: "${RECOVERY_DATABASE_URL:?RECOVERY_DATABASE_URL must point to a disposable PostgreSQL database}"

readonly BASELINE_MIGRATION="20261108113000_social_incident_acknowledgement"
readonly BASELINE_DIR="$(mktemp -d)"
trap 'rm -rf "$BASELINE_DIR"' EXIT

cp prisma/schema.prisma "$BASELINE_DIR/schema.prisma"
cp -R prisma/migrations "$BASELINE_DIR/migrations"

baseline_file="$BASELINE_DIR/migrations/$BASELINE_MIGRATION/migration.sql"
if [[ ! -s "$baseline_file" ]]; then
  echo "Expected production baseline migration is missing: $BASELINE_MIGRATION" >&2
  exit 1
fi

while IFS= read -r migration_dir; do
  migration_name="$(basename "$migration_dir")"
  if [[ "$migration_name" > "$BASELINE_MIGRATION" ]]; then
    rm -rf "$migration_dir"
  fi
done < <(find "$BASELINE_DIR/migrations" -mindepth 1 -maxdepth 1 -type d -print | sort)

export DATABASE_URL="$RECOVERY_DATABASE_URL"
export DIRECT_URL="$RECOVERY_DATABASE_URL"

echo "Applying only the production baseline: $BASELINE_MIGRATION"
npx prisma migrate deploy --schema "$BASELINE_DIR/schema.prisma"

echo "Seeding pre-upgrade records before any post-baseline migration runs."
psql "$RECOVERY_DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO "User" ("id", "email", "passwordHash", "createdAt", "updatedAt")
VALUES ('migration-upgrade-user', 'migration-upgrade@example.invalid', 'ci-only-hash', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "Workspace" ("id", "name", "slug", "createdAt", "updatedAt")
VALUES ('migration-upgrade-workspace', 'Migration Upgrade Fixture', 'migration-upgrade-fixture', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "Brand" ("id", "workspaceId", "name", "status", "createdAt", "updatedAt")
VALUES ('migration-upgrade-brand', 'migration-upgrade-workspace', 'Upgrade Fixture Brand', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "Campaign" ("id", "workspaceId", "brandId", "name", "status", "createdAt", "updatedAt")
VALUES ('migration-upgrade-campaign', 'migration-upgrade-workspace', 'migration-upgrade-brand', 'Upgrade Fixture Campaign', 'PLANNING', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "ContentPost" ("id", "workspaceId", "brandId", "body", "status", "createdAt", "updatedAt")
VALUES ('migration-upgrade-content', 'migration-upgrade-workspace', 'migration-upgrade-brand', 'Pre-upgrade preservation fixture', 'DRAFT', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "Integration" ("id", "workspaceId", "provider", "name", "status", "createdAt", "updatedAt")
VALUES ('migration-upgrade-integration', 'migration-upgrade-workspace', 'MIGRATION_UPGRADE_TEST', 'Upgrade Fixture Integration', 'DISCONNECTED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
SQL

echo "Applying every pending migration, including the schema recovery migration."
npx prisma migrate deploy --schema prisma/schema.prisma

echo "Verifying pre-upgrade records and newly introduced schema objects."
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
  IF (SELECT COUNT(*) FROM "Brand" WHERE "id" = 'migration-upgrade-brand') <> 1 THEN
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

  FOREACH expected_table IN ARRAY ARRAY[
    'Contact',
    'EmailCampaign',
    'BillingPlan',
    'SEOProject',
    'AIAgent',
    'SocialInboxItem',
    'WebhookSubscription',
    'WebhookDelivery',
    'WorkspaceApiKey',
    'ApiIdempotencyRecord'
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

echo "Populated baseline-to-current migration upgrade passed."
