import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthSessionDto, AuthenticatedMembershipDto } from '@dineflow/shared';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleAuthProvider } from '@/src/lib/firebase.ts';
import { apiRequest } from '@web/lib/api-client.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  session: AuthSessionDto | null;
  activeMembership: AuthenticatedMembershipDto | null;
  idToken: string | null;
  isLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  selectRestaurant: (restaurantId: string) => void;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSessionDto | null>(null);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncWithBackend = useCallback(async (user: User, isLoginEvent = false) => {
    const token = await user.getIdToken();
    setIdToken(token);
    const data = await apiRequest<AuthSessionDto>(
      isLoginEvent ? '/auth/session' : '/auth/me',
      {
        method: isLoginEvent ? 'POST' : 'GET',
        token,
      }
    );
    setSession(data);
    if (data.memberships.length > 0) {
      setSelectedRestaurantId((prev) =>
        prev && data.memberships.some((m) => m.restaurantId === prev)
          ? prev
          : data.memberships[0].restaurantId
      );
    } else {
      setSelectedRestaurantId(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setIdToken(null);
        setSession(null);
        setSelectedRestaurantId(null);
        setIsLoading(false);
        return;
      }

      try {
        await syncWithBackend(user, false);
      } catch (error) {
        console.error('Failed to sync auth session:', error);
        setAuthError(error instanceof Error ? error.message : 'Unable to verify session');
      } finally {
        setIsLoading(false);
      }
    });

    return () => unsubscribe();
  }, [syncWithBackend]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsLoading(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      await syncWithBackend(result.user, true);
    } catch (error) {
      console.error('Google Sign-In failed:', error);
      setAuthError(error instanceof Error ? error.message : 'Sign-in failed');
    } finally {
      setIsLoading(false);
    }
  }, [syncWithBackend]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setIdToken(null);
    setSession(null);
    setSelectedRestaurantId(null);
  }, []);

  const refreshSession = useCallback(async () => {
    if (!firebaseUser) return;
    await syncWithBackend(firebaseUser, false);
  }, [firebaseUser, syncWithBackend]);

  const activeMembership = useMemo(() => {
    if (!session?.memberships.length) return null;
    if (selectedRestaurantId) {
      return (
        session.memberships.find((m) => m.restaurantId === selectedRestaurantId) ??
        session.memberships[0]
      );
    }
    return session.memberships[0];
  }, [session, selectedRestaurantId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      session,
      activeMembership,
      idToken,
      isLoading,
      authError,
      signInWithGoogle,
      logout,
      selectRestaurant: setSelectedRestaurantId,
      refreshSession,
    }),
    [
      firebaseUser,
      session,
      activeMembership,
      idToken,
      isLoading,
      authError,
      signInWithGoogle,
      logout,
      refreshSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
