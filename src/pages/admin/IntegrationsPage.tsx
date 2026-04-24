import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { useToast } from "@/hooks/use-toast";
import { Plus, Eye, EyeOff, Copy, Pencil, Trash2, X } from "lucide-react";

interface CredentialEntry {
  type: "url" | "api_key" | "secret_key" | "other";
  label: string; // custom label when type is "other"
  value: string;
}

interface Integration {
  id: string;
  name: string;
  type: string;
  url: string | null;
  api_key: string | null;
  secret_key: string | null;
  notes: string | null;
  credentials: CredentialEntry[] | null;
  created_at: string;
  updated_at: string;
}

type IntegrationForm = {
  name: string;
  type: string;
  customType: string;
  notes: string;
  credentials: CredentialEntry[];
};

const emptyForm: IntegrationForm = {
  name: "",
  type: "supabase",
  customType: "",
  notes: "",
  credentials: [{ type: "url", label: "", value: "" }],
};

const credentialTypeLabels: Record<string, string> = {
  url: "URL",
  api_key: "API Key",
  secret_key: "Secret Key",
  other: "Other",
};

const typeLabels: Record<string, string> = {
  supabase: "Supabase",
  stripe: "Stripe",
  google_drive: "Google Drive",
  other: "Other",
};

const typeBadgeVariant = (type: string) => {
  switch (type) {
    case "supabase":
      return "default";
    case "stripe":
      return "secondary";
    case "google_drive":
      return "outline";
    default:
      return "outline";
  }
};

