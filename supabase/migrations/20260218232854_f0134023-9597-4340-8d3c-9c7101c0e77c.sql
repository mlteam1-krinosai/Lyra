-- chats.updated_at column + trigger to keep it in sync on row changes.

-- Add updated_at column to chats table and keep it in sync
ALTER TABLE public.chats ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

-- Backfill existing rows with created_at value
UPDATE public.chats SET updated_at = created_at WHERE updated_at IS NULL;

-- Create trigger to auto-update updated_at on row changes
CREATE OR REPLACE TRIGGER update_chats_updated_at
BEFORE UPDATE ON public.chats
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
