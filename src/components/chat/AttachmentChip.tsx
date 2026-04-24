import React, { useCallback, useState } from "react";
import { FileText, ExternalLink, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AttachmentMeta } from "@/hooks/useAttachments";
import { useAttachments } from "@/hooks/useAttachments";

interface AttachmentChipProps {
  attachment: AttachmentMeta;
}

const AttachmentChip: React.FC<AttachmentChipProps> = ({ attachment }) => {
  const { getSignedUrl } = useAttachments();
  const [loading, setLoading] = useState(false);

  const handleClick = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    try {
      const url = await getSignedUrl(attachment.file_path);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      console.error("Failed to get signed URL:", e);
    } finally {
      setLoading(false);
    }
  }, [attachment, getSignedUrl, loading]);

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/30 px-2.5 py-1 text-xs text-foreground",
        "hover:bg-muted/60 transition-colors cursor-pointer"
      )}
    >
      <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
      <span className="max-w-[140px] truncate">{attachment.file_name}</span>
      {loading ? (
        <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
      ) : (
        <ExternalLink className="h-3 w-3 text-muted-foreground" />
      )}
    </button>
  );
};

export default AttachmentChip;