function MaskedField({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  const [visible, setVisible] = useState(false);
  const { toast } = useToast();

  if (!value) return null;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(value);
    toast({ title: `${label} copied to clipboard` });
  };

  return (
    <div className="space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <code className="flex-1 min-w-0 truncate rounded bg-muted px-2 py-1 text-sm font-mono text-foreground">
          {visible ? value : "••••••••••••••••"}
        </code>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide" : "Reveal"}
        >
          {visible ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          onClick={copyToClipboard}
          aria-label="Copy"
        >
          <Copy className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function getCredentials(i: Integration): CredentialEntry[] {
  if (i.credentials && Array.isArray(i.credentials) && i.credentials.length > 0) {
    return i.credentials;
  }
  // Backward compat: build from legacy columns
  const creds: CredentialEntry[] = [];
  if (i.url) creds.push({ type: "url", label: "", value: i.url });
  if (i.api_key) creds.push({ type: "api_key", label: "", value: i.api_key });
  if (i.secret_key) creds.push({ type: "secret_key", label: "", value: i.secret_key });
  return creds;
}

function getDisplayType(i: Integration): string {
  return typeLabels[i.type] ?? i.type;
}

export default function IntegrationsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<IntegrationForm>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: integrations = [], isLoading } = useQuery({
    queryKey: ["integrations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("integrations")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as Integration[];
    },
  });

  const upsertMutation = useMutation({
    mutationFn: async (values: IntegrationForm & { id?: string }) => {
      const resolvedType = values.type === "other" && values.customType.trim()
        ? values.customType.trim()
        : values.type;
      const filteredCreds = values.credentials.filter((c) => c.value.trim());
      const payload = {
        name: values.name,
        type: resolvedType,
        url: null as string | null,
        api_key: null as string | null,
        secret_key: null as string | null,
        notes: values.notes || null,
        credentials: JSON.parse(JSON.stringify(filteredCreds)),
      };
      if (values.id) {
        const { error } = await supabase
          .from("integrations")
          .update(payload)
          .eq("id", values.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("integrations").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["integrations"] });
      toast({ title: editingId ? "Integration updated" : "Integration added" });
      closeDialog();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("integrations")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["integrations"] });
      toast({ title: "Integration deleted" });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (i: Integration) => {
    const isKnownType = ["supabase", "stripe", "google_drive", "other"].includes(i.type);
    setEditingId(i.id);
    setForm({
      name: i.name,
      type: isKnownType ? i.type : "other",
      customType: isKnownType ? "" : i.type,
      notes: i.notes ?? "",
      credentials: getCredentials(i).length > 0
        ? getCredentials(i)
        : [{ type: "url", label: "", value: "" }],
    });
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    upsertMutation.mutate({ ...form, id: editingId ?? undefined });
  };

  const updateCredential = (index: number, updates: Partial<CredentialEntry>) => {
    setForm((f) => ({
      ...f,
      credentials: f.credentials.map((c, idx) =>
        idx === index ? { ...c, ...updates } : c
      ),
    }));
  };

  const addCredential = () => {
    setForm((f) => ({
      ...f,
      credentials: [...f.credentials, { type: "url", label: "", value: "" }],
    }));
  };

  const removeCredential = (index: number) => {
    setForm((f) => ({
      ...f,
      credentials: f.credentials.filter((_, idx) => idx !== index),
    }));
  };

  return (
    <DashboardLayout role="admin">
      <div className="space-y-6">
        <PageHeader
          title="Integrations"
          description="Manage third-party service credentials and API keys."
        >
          <Button onClick={openAdd} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Integration
          </Button>
        </PageHeader>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : integrations.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              No integrations yet. Click "Add Integration" to get started.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {integrations.map((i) => {
              const creds = getCredentials(i);
              return (
                <Card key={i.id}>
                  <CardContent className="flex flex-col gap-4 py-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-semibold text-foreground">
                            {i.name}
                          </h3>
                          <Badge variant={typeBadgeVariant(i.type) as any}>
                            {getDisplayType(i)}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEdit(i)}
                          aria-label="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteId(i.id)}
                          aria-label="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {creds.length > 0 && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {creds.map((c, idx) => (
                          <MaskedField
                            key={idx}
                            label={
                              c.type === "other" && c.label
                                ? c.label
                                : credentialTypeLabels[c.type] ?? c.type
                            }
                            value={c.value}
                          />
                        ))}
                      </div>
                    )}

                    {i.notes && (
                      <p className="text-sm text-muted-foreground">{i.notes}</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit Integration" : "Add Integration"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="int-name">Name</Label>
              <Input
                id="int-name"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Production Supabase"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="int-type">Type</Label>
              <Select
                value={form.type}
                onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}
              >
                <SelectTrigger id="int-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="supabase">Supabase</SelectItem>
                  <SelectItem value="stripe">Stripe</SelectItem>
                  <SelectItem value="google_drive">Google Drive</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              {form.type === "other" && (
                <Input
                  placeholder="Specify type..."
                  value={form.customType}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, customType: e.target.value }))
                  }
                  className="mt-2"
                />
              )}
            </div>

            {/* Dynamic Credentials */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Credentials</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addCredential}
                  className="gap-1 h-7 text-xs"
                >
                  <Plus className="h-3 w-3" />
                  Add Field
                </Button>
              </div>
              {form.credentials.map((cred, idx) => (
                <div key={idx} className="space-y-2 rounded-md border border-border p-3">
                  <div className="flex items-center gap-2">
                    <Select
                      value={cred.type}
                      onValueChange={(v) =>
                        updateCredential(idx, {
                          type: v as CredentialEntry["type"],
                          label: v === "other" ? cred.label : "",
                        })
                      }
                    >
                      <SelectTrigger className="w-[140px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="url">URL</SelectItem>
                        <SelectItem value="api_key">API Key</SelectItem>
                        <SelectItem value="secret_key">Secret Key</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                    {cred.type === "other" && (
                      <Input
                        placeholder="Label..."
                        value={cred.label}
                        onChange={(e) =>
                          updateCredential(idx, { label: e.target.value })
                        }
                        className="flex-1"
                      />
                    )}
                    {form.credentials.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0"
                        onClick={() => removeCredential(idx)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                  <Input
                    placeholder="Value..."
                    type={cred.type === "secret_key" ? "password" : "text"}
                    value={cred.value}
                    onChange={(e) =>
                      updateCredential(idx, { value: e.target.value })
                    }
                  />
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <Label htmlFor="int-notes">Notes</Label>
              <Textarea
                id="int-notes"
                value={form.notes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, notes: e.target.value }))
                }
                rows={2}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={closeDialog}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={upsertMutation.isPending}>
                {editingId ? "Save" : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete integration?</AlertDialogTitle>
            <AlertDialogDescription>
              This integration and its credentials will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteId) deleteMutation.mutate(deleteId);
                setDeleteId(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
