import { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

interface ProtectedRouteProps {
  children: ReactNode;
  /** Restrict to admin/super_admin, or super_admin only. */
  require?: "auth" | "admin" | "super_admin" | "reseller";
}

export default function ProtectedRoute({ children, require = "auth" }: ProtectedRouteProps) {
  const { user, loading, rolesLoaded, isAdmin, isSuperAdmin, isReseller } = useAuth();
  const location = useLocation();

  if (loading || (user && !rolesLoaded)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  const allowed =
    require === "auth" ||
    (require === "admin" && isAdmin) ||
    (require === "super_admin" && isSuperAdmin) ||
    (require === "reseller" && (isReseller || isAdmin));

  if (!allowed) {
    return (
      <div className="container py-16 max-w-md mx-auto text-center">
        <div className="bg-card rounded-xl border border-border p-8 shadow-card space-y-2">
          <h1 className="text-xl font-display font-bold text-foreground">অ্যাক্সেস নেই</h1>
          <p className="text-sm text-muted-foreground">
            এই পেজ দেখার অনুমতি আপনার অ্যাকাউন্টে নেই।
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
