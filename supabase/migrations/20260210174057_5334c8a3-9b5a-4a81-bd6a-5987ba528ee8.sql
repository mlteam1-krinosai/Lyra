-- Integrations: add credentials JSONB for dynamic fields (url, api_key, secret_key, other).
-- Add a JSONB column to store dynamic credential fields
-- Each entry: { "type": "url|api_key|secret_key|other", "label": "Custom Label", "value": "..." }
ALTER TABLE public.integrations ADD COLUMN credentials jsonb DEFAULT '[]'::jsonb;