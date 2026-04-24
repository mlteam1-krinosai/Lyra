import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { User, Pencil, Check, X, Shield } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

function getInitials(firstName: string, lastName: string): string {
  const first = firstName.trim().charAt(0).toUpperCase();
  const last = lastName.trim().charAt(0).toUpperCase();
  return first && last ? `${first}${last}` : first || last || "?";
}

const ROLE_LABEL: Record<string, string> = {
  admin: "Admin",
  clinic: "Clinic User",
};

interface ProfileEditorProps {
  showRoleBadge?: boolean;
}

const ProfileEditor: React.FC<ProfileEditorProps> = ({ showRoleBadge = true }) => {
  const { displayUser, user, profile, userRole } = useAuth();
  const roleLabel = userRole ? ROLE_LABEL[userRole] ?? userRole : null;
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(profile?.fullName ?? "");
  }, [profile?.fullName]);

  const initials = displayUser
    ? getInitials(displayUser.firstName, displayUser.lastName)
    : "?";

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName.trim() || null })
      .eq("user_id", user.id);

    if (error) {
      toast.error("Failed to update name");
    } else {
      toast.success("Name updated");
      // Refresh auth context by re-fetching — trigger via a small hack:
      // We reload the profile data from the auth listener
      window.dispatchEvent(new Event("profile-updated"));
      setEditing(false);
    }
    setSaving(false);
  };

  const handleCancel = () => {
    setFullName(profile?.fullName ?? "");
    setEditing(false);
  };

  return (
    <Card className="border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-charcoal">
          <User className="h-5 w-5 text-primary" />
          Profile
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <Avatar className="h-20 w-20 border-2 border-primary/20">
            <AvatarFallback className="bg-primary/10 text-lg font-medium text-primary">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 text-center sm:text-left">
            {editing ? (
              <div className="space-y-3">
                <div>
                  <Label htmlFor="fullName">Full Name</Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="mt-1 max-w-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleSave} disabled={saving}>
                    <Check className="mr-1 h-4 w-4" />
                    {saving ? "Saving…" : "Save"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleCancel}
                    disabled={saving}
                  >
                    <X className="mr-1 h-4 w-4" />
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-semibold text-charcoal">
                    {displayUser?.displayName ||
                      displayUser?.firstName ||
                      "User"}
                  </h3>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-primary"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">
                  {displayUser?.email}
                </p>
                {showRoleBadge && roleLabel && (
                  <Badge className="mt-2 bg-soft-aqua/20 text-charcoal border-transparent">
                    <Shield className="mr-1 h-3 w-3" />
                    {roleLabel}
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default ProfileEditor;
