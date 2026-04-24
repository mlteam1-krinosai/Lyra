import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: "admin" | "clinic";
}

export default function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { user, userRole, loading, roleLoading } = useAuth();

  if (loading || roleLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && userRole !== requiredRole) {
    // Redirect to the appropriate dashboard if they have a role, otherwise login
    if (userRole === "admin") return <Navigate to="/admin/overview" replace />;
    if (userRole === "clinic") return <Navigate to="/chat" replace />;
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
