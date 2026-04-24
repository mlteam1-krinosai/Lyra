-- pg_cron + pg_net: schedule hourly cleanup of expired chat attachments via Edge Function.

-- Enable required extensions for cron + HTTP calls
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

SELECT cron.schedule(
  'cleanup-expired-attachments',
  '0 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://yxhczqkzqiqbzyenqtxk.supabase.co/functions/v1/cleanup-expired-attachments',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl4aGN6cWt6cWlxYnp5ZW5xdHhrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAyNTc5NjEsImV4cCI6MjA4NTgzMzk2MX0.6SkOFQ_njAuIYV_OEtxsvNGrOaZ1Y5tfxsBnQ88bxf0"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
  $$
);
