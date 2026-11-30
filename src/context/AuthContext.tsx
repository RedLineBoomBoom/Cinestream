import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../services/supabase';

export interface SignUpMetadata {
  fullName?: string;
  username?: string;
  avatarType?: 'monogram' | 'emoji';
  emoji?: string;
  paletteId?: string;
  initials?: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isConfigured: boolean;
  isAuthModalOpen: boolean;
  oauthError: string | null;
  clearOAuthError: () => void;
  authMode: 'signin' | 'signup' | 'forgot' | 'update-password' | 'verify-otp' | 'confirm-email';
  authReason: string | null;
  clearAuthReason: () => void;
  openAuthModal: (
    mode?: 'signin' | 'signup' | 'forgot' | 'update-password' | 'verify-otp' | 'confirm-email',
    reason?: string | null
  ) => void;
  closeAuthModal: () => void;
  signInWithEmail: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUpWithEmail: (
    email: string,
    password: string,
    metadata?: string | SignUpMetadata
  ) => Promise<{ data?: any; error: Error | null }>;
  resendConfirmationEmail: (email: string) => Promise<{ error: Error | null }>;
  signInWithGoogle: () => Promise<{ error: Error | null }>;
  resetPasswordForEmail: (email: string) => Promise<{ error: Error | null }>;
  updateUserPassword: (password: string) => Promise<{ error: Error | null }>;
  verifyOtpForPasswordReset: (
    email: string,
    token: string,
    newPassword: string
  ) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<
    'signin' | 'signup' | 'forgot' | 'update-password' | 'verify-otp' | 'confirm-email'
  >('signin');
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [authReason, setAuthReason] = useState<string | null>(null);

  const clearOAuthError = useCallback(() => {
    setOauthError(null);
  }, []);

  const clearAuthReason = useCallback(() => {
    setAuthReason(null);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoading(false);
      return;
    }

    // Check if OAuth callback returned an error in URL (e.g. access_denied from Google, invalid secret, etc.)
    if (typeof window !== 'undefined') {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashStr = window.location.hash.startsWith('#')
          ? window.location.hash.substring(1)
          : window.location.hash;
        const hashParams = new URLSearchParams(hashStr);

        const rawErrorDesc =
          searchParams.get('error_description') ||
          hashParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error');

        if (rawErrorDesc) {
          const decoded = decodeURIComponent(rawErrorDesc.replace(/\+/g, ' '));
          console.warn('[OAuth] Callback error detected:', decoded);
          setOauthError(decoded);
          setAuthMode('signin');
          setIsAuthModalOpen(true);

          // Clean URL so refresh doesn't replay the error
          try {
            const cleanUrl = window.location.origin + window.location.pathname;
            window.history.replaceState(null, '', cleanUrl);
          } catch {}
        }
      } catch {}
    }

    // Explicitly process OAuth callback tokens (both hash fragments and query params)
    // This eliminates any race condition where React router or hash handlers wipe the token before Supabase parses it
    if (typeof window !== 'undefined') {
      try {
        const hashClean = window.location.hash.startsWith('#')
          ? window.location.hash.substring(1)
          : window.location.hash;
        const hashParams = new URLSearchParams(hashClean);
        const searchParams = new URLSearchParams(window.location.search);

        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        const code = searchParams.get('code');

        if (accessToken && refreshToken) {
          supabase.auth
            .setSession({ access_token: accessToken, refresh_token: refreshToken })
            .then(({ data, error }) => {
              if (!error && data?.session) {
                setSession(data.session);
                setUser(data.session.user);
                setIsLoading(false);
              }
            });
        } else if (code) {
          supabase.auth.exchangeCodeForSession(code).then(({ data, error }) => {
            if (!error && data?.session) {
              setSession(data.session);
              setUser(data.session.user);
              setIsLoading(false);
            }
          });
        }
      } catch (err) {
        console.warn('OAuth URL parse error:', err);
      }
    }

    // 1. Get initial session
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      setIsLoading(false);
    });

    // 2. Listen to real-time auth state changes & password recovery events
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      setIsLoading(false);

      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('update-password');
        setIsAuthModalOpen(true);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const openAuthModal = useCallback((
    mode: 'signin' | 'signup' | 'forgot' | 'update-password' | 'verify-otp' | 'confirm-email' = 'signin',
    reason?: string | null
  ) => {
    setAuthMode(mode);
    if (reason !== undefined) {
      setAuthReason(reason);
    }
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setAuthReason(null);
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error };
    } catch (err: unknown) {
      return { error: err as Error };
    }
  };

  const signUpWithEmail = async (
    email: string,
    password: string,
    metadata?: string | SignUpMetadata
  ) => {
    const meta = typeof metadata === 'string' ? { fullName: metadata } : (metadata || {});
    try {
      const redirectUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            full_name: meta.fullName,
            username: meta.username,
            avatar_type: meta.avatarType,
            emoji: meta.emoji,
            theme_palette: meta.paletteId,
            initials: meta.initials,
          },
        },
      });
      return { data, error };
    } catch (err: unknown) {
      return { data: null, error: err as Error };
    }
  };

  const resendConfirmationEmail = async (email: string) => {
    try {
      const redirectUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: redirectUrl,
        },
      });
      return { error };
    } catch (err: unknown) {
      return { error: err as Error };
    }
  };

  const signInWithGoogle = async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      return { error };
    } catch (err: unknown) {
      return { error: err as Error };
    }
  };

  const resetPasswordForEmail = async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      return { error };
    } catch (err: unknown) {
      return { error: err as Error };
    }
  };

  const updateUserPassword = async (password: string) => {
    try {
      const { error } = await supabase.auth.updateUser({ password });
      return { error };
    } catch (err: unknown) {
      return { error: err as Error };
    }
  };

  const verifyOtpForPasswordReset = async (
    email: string,
    token: string,
    newPassword: string
  ) => {
    try {
      const { data, error: otpError } = await supabase.auth.verifyOtp({
        email,
        token: token.trim(),
        type: 'recovery',
      });
      if (otpError) {
        return { error: otpError };
      }
      if (!data.session && !data.user) {
        return { error: new Error('Failed to verify OTP code.') };
      }
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      return { error: updateError };
    } catch (err: unknown) {
      return { error: err as Error };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isLoading,
        isConfigured: isSupabaseConfigured,
        isAuthModalOpen,
        oauthError,
        clearOAuthError,
        authReason,
        clearAuthReason,
        authMode,
        openAuthModal,
        closeAuthModal,
        signInWithEmail,
        signUpWithEmail,
        resendConfirmationEmail,
        signInWithGoogle,
        resetPasswordForEmail,
        updateUserPassword,
        verifyOtpForPasswordReset,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
