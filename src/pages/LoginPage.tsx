import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { signIn, signUp, user, userRole, loading, roleLoading } = useAuth();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Redirect if already authenticated and role is loaded
  useEffect(() => {
    if (!loading && !roleLoading && user && userRole) {
      if (userRole === "admin") navigate("/admin/overview", { replace: true });
      else navigate("/chat", { replace: true });
    }
  }, [user, userRole, loading, roleLoading, navigate]);

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setIsLoading(false);
    if (error) {
      toast({ variant: "destructive", title: "Error", description: error.message });
    } else {
      setResetSent(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    if (mode === "signin") {
      const { error } = await signIn(email, password);
      setIsLoading(false);
      if (error) {
        toast({
          variant: "destructive",
          title: "Sign in failed",
          description: error.message === "Invalid login credentials"
            ? "Invalid email or password. Please try again."
            : error.message,
        });
      }
      // Redirect handled by useEffect above
    } else {
      if (password.length < 6) {
        setIsLoading(false);
        toast({
          variant: "destructive",
          title: "Password too short",
          description: "Password must be at least 6 characters.",
        });
        return;
      }
      const { error } = await signUp(email, password, fullName || undefined);
      setIsLoading(false);
      if (error) {
        const msg = error.message.toLowerCase().includes("already registered")
          ? "This email is already registered. Try signing in instead."
          : error.message;
        toast({ variant: "destructive", title: "Sign up failed", description: msg });
      } else {
        toast({
          title: "Account created",
          description: "Check your email to confirm your account, or sign in if email confirmation is disabled.",
        });
        setMode("signin");
      }
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left panel */}
      <div
        className="relative hidden w-1/2 min-h-screen lg:block"
        style={{
          background: "linear-gradient(to bottom right, #0B1D2C 0%, #0B1D2C 45%, #0d2832 60%, #0f343e 72%, #12424b 85%, #154D57 100%)",
        }}
      >
        <div className="absolute inset-0 opacity-10">
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `radial-gradient(circle at 25% 25%, #154D57 0%, transparent 50%),
                             radial-gradient(circle at 75% 75%, #154D57 0%, transparent 50%)`,
            }}
          />
        </div>
      </div>

      {/* Right panel */}
      <div className="flex flex-1 min-h-screen items-center justify-center bg-sidebar p-4 md:p-8">
        <div className="relative w-full max-w-md">
          {/* Logo */}
          <div className="mb-8 text-center">
            <Link
              to="/login"
              className="inline-block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded-lg"
            >
              <img
                src="/TrueNorth-logo.svg"
                alt="True North"
                className="h-24 w-auto max-w-[360px] object-contain mx-auto md:h-32 md:max-w-[440px]"
              />
            </Link>
            <p className="mt-1 font-callout text-sm font-light text-muted-foreground">
              Dental Intelligence Platform
            </p>
          </div>

          {/* Card */}
          <div className="rounded-xl bg-card p-8 shadow-2xl animate-scale-in">
            {forgotMode ? (
              <>
                <div className="mb-6 text-center">
                  <h2 className="text-xl font-semibold text-charcoal">Reset Password</h2>
                  <p className="mt-1 font-callout text-sm font-light text-muted-foreground">
                    Enter your email and we'll send a reset link.
                  </p>
                </div>

                {resetSent ? (
                  <div className="text-center space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Check your inbox for a password reset link.
                    </p>
                    <Button variant="outline" className="w-full" onClick={() => { setForgotMode(false); setResetSent(false); }}>
                      Back to Sign In
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div>
                      <Label htmlFor="resetEmail" className="text-charcoal">Email</Label>
                      <Input
                        id="resetEmail"
                        type="email"
                        placeholder="you@clinic.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="mt-1.5"
                        required
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {isLoading ? "Sending…" : "Send Reset Link"}
                    </Button>
                    <button
                      type="button"
                      onClick={() => setForgotMode(false)}
                      className="w-full text-sm text-primary hover:text-primary/80 transition-colors"
                    >
                      Back to Sign In
                    </button>
                  </form>
                )}
              </>
            ) : (
            <>
            <div className="mb-6 text-center">
              <h2 className="text-xl font-semibold text-charcoal">
                {mode === "signin" ? "Welcome back" : "Create an account"}
              </h2>
              <p className="mt-1 font-callout text-sm font-light text-muted-foreground">
                {mode === "signin"
                  ? "Run smarter insurance workflows with Lyra."
                  : "Sign up to get started with True North."}
              </p>
            </div>

            {/* Mode toggle */}
            <div className="mb-6">
              <div className="flex rounded-lg border border-border p-1">
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-all ${
                    mode === "signin"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-charcoal"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-all ${
                    mode === "signup"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-charcoal"
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div>
                  <Label htmlFor="fullName" className="text-charcoal">
                    Full Name
                  </Label>
                  <Input
                    id="fullName"
                    type="text"
                    placeholder="Your full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
              )}

              <div>
                <Label htmlFor="email" className="text-charcoal">
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@clinic.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5"
                  required
                />
              </div>

              <div>
                <Label htmlFor="password" className="text-charcoal">
                  Password
                </Label>
                <div className="relative mt-1.5">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-10"
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-charcoal"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === "signin" && (
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setForgotMode(true)}
                    className="text-sm text-primary hover:text-primary/80 transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={isLoading}
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <svg
                      className="h-4 w-4 animate-spin"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    {mode === "signin" ? "Signing in..." : "Signing up..."}
                  </span>
                ) : (
                  mode === "signin" ? "Sign in" : "Sign up"
                )}
              </Button>
            </form>

            <p className="mt-6 font-callout text-center text-xs font-light text-muted-foreground">
              By signing in, you agree to our Terms of Service and Privacy Policy.
            </p>
            </>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            © {new Date().getFullYear()} True North. HIPAA compliant.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
