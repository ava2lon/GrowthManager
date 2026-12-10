## Summary

This PR implements the AI Agents Platform for GrowthManager Phase 12, enabling workspaces to create, configure, operate, monitor and manage AI agents capable of executing authorized growth, marketing, CRM, analytics and business automation tasks.

## Changes

### Database Models (from previous commit)
- 14 new Prisma models: AIAgent, AIAgentVersion, AIAgentExecution, AIAgentExecutionStep, AIAgentTool, AIAgentToolExecution, AIAgentApproval, AIAgentKnowledgeSource, AIAgentKnowledgeDocument, AIAgentKnowledgeChunk, AIAgentMemory, AIAgentSchedule, AIAgentTrigger, AIAgentUsage, AIAgentBudget, AIAgentDelegation
- 11 new enums for agent status, purpose, execution status, step types, tool categories, approval status, knowledge types, trigger types, memory types, delegation status, model providers

### API Routes (v1)
- GET/POST /api/v1/agents - List and create agents
- GET/PATCH/DELETE /api/v1/agents/[id] - Get, update, delete agent
- POST /api/v1/agents/[id]/execute - Execute agent with input
- GET /api/v1/agents/[id]/executions - List agent executions
- GET /api/v1/agents/approvals - List approval requests
- POST /api/v1/agents/approvals/[id]/decide - Approve/reject approval
- GET/POST /api/v1/agents/tools - List available tools
- GET/POST /api/v1/agents/knowledge - List and create knowledge sources
- GET/POST /api/v1/agents/schedules - List and create schedules
- GET/POST /api/v1/agents/triggers - List and create triggers
- GET /api/v1/agents/usage - Get usage and cost analytics

### Dashboard Routes
- /dashboard/agents - Agents overview with metrics
- /dashboard/agents/new - Create new agent (multi-step wizard)
- /dashboard/agents/[id] - Agent detail with tabs (overview, executions, tools, knowledge, memory)
- /dashboard/agents/[id]/edit - Edit agent configuration
- /dashboard/agents/[id]/executions - Execution history
- /dashboard/agents/approvals - Approval inbox with decision actions
- /dashboard/agents/tools - Tool registry browser
- /dashboard/agents/knowledge - Knowledge source management
- /dashboard/agents/usage - Usage and cost analytics
- /dashboard/agents/settings - Platform settings

### Core Implementation
- Model Provider Abstraction: OpenAI, Anthropic, Groq, OpenRouter, Custom providers with streaming support
- Tool Registry: 30+ tools across CRM, Email, Social, Analytics, SEO, n8n, Billing, Knowledge, Memory, Web categories
- Execution Engine: Multi-step agent execution with tool calling, token/cost tracking, timeouts, limits
- Approval System: Payload-bound approvals with expiration, role-based assignment
- Budget Enforcement: Pre-execution budget checks, usage aggregation, alerting at 80% threshold
- Security: Workspace isolation, SSRF protection, idempotency, audit logging

## Testing
- Prisma schema validated and client generated
- All API routes follow existing conventions with auth, rate limiting, idempotency, validation
- Dashboard components use existing UI patterns

## Breaking Changes
None - this is additive functionality.

## Deployment Notes
- Requires DATABASE_URL migration for new models
- Requires API keys: OPENAI_API_KEY, ANTHROPIC_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY
- Run npx prisma migrate deploy after deployment
