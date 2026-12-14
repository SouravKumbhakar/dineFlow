import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import type { UserRole } from '@dineflow/shared';
import { useAuth } from '../context/AuthContext.tsx';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  children: ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { session, activeMembership, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-muted-foreground">
        Verifying session...
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const isSuperAdminAllowed =
      allowedRoles.includes('SUPER_ADMIN') && session.user.isPlatformSuperAdmin;
    const hasTenantRole = activeMembership && allowedRoles.includes(activeMembership.role);

    if (!isSuperAdminAllowed && !hasTenantRole) {
      return (
        <div className="mx-auto max-w-lg px-6 py-20 text-center">
          <h2 className="font-serif text-3xl text-primary">Access Restricted</h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Your account does not hold the required role for this workspace.
          </p>
        </div>
      );
    }
  }

  return <>{children}</>;
}
