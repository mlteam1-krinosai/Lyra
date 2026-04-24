import React, { useCallback, useEffect, useState } from "react";
import { DashboardLayout, PageHeader } from "@/components/layout";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FolderOpen, Plus, Download, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { usePlans, type PlanMeta } from "@/hooks/usePlans";
import AddPlanDialog from "@/components/plans/AddPlanDialog";
import EditPlanDialog from "@/components/plans/EditPlanDialog";
import { toast } from "sonner";

const PlanProfilesPage: React.FC = () => {
  const { clinicId } = useAuth();
  const { fetchPlans, uploadPlan, updatePlan, deletePlan, getPlanSignedUrl } = usePlans();
  const [plans, setPlans] = useState<PlanMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanMeta | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlanMeta | null>(null);

  const load = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    try {
      const data = await fetchPlans(clinicId);
      setPlans(data);
    } catch (e) {
      console.error("Failed to load plans:", e);
    } finally {
      setLoading(false);
    }
  }, [clinicId, fetchPlans]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (file: File, payerName: string, planName: string) => {
    if (!clinicId) return;

    try {
      // uploadPlan handles DB, Storage, AND the FastAPI ingestion internally!
      await uploadPlan(clinicId, file, payerName, planName);
      
      toast.success("Plan added and ingested successfully");
      load();
    } catch (e) {
      console.error(e);
      toast.error("Failed to add plan");
    }
  };

  const handleEdit = async (id: string, updates: { payer_name: string; plan_name: string }) => {
    try {
      await updatePlan(id, updates);
      toast.success("Plan updated");
      load();
    } catch (e) {
      console.error(e);
      toast.error("Failed to update plan");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deletePlan(deleteTarget);
      toast.success("Plan deleted");
      setDeleteTarget(null);
      load();
    } catch (e) {
      console.error(e);
      toast.error("Failed to delete plan");
    }
  };

  const handleDownload = async (plan: PlanMeta) => {
    try {
      const url = await getPlanSignedUrl(plan.file_path);
      window.open(url, "_blank");
    } catch {
      toast.error("Failed to get download link");
    }
  };

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  if (loading) {
    return (
      <DashboardLayout role="clinic">
        <PageHeader title="Plans" description="Manage your insurance plan library" />
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </DashboardLayout>
    );
  }

  if (plans.length === 0) {
    return (
      <DashboardLayout role="clinic">
        <PageHeader title="Plans" description="Manage your insurance plan library" />
        <Card className="border-border">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <FolderOpen className="h-12 w-12 text-muted-foreground" />
            <h3 className="mt-4 text-lg font-medium text-charcoal">No plans yet</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Add an insurance plan to get started. Plans are always available to Lyra.
            </p>
            <Button className="mt-6" onClick={() => setAddOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Add Plan
            </Button>
          </CardContent>
        </Card>
        <AddPlanDialog open={addOpen} onOpenChange={setAddOpen} onSubmit={handleAdd} />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="clinic">
      <PageHeader title="Plans" description="Manage your insurance plan library">
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Plan
        </Button>
      </PageHeader>

      <Card className="border-border">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-muted-foreground">Plan Name</TableHead>
                  <TableHead className="text-muted-foreground">Payer</TableHead>
                  <TableHead className="text-muted-foreground">File</TableHead>
                  <TableHead className="text-muted-foreground">Date Added</TableHead>
                  <TableHead className="text-muted-foreground text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plans.map((plan) => (
                  <TableRow key={plan.id} className="border-border">
                    <TableCell className="font-medium text-charcoal">
                      {plan.plan_name}
                    </TableCell>
                    <TableCell className="text-charcoal">{plan.payer_name}</TableCell>
                    <TableCell className="text-muted-foreground text-sm truncate max-w-[200px]">
                      {plan.file_name}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(plan.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleDownload(plan)}
                          title="Download"
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setEditingPlan(plan)}
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(plan)}
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <AddPlanDialog open={addOpen} onOpenChange={setAddOpen} onSubmit={handleAdd} />
      <EditPlanDialog plan={editingPlan} onOpenChange={() => setEditingPlan(null)} onSave={handleEdit} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete plan?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove "{deleteTarget?.plan_name}" and its document. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default PlanProfilesPage;
