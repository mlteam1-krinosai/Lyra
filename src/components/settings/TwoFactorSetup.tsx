import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ShieldCheck, ShieldOff, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type Factor = { id: string; status: "verified" | "unverified"; friendly_name?: string };

const TwoFactorSetup: React.FC = () => {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [loading, setLoading] = useState(true);

  // Enrollment state
  const [enrolling, setEnrolling] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifying, setVerifying] = useState(false);

  // Unenroll state
  const [unenrolling, setUnenrolling] = useState(false);

  const fetchFactors = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      console.error("Failed to list MFA factors:", error);
    } else {
      setFactors(
        (data.totp ?? []).filter((f) => f.status === "verified") as Factor[]
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchFactors();
  }, [fetchFactors]);

  const isEnabled = factors.length > 0;

  const handleStartEnroll = async () => {
    setEnrolling(true);
    setVerifyCode("");
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Authenticator App",
    });
    if (error || !data) {
      toast.error(error?.message ?? "Failed to start 2FA enrollment");
      setEnrolling(false);
      return;
    }
    setQrCode(data.totp.qr_code);
    setSecret(data.totp.secret);
    setFactorId(data.id);
  };

  const handleVerifyEnroll = async () => {
    if (!factorId || verifyCode.length !== 6) return;
    setVerifying(true);
    const { data: challenge, error: challengeErr } =
      await supabase.auth.mfa.challenge({ factorId });
    if (challengeErr || !challenge) {
      toast.error(challengeErr?.message ?? "Failed to create challenge");
      setVerifying(false);
      return;
    }
    const { error: verifyErr } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: verifyCode,
    });
    if (verifyErr) {
      toast.error(verifyErr.message ?? "Invalid code, please try again");
    } else {
      toast.success("Two-factor authentication enabled!");
      resetEnrollState();
      fetchFactors();
    }
    setVerifying(false);
  };

  const handleUnenroll = async () => {
    const factor = factors[0];
    if (!factor) return;
    setUnenrolling(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
    if (error) {
      toast.error(error.message ?? "Failed to disable 2FA");
    } else {
      toast.success("Two-factor authentication disabled");
      fetchFactors();
    }
    setUnenrolling(false);
  };

  const resetEnrollState = () => {
    setEnrolling(false);
    setQrCode(null);
    setSecret(null);
    setFactorId(null);
    setVerifyCode("");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-between border-t border-border pt-4">
        <div>
          <p className="font-medium text-charcoal">Two-Factor Authentication</p>
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between border-t border-border pt-4">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-medium text-charcoal">Two-Factor Authentication</p>
            {isEnabled && (
              <Badge className="bg-emerald-100 text-emerald-700 border-transparent">
                <ShieldCheck className="mr-1 h-3 w-3" />
                Enabled
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {isEnabled
              ? "Your account is protected with TOTP"
              : "Add extra security to your account"}
          </p>
        </div>
        {isEnabled ? (
          <Button
            variant="outline"
            className="border-destructive/30 text-destructive hover:bg-destructive/10"
            onClick={handleUnenroll}
            disabled={unenrolling}
          >
            {unenrolling ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <ShieldOff className="mr-1 h-4 w-4" />
            )}
            Disable 2FA
          </Button>
        ) : (
          <Button
            variant="outline"
            onClick={handleStartEnroll}
          >
            Enable 2FA
          </Button>
        )}
      </div>

      {/* Enrollment Dialog */}
      <Dialog open={enrolling} onOpenChange={(open) => !open && resetEnrollState()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set Up Two-Factor Authentication</DialogTitle>
            <DialogDescription>
              Scan the QR code below with your authenticator app (e.g. Google
              Authenticator, Authy), then enter the 6-digit code to confirm.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-4 py-4">
            {qrCode && (
              <img
                src={qrCode}
                alt="TOTP QR Code"
                className="h-48 w-48 rounded-lg border border-border"
              />
            )}

            {secret && (
              <div className="text-center">
                <p className="text-xs text-muted-foreground mb-1">
                  Or enter this secret manually:
                </p>
                <code className="text-xs font-mono bg-muted px-2 py-1 rounded select-all">
                  {secret}
                </code>
              </div>
            )}

            <div className="w-full max-w-[200px] space-y-2">
              <Label htmlFor="totp-code">Verification Code</Label>
              <Input
                id="totp-code"
                value={verifyCode}
                onChange={(e) =>
                  setVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="000000"
                className="text-center text-lg tracking-widest"
                maxLength={6}
                inputMode="numeric"
              />
            </div>

            <Button
              onClick={handleVerifyEnroll}
              disabled={verifyCode.length !== 6 || verifying}
              className="w-full max-w-[200px]"
            >
              {verifying ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="mr-1 h-4 w-4" />
              )}
              Verify & Enable
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default TwoFactorSetup;
