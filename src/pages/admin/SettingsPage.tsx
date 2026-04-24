import React, { useState } from "react";
import { DashboardLayout, PageHeader } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LogOut, Lock, Bell } from "lucide-react";
import ChangePasswordDialog from "@/components/settings/ChangePasswordDialog";
import { useAuth } from "@/contexts/AuthContext";
import ProfileEditor from "@/components/settings/ProfileEditor";
import TwoFactorSetup from "@/components/settings/TwoFactorSetup";

const AdminSettingsPage: React.FC = () => {
  const { signOut } = useAuth();
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  return (
    <DashboardLayout role="admin">
      <PageHeader
        title="Settings"
        description="Manage your admin account and preferences"
      />

      <div className="space-y-6">
        <ProfileEditor />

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
                <p className="text-sm text-muted-foreground">
                  Last changed 14 days ago
                </p>
              </div>
              <Button
                variant="outline"
                className="border-blue-gray text-charcoal hover:text-accent-foreground"
                onClick={() => setChangePasswordOpen(true)}
              >
                Change Password
              </Button>
            </div>
            <TwoFactorSetup />
            <ChangePasswordDialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
          </CardContent>
        </Card>

        {/* Notifications */}
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-charcoal">
              <Bell className="h-5 w-5 text-primary" />
              Notifications
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-charcoal">Email Notifications</p>
                <p className="text-sm text-muted-foreground">
                  Receive emails about new clients and payments
                </p>
              </div>
              <Button
                variant="outline"
                className="border-blue-gray text-charcoal hover:text-accent-foreground"
              >
                Configure
              </Button>
            </div>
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

export default AdminSettingsPage;
