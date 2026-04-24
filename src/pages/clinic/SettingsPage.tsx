import React, { useState, useEffect } from 'react';
import { DashboardLayout, PageHeader } from '@/components/layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Building2, CreditCard, LogOut, Lock, Pencil, Check, X } from 'lucide-react';
import ChangePasswordDialog from '@/components/settings/ChangePasswordDialog';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import ProfileEditor from '@/components/settings/ProfileEditor';
import TwoFactorSetup from '@/components/settings/TwoFactorSetup';

const ClinicSettingsPage: React.FC = () => {
  const { clinicName, clinicId, signOut } = useAuth();
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [editingClinic, setEditingClinic] = useState(false);
  const [clinicNameInput, setClinicNameInput] = useState('');
  const [savingClinic, setSavingClinic] = useState(false);

  useEffect(() => {
    setClinicNameInput(clinicName ?? '');
  }, [clinicName]);

  const handleSaveClinic = async () => {
    if (!clinicId || !clinicNameInput.trim()) return;
    setSavingClinic(true);
    const { error } = await supabase
      .from('clinics')
      .update({ name: clinicNameInput.trim() })
      .eq('id', clinicId);

    if (error) {
      toast.error('Failed to update clinic name');
    } else {
      toast.success('Clinic name updated');
      window.dispatchEvent(new Event('profile-updated'));
      setEditingClinic(false);
    }
    setSavingClinic(false);
  };

  const handleCancelClinic = () => {
    setClinicNameInput(clinicName ?? '');
    setEditingClinic(false);
  };

  return (
    <DashboardLayout role="clinic">
      <PageHeader title="Settings" description="Manage your account and preferences" />

      <div className="space-y-6">
        <ProfileEditor showRoleBadge={false} />

        {/* Clinic Info */}
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-charcoal">
              <Building2 className="h-5 w-5 text-primary" />
              Clinic Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {editingClinic ? (
              <div className="space-y-3">
                <div>
                  <span className="text-sm text-muted-foreground">Clinic Name</span>
                  <Input
                    value={clinicNameInput}
                    onChange={(e) => setClinicNameInput(e.target.value)}
                    placeholder="Enter clinic name"
                    className="mt-1 max-w-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleSaveClinic} disabled={savingClinic || !clinicNameInput.trim()}>
                    <Check className="mr-1 h-4 w-4" />
                    {savingClinic ? 'Saving…' : 'Save'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={handleCancelClinic} disabled={savingClinic}>
                    <X className="mr-1 h-4 w-4" />
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <span className="text-sm text-muted-foreground">Clinic Name</span>
                <div className="flex items-center gap-2 mt-1">
                  <p className="font-medium text-charcoal">{clinicName ?? '—'}</p>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-primary"
                    onClick={() => setEditingClinic(true)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Subscription */}
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-charcoal">
              <CreditCard className="h-5 w-5 text-primary" />
              Subscription
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm text-muted-foreground">Current Plan</span>
                <div className="mt-1 flex items-center gap-2">
                  <p className="font-medium text-charcoal">Professional</p>
                  <Badge className="bg-primary/10 text-primary hover:bg-primary/80 hover:text-primary-foreground">Active</Badge>
                </div>
              </div>
              <Button variant="outline" className="border-blue-gray text-charcoal hover:text-accent-foreground">
                Manage Subscription
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Security */}
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-charcoal">
              <Lock className="h-5 w-5 text-primary" />
              Security
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-charcoal">Password</p>
                <p className="text-sm text-muted-foreground">Last changed 30 days ago</p>
              </div>
              <Button variant="outline" className="border-blue-gray text-charcoal hover:text-accent-foreground" onClick={() => setChangePasswordOpen(true)}>
                Change Password
              </Button>
            </div>
            <TwoFactorSetup />
            <ChangePasswordDialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
          </CardContent>
        </Card>

        {/* Logout */}
        <div className="flex justify-end">
          <Button
            variant="outline"
            className="border-border bg-transparent text-muted-foreground hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-primary/20 focus-visible:ring-offset-0"
            onClick={() => signOut()}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default ClinicSettingsPage;
