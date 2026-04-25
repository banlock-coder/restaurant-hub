import { Navigate } from "react-router-dom";
import { useAuth, AppRole } from "@/hooks/useAuth";

interface Props {
  children: React.ReactNode;
  roles?: AppRole[];
}

export const ProtectedRoute = ({ children, roles }: Props) => {
  const { user, roles: userRoles, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="font-display text-2xl text-primary">H-Restaurant</div>
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;

  if (roles && !roles.some((r) => userRoles.includes(r))) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
