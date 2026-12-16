import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  getFirebaseAuth,
  signInWithGooglePopup,
  signOutFirebaseUser,
} from './firebaseApp';

export interface FirebaseAuthState {
  authReady: boolean;
  user: User | null;
  isSigningIn: boolean;
  authError: string | null;
  signIn: () => Promise<User | null>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

function formatAuthError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Se cerró la ventana de inicio de sesión antes de completar.';
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'El navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes para continuar.';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    return 'Este dominio aún no está autorizado en Firebase Auth.';
  }
  return 'No se pudo iniciar sesión con Google en Firebase.';
}

export function useFirebaseAuth(): FirebaseAuthState {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
      },
      (err) => {
        setAuthError(formatAuthError(err));
        setAuthReady(true);
      },
    );
    return unsubscribe;
  }, []);

  const signIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const signedIn = await signInWithGooglePopup();
      return signedIn;
    } catch (error) {
      setAuthError(formatAuthError(error));
      return null;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    try {
      await signOutFirebaseUser();
    } catch (error) {
      setAuthError(formatAuthError(error));
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return {
    authReady,
    user,
    isSigningIn,
    authError,
    signIn,
    signOut,
    clearAuthError,
  };
}
