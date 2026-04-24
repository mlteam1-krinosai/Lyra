import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PlanMeta } from "@/hooks/usePlans";

interface EditPlanDialogProps {
  plan: PlanMeta | null;
  onOpenChange: (open: boolean) => void;
  onSave: (id: string, updates: { payer_name: string; plan_name: string }) => Promise<void>;
}

const EditPlanDialog: React.FC<EditPlanDialogProps> = ({
  plan,
  onOpenChange,
  onSave,
}) => {
  const [payerName, setPayerName] = useState("");
  const [planName, setPlanName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (plan) {
      setPayerName(plan.payer_name);
      setPlanName(plan.plan_name);
    }
  }, [plan]);

  const handleSave = async () => {
    if (!plan) return;
    setSaving(true);
    try {
      await onSave(plan.id, {
        payer_name: payerName.trim() || "Unknown Payer",
        plan_name: planName.trim() || "Untitled Plan",
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!plan} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md border-border bg-card">
        <DialogHeader>
          <DialogTitle className="text-charcoal">Edit Plan</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div className="space-y-2">
            <Label htmlFor="edit-payer">Payer Name</Label>
            <Input
              id="edit-payer"
              value={payerName}
              onChange={(e) => setPayerName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-plan">Plan Name</Label>
            <Input
              id="edit-plan"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default EditPlanDialog;
