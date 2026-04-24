-- Add rolling memory summary per chat (keeps full history but small LLM context)
ALTER TABLE public.chats
ADD COLUMN IF NOT EXISTS memory_summary text;

-- Optional: track when summary was last refreshed
ALTER TABLE public.chats
ADD COLUMN IF NOT EXISTS memory_summary_updated_at timestamptz;
