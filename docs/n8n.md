# n8n integration (Phase 6)

GrowthManager includes workspace-scoped n8n workflow management: connections, workflow discovery/sync, execution monitoring, and webhook event integration.

## API endpoints (versioned, `/api/v1/n8n`)

All endpoints require authentication (session or API key with `n8n:read`/`n8n:write` scope), enforce workspace isolation, paginate list responses, and never return stored credentials.

- `GET /api/v1/n8n/connections` — list n8n connections (credentials redacted)
- `POST /api/v1/n8n/connections` — create/validate a connection (encrypts credentials, verifies against n8n API)
- `GET /api/v1/n8n/connections/[integrationId]` — get a single connection
- `PATCH /api/v1/n8n/connections/[integrationId]` — update/validate connection credentials
- `DELETE /api/v1/n8n/connections/[integrationId]` — revoke/disconnect (clears credentials)
- `GET /api/v1/n8n/workflows` — list synced workflows
- `POST /api/v1/n8n/workflows` — sync workflows from connected n8n instance
- `GET /api/v1/n8n/workflows/[workflowId]` — workflow detail
- `POST /api/v1/n8n/workflows/[workflowId]/activate` — activate/deactivate a workflow
- `GET /api/v1/n8n/executions` — list execution snapshots
- `GET /api/v1/n8n/executions/[executionId]` — execution detail
- `POST /api/v1/n8n/executions/[executionId]/retry` — retry a failed execution
- `GET /api/v1/n8n/settings` — workspace n8n settings
- `PATCH /api/v1/n8n/settings` — update workspace n8n settings

## Dashboard pages

- `/dashboard/integrations/n8n` — overview
- `/dashboard/integrations/n8n/connections` — connection management
- `/dashboard/integrations/n8n/workflows` — workflow list
- `/dashboard/integrations/n8n/executions` — execution history
- `/dashboard/integrations/n8n/settings` — workspace settings

## Credential and network security

- Require HTTPS; reject redirects, URL credentials, query strings, and fragments.
- Enforce strict hostname validation to mitigate SSRF: only `*.app.n8n.cloud` or hosts in `N8N_ALLOWED_HOSTS` are allowed; private, loopback, link-local, and metadata-service targets are blocked.
- Apply bounded timeouts (10s) and response-size limits on n8n requests.
- Encrypt n8n API credentials at rest (AES-256-GCM) with workspace-scoped additional data.
- Never return `credentialsEncrypted` in API responses, logs, or UI.
- Restrict connection management to workspace owners/admins; reads require member role.
- Idempotency keys required for API-key mutations; bounded retries with exponential backoff + jitter for webhook delivery.
- Reuse the existing outbound webhook delivery infrastructure; no second delivery engine.

## Webhook events

GrowthManager emits n8n events through the existing outbound webhook delivery worker:
`n8n.contact.created`, `n8n.contact.updated`, `n8n.lead.created`, `n8n.lead.updated`, `n8n.lead.assigned`, `n8n.lead.converted`, `n8n.deal.created`, `n8n.deal.updated`, `n8n.deal.won`, `n8n.deal.lost`, `n8n.task.created`, `n8n.task.completed`, `n8n.form.submitted`.

## Environment variables

- `INTEGRATION_ENCRYPTION_KEY` — canonical base64-encoded 32-byte AES-256 key (required for credential encryption)
- `INTEGRATION_ENCRYPTION_KEY_ID` — key identifier (1–32 chars `[A-Za-z0-9_-]`)
- `INTEGRATION_ENCRYPTION_KEY_PREVIOUS` / `..._ID` — previous key for rotation/decryption
- `N8N_ALLOWED_HOSTS` — comma-separated self-hosted hostnames explicitly approved (default: none; only n8n Cloud allowed)
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` — rate limiting and webhook delivery

## Migrations

- `20261107160000_add_n8n_workflow_model` — `N8nWorkflow`, `N8nExecutionSnapshot` models, `Integration.n8nWorkflows`/`n8nExecutionSnapshots` relations
- `20261107170000_add_n8n_settings_fields` — `Integration.syncEnabled`, `syncIntervalMinutes`, `retentionDays`

Additive migrations only; never `db push` or destructive changes.

## Supported n8n versions

Validated against n8n `api/v1` (workflows, executions, activate/deactivate, retry). Operations degrade gracefully when an endpoint is unavailable or returns an unconfirmed state; unsupported capabilities are surfaced as errors rather than faked.
