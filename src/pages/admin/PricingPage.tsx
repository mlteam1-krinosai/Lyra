import React, { useState } from 'react';
import { DashboardLayout, PageHeader } from '@/components/layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Check, Star, Plus, Pencil, Trash2, X } from 'lucide-react';
import { mockPricingTiers, type PricingTier } from '@/lib/mock-data';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

type TierForm = {
  name: string;
  monthlyPrice: string;
  features: string[];
  reports: string;
  plans: string;
  users: string;
  popular: boolean;
};

const emptyForm: TierForm = {
  name: '',
  monthlyPrice: '',
  features: [''],
  reports: '',
  plans: '',
  users: '',
  popular: false,
};

function tierToForm(t: PricingTier): TierForm {
  return {
    name: t.name,
    monthlyPrice: t.monthlyPrice.toString(),
    features: t.features.length > 0 ? [...t.features] : [''],
    reports: t.limits.reports === 'unlimited' ? 'unlimited' : t.limits.reports.toString(),
    plans: t.limits.plans === 'unlimited' ? 'unlimited' : t.limits.plans.toString(),
    users: t.limits.users === 'unlimited' ? 'unlimited' : t.limits.users.toString(),
    popular: !!t.popular,
  };
}

function parseLimit(val: string): number | 'unlimited' {
  if (val.toLowerCase().trim() === 'unlimited') return 'unlimited';
  const n = parseInt(val, 10);
  return isNaN(n) ? 0 : n;
}

const PricingPage: React.FC = () => {
  const { toast } = useToast();
  const [tiers, setTiers] = useState<PricingTier[]>(() => [...mockPricingTiers]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TierForm>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const getLimitDisplay = (limit: number | 'unlimited') =>
    limit === 'unlimited' ? 'Unlimited' : limit.toString();

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (tier: PricingTier) => {
    setEditingId(tier.id);
    setForm(tierToForm(tier));
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const filteredFeatures = form.features.filter((f) => f.trim());
    const tier: PricingTier = {
      id: editingId ?? crypto.randomUUID(),
      name: form.name,
      monthlyPrice: parseInt(form.monthlyPrice, 10) || 0,
      features: filteredFeatures,
      limits: {
        reports: parseLimit(form.reports),
        plans: parseLimit(form.plans),
        users: parseLimit(form.users),
      },
      popular: form.popular,
    };

    if (editingId) {
      setTiers((prev) => prev.map((t) => (t.id === editingId ? tier : t)));
      toast({ title: 'Plan updated' });
    } else {
      setTiers((prev) => [...prev, tier]);
      toast({ title: 'Plan added' });
    }
    closeDialog();
  };

  const handleDelete = () => {
    if (!deleteId) return;
    setTiers((prev) => prev.filter((t) => t.id !== deleteId));
    toast({ title: 'Plan removed' });
    setDeleteId(null);
  };

  const updateFeature = (index: number, value: string) => {
    setForm((f) => ({
      ...f,
      features: f.features.map((feat, i) => (i === index ? value : feat)),
    }));
  };

  const addFeature = () => {
    setForm((f) => ({ ...f, features: [...f.features, ''] }));
  };

  const removeFeature = (index: number) => {
    setForm((f) => ({
      ...f,
      features: f.features.filter((_, i) => i !== index),
    }));
  };

  return (
    <DashboardLayout role="admin">
      <PageHeader
        title="Plans & Pricing"
        description="Manage subscription tiers and pricing"
      >
        <Button onClick={openAdd} className="gap-2">
          <Plus className="h-4 w-4" />
          Add Tier
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {tiers.map((tier) => (
          <Card
            key={tier.id}
            className={cn(
              'relative border-border transition-all hover:shadow-lg',
              tier.popular && 'border-primary shadow-md'
            )}
          >
            {tier.popular && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                <Badge className="bg-primary text-primary-foreground">
                  <Star className="mr-1 h-3 w-3" />
                  Most Popular
                </Badge>
              </div>
            )}

            <CardHeader className={cn('text-center', tier.popular && 'pt-8')}>
              <CardTitle className="text-xl text-foreground">{tier.name}</CardTitle>
              <div className="mt-4">
                <span className="text-4xl font-bold text-foreground">
                  ${tier.monthlyPrice}
                </span>
                <span className="text-muted-foreground">/month</span>
              </div>
            </CardHeader>

            <CardContent className="space-y-6">
              <ul className="space-y-3">
                {tier.features.map((feature, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm">
                    <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
                    <span className="text-foreground">{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-4 border-t border-border space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Reports</span>
                  <span className="font-medium text-foreground">
                    {getLimitDisplay(tier.limits.reports)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Plans</span>
                  <span className="font-medium text-foreground">
                    {getLimitDisplay(tier.limits.plans)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Users</span>
                  <span className="font-medium text-foreground">
                    {getLimitDisplay(tier.limits.users)}
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  variant={tier.popular ? 'default' : 'outline'}
                  className="flex-1 gap-1"
                  onClick={() => openEdit(tier)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeleteId(tier.id)}
                  aria-label="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Edit Plan' : 'Add Pricing Tier'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="tier-name">Plan Name</Label>
              <Input
                id="tier-name"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Professional"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="tier-price">Monthly Price ($)</Label>
              <Input
                id="tier-price"
                type="number"
                min="0"
                required
                value={form.monthlyPrice}
                onChange={(e) =>
                  setForm((f) => ({ ...f, monthlyPrice: e.target.value }))
                }
                placeholder="299"
              />
            </div>

            <div className="flex items-center gap-3">
              <Switch
                id="tier-popular"
                checked={form.popular}
                onCheckedChange={(checked) =>
                  setForm((f) => ({ ...f, popular: checked }))
                }
              />
              <Label htmlFor="tier-popular">Mark as "Most Popular"</Label>
            </div>

            {/* Features */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Features</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addFeature}
                  className="gap-1 h-7 text-xs"
                >
                  <Plus className="h-3 w-3" />
                  Add
                </Button>
              </div>
              {form.features.map((feat, idx) => (
                <div key={idx} className="flex gap-2">
                  <Input
                    value={feat}
                    onChange={(e) => updateFeature(idx, e.target.value)}
                    placeholder="Feature description..."
                  />
                  {form.features.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-10 w-10 shrink-0"
                      onClick={() => removeFeature(idx)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {/* Limits */}
            <div className="space-y-2">
              <Label>Limits</Label>
              <p className="text-xs text-muted-foreground">
                Enter a number or "unlimited"
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="limit-reports" className="text-xs">
                    Reports
                  </Label>
                  <Input
                    id="limit-reports"
                    value={form.reports}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, reports: e.target.value }))
                    }
                    placeholder="25"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="limit-plans" className="text-xs">
                    Plans
                  </Label>
                  <Input
                    id="limit-plans"
                    value={form.plans}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, plans: e.target.value }))
                    }
                    placeholder="10"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="limit-users" className="text-xs">
                    Users
                  </Label>
                  <Input
                    id="limit-users"
                    value={form.users}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, users: e.target.value }))
                    }
                    placeholder="2"
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeDialog}>
                Cancel
              </Button>
              <Button type="submit">
                {editingId ? 'Save' : 'Add'}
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
            <AlertDialogTitle>Delete pricing tier?</AlertDialogTitle>
            <AlertDialogDescription>
              This tier will be removed. Existing subscribers won't be affected
              until reassigned.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default PricingPage;
