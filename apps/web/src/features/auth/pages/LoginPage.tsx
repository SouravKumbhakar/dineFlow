import { useNavigate } from 'react-router-dom';
import { LogOut, Shield, UtensilsCrossed } from 'lucide-react';
import { Badge } from '@web/components/ui/badge.tsx';
import { Button } from '@web/components/ui/button.tsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@web/components/ui/card.tsx';
import { useAuth } from '../context/AuthContext.tsx';

export function LoginPage() {
  const navigate = useNavigate();
  const { session, activeMembership, isLoading, authError, signInWithGoogle, logout } = useAuth();

  const role = activeMembership?.role;
  const canManageOps = role && ['OWNER', 'ADMIN', 'MANAGER'].includes(role);
  const canViewKitchen = role && ['OWNER', 'ADMIN', 'MANAGER', 'KITCHEN'].includes(role);
  const canViewWaiter = role && ['OWNER', 'ADMIN', 'MANAGER', 'WAITER', 'DELIVERY'].includes(role);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0F0B08] px-6 py-12 text-[#FAF4EA]">
      <Card className="w-full max-w-md border-white/12 bg-[#1A1410] shadow-xl">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#F28C28]/40 bg-[#261A10] text-[#F28C28]">
            <UtensilsCrossed className="h-6 w-6" />
          </div>
          <CardTitle className="text-3xl text-[#FAF4EA]">
            DineFlow Staff &amp; Partner Access
          </CardTitle>
          <CardDescription className="text-[#B8A898]">
            Sign in with Google to verify your Royal Bistro role and tenant workspace.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {authError && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {authError}
            </div>
          )}

          {!session ? (
            <Button
              className="w-full rounded-full bg-[#F28C28] text-[#140D08] hover:bg-[#F59E0B]"
              size="lg"
              disabled={isLoading}
              onClick={() => void signInWithGoogle()}
            >
              {isLoading ? 'Verifying...' : 'Continue with Google'}
            </Button>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#140F0B] p-4 text-sm">
                <p className="font-medium text-[#FAF4EA]">
                  {session.user.displayName ?? session.user.email}
                </p>
                <p className="text-xs text-[#B8A898]">{session.user.email}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {session.user.isPlatformSuperAdmin && (
                    <Badge variant="burgundy">
                      <Shield className="mr-1 h-3 w-3" />
                      SUPER_ADMIN
                    </Badge>
                  )}
                  {activeMembership ? (
                    <Badge variant="default">
                      {activeMembership.restaurantName} · {activeMembership.role}
                    </Badge>
                  ) : (
                    <Badge variant="outline">CUSTOMER</Badge>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {canManageOps && (
                  <Button
                    className="w-full rounded-full bg-[#F28C28] text-[#140D08] hover:bg-[#F59E0B]"
                    onClick={() => navigate('/manager')}
                  >
                    Open Manager Desk
                  </Button>
                )}
                {canViewKitchen && (
                  <Button
                    variant={canManageOps ? 'outline' : 'default'}
                    className={
                      canManageOps
                        ? 'flex-1 rounded-full border-white/15 bg-transparent text-[#FAF4EA]'
                        : 'w-full rounded-full bg-[#F28C28] text-[#140D08] hover:bg-[#F59E0B]'
                    }
                    onClick={() => navigate('/kitchen')}
                  >
                    Kitchen KDS
                  </Button>
                )}
                {canViewWaiter && (
                  <Button
                    variant={canManageOps || canViewKitchen ? 'outline' : 'default'}
                    className={
                      canManageOps || canViewKitchen
                        ? 'flex-1 rounded-full border-white/15 bg-transparent text-[#FAF4EA]'
                        : 'w-full rounded-full bg-[#F28C28] text-[#140D08] hover:bg-[#F59E0B]'
                    }
                    onClick={() => navigate('/waiter')}
                  >
                    Waiter Service
                  </Button>
                )}
                {canManageOps && (
                  <Button
                    variant="outline"
                    className="w-full rounded-full border-[#F28C28]/40 bg-transparent text-[#F28C28] hover:bg-[#F28C28]/10"
                    onClick={() => navigate('/admin')}
                  >
                    Admin Analytics &amp; Settings
                  </Button>
                )}
                {canManageOps && (
                  <Button
                    variant="outline"
                    className="w-full rounded-full border-white/15 bg-transparent text-[#FAF4EA]"
                    onClick={() => navigate('/admin/menu')}
                  >
                    Menu &amp; Table QR Management
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="flex-1 rounded-full border-white/15 bg-transparent text-[#FAF4EA]"
                  onClick={() => navigate('/')}
                >
                  Return Home
                </Button>
                <Button
                  variant="secondary"
                  className="rounded-full"
                  onClick={() => void logout()}
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
