# Production database schema status and migration recovery

**Project:** GrowthManager Supabase, `gniwqrdapyeshgcjfzie`  
**Region:** `eu-west-2`  
**Database:** PostgreSQL 17.11  
**Latest inspection:** 2026-12-31  
**Inspection mode:** Read-only. No Prisma migration or application schema DDL was run during this audit.

## Current verified production state

The December 12, 2026 schema-recovery migration is already applied in production:

- Migration: `20261212080000_reconcile_prisma_schema`
- `finished_at`: 2026-12-12
- `rolled_back_at`: NULL
- All 50 successfully applied repository Prisma migration files were independently SHA-256 checked against their production `public._prisma_migrations.checksum` values; all 50 match.

Production has **50 successfully applied Prisma migrations**. The repository branch contains 51 Prisma migrations. Exactly one repository migration is still pending:

`20261107170000_add_n8n_settings_fields`

The pending migration adds three columns to `public.Integration`:

| Column | Type | Default | Live state |
|---|---|---|---|
| `syncEnabled` | BOOLEAN NOT NULL | `false` | Missing |
| `syncIntervalMinutes` | INTEGER NOT NULL | `60` | Missing |
| `retentionDays` | INTEGER NOT NULL | `30` | Missing |

Read-only inspection confirms the three columns are absent and `Integration.lastExecutionSyncCursor` is present. The pending migration is additive and preserves existing rows; PostgreSQL applies the defaults to existing records.

## Schema recovery status

The December 12 recovery migration created the schema objects that were missing during the November 11 inspection. The following previously missing objects/fields were rechecked and are now present:

- `Integration.lastExecutionSyncCursor`
- `AutomationAlertEvent.escalationRecipientCursor` and `escalatedAt`
- `WorkspaceIncident.escalationRecipientCursor`
- `SocialAnalyticsRetry`
- Phase 3 content, campaign, media-folder, and campaign-social-account objects
- `Brand.industry` and `Brand.targetAudience`
- Phase 4 AI settings, usage, and generation tables
- Website tracking enum and tables
- The other selected schema objects checked in the audit (17/17 present).

The earlier November 11 report below is historical. Its eight-migration recovery sequence must not be replayed or treated as the current production state. The current production state is 50 successful Prisma migrations, including the verified December 12 reconciliation migration, with only the n8n settings migration pending.

## Production migration safety gate

Do not run the pending migration until an authorized owner confirms a fresh Supabase managed backup/PITR restore point and the GitHub production environment approval is available.

Before applying:

1. Confirm the target remains project `gniwqrdapyeshgcjfzie`.
2. Verify a fresh backup/PITR restore point, completion time, and restore availability. Record the backup reference in the change record.
3. Confirm no other migration process is running.
4. Verify the GitHub `production-migrations` environment approval and `PRODUCTION_DIRECT_URL` secret are configured. Never print or expose the secret.
5. Review the pending migration SQL and confirm it only adds the three Integration columns listed above.
6. Dispatch `.github/workflows/production-migrations.yml` with the explicit backup attestation only after the owner confirms the backup.
7. After deployment, rerun `prisma migrate status`, verify the migration ledger, inspect all three column definitions/defaults, and smoke-test the n8n settings page.

## Data preservation and failure handling

- The pending migration uses additive `ALTER TABLE ... ADD COLUMN ... NOT NULL DEFAULT ...` statements. It does not drop tables/columns, truncate data, or replace tables.
- Do not manually insert, update, or delete rows in `public._prisma_migrations`.
- Do not use `prisma migrate resolve --applied` to bypass the migration. The columns are confirmed absent, so the migration must actually run.
- If migration execution fails, preserve the logs, inspect the exact failing statement, and stop. Do not continue with later migrations or manually mark the migration applied.
- Prefer a reviewed forward corrective migration after backup verification. Do not automatically roll back by dropping columns or tables.
- A database restore is an explicit operator action using the verified Supabase backup/PITR procedure; it is not automated here.
- Application rollback does not reverse database migrations.

## CI migration coverage

The audit remediation branch updates `scripts/test-populated-migration-upgrade.sh` to reconstruct the current 50-entry production ledger, verify the three Integration columns are absent, seed representative existing records, apply the single pending n8n settings migration, and assert the records remain and defaults are applied.

That updated test is pending CI verification. It is not a substitute for production backup, approval, or post-deploy checks.

## Historical November 11 inspection (superseded)

The November 11 inspection found multiple Phase 3/4 and website objects missing, and documented the need to avoid duplicate-object hazards for columns that were already present. The December 12 recovery migration has since been applied and checksum-verified. Retain this history for audit context only; do not use its old eight-migration sequence as the current production migration plan.
