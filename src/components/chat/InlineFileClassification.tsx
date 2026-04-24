import React from "react";
import { Button } from "@/components/ui/button";
import { FileText, FolderOpen } from "lucide-react";

interface InlineFileClassificationProps {
  files: File[];
  onClassified: (classification: "case" | "plan", files: File[]) => void;
  onCancel: () => void;
}

const InlineFileClassification: React.FC<InlineFileClassificationProps> = ({
  files,
  onClassified,
  onCancel,
}) => {
  const fileNames = files.map((f) => f.name).join(", ");

  return (
    <div className="rounded-lg border border-border bg-muted/30 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground truncate min-w-0">
          How should we classify{" "}
          <span className="text-primary">
            {files.length === 1 ? fileNames : `${files.length} files`}
          </span>
          ?
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors shrink-0"
        >
          Cancel
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-8 flex items-center gap-2 border-border hover:border-primary hover:bg-primary/5 px-3"
          onClick={() => onClassified("case", files)}
        >
          <FileText className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-sm font-medium text-foreground">Case Document</span>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-8 flex items-center gap-2 border-border hover:border-primary hover:bg-primary/5 px-3"
          onClick={() => onClassified("plan", files)}
        >
          <FolderOpen className="h-3.5 w-3.5 text-primary" />
          <span className="text-sm font-medium text-foreground">Insurance Plan</span>
        </Button>
      </div>
    </div>
  );
};

export default InlineFileClassification;
