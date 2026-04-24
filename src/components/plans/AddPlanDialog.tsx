import React, { useCallback, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FileText, Upload } from "lucide-react";

interface AddPlanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (file: File, payerName: string, planName: string) => Promise<void>;
}

const AddPlanDialog: React.FC<AddPlanDialogProps> = ({
  open,
  onOpenChange,
  onSubmit,
}) => {
  const [payerName, setPayerName] = useState("");
  const [planName, setPlanName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const acceptFile = useCallback((f: File) => {
    setFile(f);
    if (!planName) {
      setPlanName(f.name.replace(/\.[^.]+$/, "").replace(/[_-]/g, " "));
    }
  }, [planName]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (f) acceptFile(f);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) acceptFile(f);
  }, [acceptFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
  }, []);

  const handleSubmit = async () => {
    if (!file) return;
    setSubmitting(true);
    try {
      await onSubmit(
        file,
        payerName.trim() || "Unknown Payer",
        planName.trim() || "Untitled Plan"
      );
      setPayerName("");
      setPlanName("");
      setFile(null);
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-h-[90vh] overflow-hidden border-border bg-card p-0 sm:max-w-md">
        <div className="flex max-h-[90vh] flex-col">
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="text-charcoal">Add Insurance Plan</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Upload a plan document and enter payer details.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <div className="space-y-2">
              <Label htmlFor="add-payer">Payer Name</Label>
              <Input
                id="add-payer"
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                placeholder="e.g. Delta Dental"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-plan">Plan Name</Label>
              <Input
                id="add-plan"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g. PPO Premier"
              />
            </div>
            <div className="space-y-2">
              <Label>Document</Label>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,.pdf,.doc,.docx"
                className="hidden"
                onChange={handleFileChange}
              />
              {file ? (
                <div className="flex w-full max-w-full min-w-0 items-center gap-2 overflow-hidden rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="w-0 min-w-0 flex-1 truncate text-charcoal">{file.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-2 h-6 shrink-0 px-2 text-xs"
                    onClick={() => {
                      setFile(null);
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ) : (
                <div
                  className={`flex w-full max-w-full cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed px-4 py-6 text-sm transition-colors ${
                    dragging
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50"
                  }`}
                  onClick={() => fileRef.current?.click()}
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                >
                  <Upload className="h-6 w-6 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    Drag & drop or <span className="text-primary underline">browse</span>
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 justify-end gap-2 border-t border-border bg-card px-6 py-4">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={!file || submitting}>
              {submitting ? "Uploading…" : "Add Plan"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddPlanDialog;
