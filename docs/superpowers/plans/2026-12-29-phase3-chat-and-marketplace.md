# Phase 3: Claude-style Chat and One-click Model Install

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, as chosen by the owner).

**Goal:** Model badges that say honestly whether a model is chat-only or agent-capable; one-click install with real progress and cancel; and multiple persisted conversations in the assistant, like Claude desktop.

**Spec:** `docs/superpowers/specs/2026-12-29-ai-code-editor-design.md` (Phase 3).

## Findings
- Model pulls are non-streaming (`stream:false`), so the Downloads tab can never show progress; a 5 GB pull is one silent request.
- Chat history is one flat list capped at 200 messages in `store.json`; there is no notion of conversations.
- Agent mode parses file-edit blocks from text; "agent-capable" is therefore a heuristic about instruction/tool-following, shown as a tag and a warning, never a hard block.

## Global Constraints
- Downloads still require explicit user confirmation (`confirmed: true`); no automatic downloads.
- Existing chat history must survive: migrated into one conversation, never silently dropped.
- Works offline / with no runtime; no new external network hosts (only the user's local runtime endpoint).
- Capability tags are a heuristic and say so in the UI tooltip.

## Review Focus
1. Existing user with a flat 200-message history upgrades: sees it as "Previous chat", nothing lost.
2. Pull of a nonexistent tag: Ollama sends `{"error": ...}` mid-stream; job shows that error, not "completed".
3. User cancels a pull: request aborted, job marked cancelled, no later "completed" overwrite.
4. Deleting the active conversation: another one (or a fresh empty one) becomes active; no crash with zero conversations.
5. Two quick messages while the first is streaming do not write into the wrong conversation after a switch.

### Task 1: Capability tags
`shared/modelCapabilities.ts`: `modelCapability(nameOrTag: string): 'agent-capable' | 'chat-only'` (family allow-list: llama3.1/3.2/3.3, qwen2.5 (incl. coder), qwen3, mistral, mistral-nemo, mixtral, command-r, granite3, hermes, firefunction, smollm3; everything else chat-only; case-insensitive, tag suffix like `:7b` ignored). UI: badge on marketplace cards, suffix in the assistant model picker, warning banner when Agent mode is used with a chat-only model. Tests first.

### Task 2: Streaming pull with progress and cancel
`server/pullStream.ts`: `parsePullLine(line): PullEvent | null` (`{kind:'progress', status, completed, total}` | `{kind:'done'}` | `{kind:'error', error}`), `streamOllamaPull({endpoint, model, signal, onEvent})`; route `POST /api/runtime/pull/stream` (NDJSON, requires `confirmed:true`); client `api.pullOllamaModelStream`; store job updates (`downloadedGb`, `speedMbPs`, `status` including `cancelled`), Cancel button in Downloads tab. Tests: parser fixtures (progress, success, mid-stream error, junk), and `streamOllamaPull` against a real local `node:http` server streaming NDJSON incl. an error line and an abort.

### Task 3: Conversations
`server/conversations.ts` (pure helpers over the store object): `migrateLegacyChat`, `createConversation`, `appendMessage`, `renameConversation`, `deleteConversation`, `titleFromMessage`, caps (50 conversations, 200 messages each). Routes under `/api/conversations`; `/api/store` returns summaries. Client: `conversations`, `activeConversationId`, `newConversation`, `switchConversation`, `renameConversation`, `deleteConversation`; a conversation bar in the assistant panel (select, New, inline rename, Delete with confirm). Tests first for all helpers.

### Task 4: End-to-end check with a fake Ollama
`scripts/dev-fake-ollama.mjs` (loopback 11434: `/api/version`, `/api/tags`, `/api/ps`, `/api/pull` streaming with an error tag, `/api/chat` streaming). Playwright: install a model from System home and watch progress, cancel one, chat, create and switch conversations, reload and confirm persistence, migrate a legacy store.
