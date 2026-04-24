# Database Schema

## Tables

### `clinics`
Top-level tenant entity. Every clinic user belongs to exactly one clinic.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | Auto-generated |
| `name` | text | e.g. "My Clinic" |
| `created_at` | timestamptz | Default `now()` |

**Referenced by:** `profiles`, `chats`, `insurance_plans`

---

### `profiles`
One row per authenticated user. Created automatically via the `handle_new_user` trigger on sign-up.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | Auto-generated |
| `user_id` | uuid | References `auth.users` |
| `full_name` | text | Nullable |
| `clinic_id` | uuid (FK → `clinics.id`) | Nullable; set by `handle_new_user_role` trigger |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

**Trigger:** Deleting a profile cascades to delete the linked clinic (`delete_clinic_on_profile_delete`), which in turn cascades to all clinic-scoped data.

---

### `user_roles`
Stores application-level roles separately from profiles (security best practice).

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | |
| `user_id` | uuid | References `auth.users`; unique with `role` |
| `role` | `app_role` enum | `'admin'` or `'clinic'` |

New users are auto-assigned `'clinic'` via the `handle_new_user_role` trigger.

---

### `chats`
Chat session container, scoped to a clinic.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | |
| `clinic_id` | uuid (FK → `clinics.id`) | ON DELETE CASCADE |
| `created_by` | uuid | The user who started the chat |
| `title` | text | Default `'New chat'` |
| `pinned` | boolean | Default `false` |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | Auto-updated via `update_updated_at_column` trigger |

**Children:** `chat_messages`, `chat_attachments`
**Cleanup triggers:**
- `delete_knowledge_on_chat_delete` — removes `clinic_knowledge` rows where `metadata->>'chat_id'` matches and `knowledge_type = 'case_doc'`
- `delete_lyra_memory_on_chat_delete` — removes `lyra_agent_memory` rows for the chat session

---

### `chat_messages`
Individual messages within a chat thread.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | |
| `chat_id` | uuid (FK → `chats.id`) | ON DELETE CASCADE |
| `role` | text | `'user'` or `'lyra'` |
| `content` | text | Raw message text |
| `structured` | jsonb | Nullable; AI-structured response with sections/sources |
| `created_at` | timestamptz | |

---

### `chat_attachments`
Files uploaded within a chat. `case_doc` attachments are cleaned up on chat deletion; `insurance_plan` attachments persist in the Plans library.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | |
| `chat_id` | uuid (FK → `chats.id`) | |
| `file_name` | text | Original filename |
| `file_path` | text | Path in `chat-attachments` storage bucket |
| `file_type` | text | MIME type; nullable |
| `file_size` | integer | Bytes; nullable |
| `attachment_type` | text | `'case_doc'` (default) or `'insurance_plan'` |
| `uploaded_by` | uuid | The uploading user |
| `created_at` | timestamptz | |
| `expires_at` | timestamptz | Default `now() + 24h` (legacy column, not used for cleanup) |

---

### `insurance_plans`
Permanent insurance plan documents, scoped to a clinic.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | |
| `clinic_id` | uuid (FK → `clinics.id`) | ON DELETE CASCADE |
| `payer_name` | text | e.g. "Cigna" |
| `plan_name` | text | e.g. "Dental 1000" |
| `file_path` | text | Path in `plan-documents` storage bucket |
| `file_name` | text | Original filename |
| `file_type` | text | Nullable |
| `file_size` | integer | Nullable |
| `uploaded_by` | uuid | |
| `status` | text | Default `'active'` |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

**Cleanup trigger:** `delete_knowledge_on_plan_delete` — removes `clinic_knowledge` rows where `metadata->>'file_id'` matches and `knowledge_type = 'insurance_plan'`.

---

### `clinic_knowledge`
RAG vector store for clinic-specific documents (case docs and insurance plans).

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | |
| `content` | text | Chunk of document text |
| `embedding` | vector | pgvector embedding |
| `metadata` | jsonb | Contains `clinic_id`, `chat_id` or `file_id`, `knowledge_type`, `file_name`, etc. |
| `created_at` | timestamptz | |

**Queried via:** `match_clinic_knowledge(query_embedding, match_count, filter)` RPC.

---

### `global_knowledge`
RAG vector store for platform-wide reference material (managed by admins).

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | |
| `content` | text | |
| `embedding` | vector | |
| `metadata` | jsonb | |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

**Queried via:** `match_global_knowledge(query_embedding, match_count, filter)` RPC.

---

### `integrations`
Admin-managed third-party service configurations.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | |
| `name` | text | Display name |
| `type` | text | Integration category |
| `url` | text | Nullable |
| `api_key` | text | Nullable |
| `secret_key` | text | Nullable |
| `credentials` | jsonb | Default `[]` |
| `notes` | text | Nullable |
| `created_at` | timestamptz | |

---

### `lyra_agent_memory`
Persisted AI agent memory per chat session.

| Column | Type | Notes |
|--------|------|-------|
| `id` | serial (PK) | |
| `session_id` | varchar | Maps to `chats.id` |
| `message` | jsonb | Serialized agent memory |

Cleaned up via `delete_lyra_memory_on_chat_delete` trigger on `chats`.

---

## Relationships Diagram

```
auth.users
  ├── profiles (user_id)
  │     └── clinics (clinic_id FK)
  │           ├── chats (clinic_id FK, CASCADE)
  │           │     ├── chat_messages (chat_id FK, CASCADE)
  │           │     ├── chat_attachments (chat_id FK)
  │           │     └── lyra_agent_memory (session_id = chat.id)
  │           └── insurance_plans (clinic_id FK, CASCADE)
  └── user_roles (user_id)

clinic_knowledge ← populated from chat uploads & insurance plans
                 ← cleaned up via triggers on chats & insurance_plans

global_knowledge ← admin-managed, platform-wide

integrations     ← admin-only config store
```

## Enums

| Name | Values |
|------|--------|
| `app_role` | `'admin'`, `'clinic'` |

## Key Database Functions

| Function | Purpose |
|----------|---------|
| `has_role(user_id, role)` | SECURITY DEFINER — checks `user_roles` for RLS policies |
| `get_user_clinic_id(user_id)` | SECURITY DEFINER — returns clinic_id from `profiles` |
| `match_clinic_knowledge(...)` | Vector similarity search on `clinic_knowledge` |
| `match_global_knowledge(...)` | Vector similarity search on `global_knowledge` |
| `handle_new_user()` | Trigger: creates `profiles` row on sign-up |
| `handle_new_user_role()` | Trigger: assigns `'clinic'` role + creates default clinic |
| `delete_clinic_on_profile_delete()` | Trigger: cascades profile delete → clinic delete |
| `delete_lyra_memory_on_chat_delete()` | Trigger: cleans agent memory on chat delete |
| `delete_knowledge_on_chat_delete()` | Trigger: cleans case_doc knowledge on chat delete |
| `delete_knowledge_on_plan_delete()` | Trigger: cleans insurance_plan knowledge on plan delete |
| `update_updated_at_column()` | Trigger: auto-updates `updated_at` |

## Storage Buckets

| Bucket | Public | Purpose |
|--------|--------|---------|
| `chat-attachments` | No | Chat file uploads (case docs cleaned on chat delete) |
| `plan-documents` | No | Permanent insurance plan documents |

## Edge Functions

| Function | Purpose |
|----------|---------|
| `chat-ai` | Processes AI chat messages |
| `process-plan` | Processes uploaded insurance plan documents |
