import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import { isAdminUser, validateAdminUsernameRestrictions } from '../utils/admin';

export interface UserColorPalette {
  id: string;
  name: string;
  gradient: string;
  border: string;
  shadow: string;
  accent: string;
}

export const PROFILE_PALETTES: UserColorPalette[] = [
  {
    id: 'nova-aurora',
    name: 'Nova Aurora',
    gradient: 'from-[#0EA5E9] to-[#4F46E5]',
    border: 'border-cyan-400/60',
    shadow: 'shadow-cyan-900/40',
    accent: '#22D3EE',
  },
  {
    id: 'netflix-crimson',
    name: 'Crimson Ruby',
    gradient: 'from-[#E50914] to-[#99060E]',
    border: 'border-[#E50914]/60',
    shadow: 'shadow-red-900/40',
    accent: '#E50914',
  },
  {
    id: 'cyber-cyan',
    name: 'Cyber Neon',
    gradient: 'from-cyan-500 to-blue-600',
    border: 'border-cyan-500/60',
    shadow: 'shadow-cyan-900/40',
    accent: '#06b6d4',
  },
  {
    id: 'galactic-violet',
    name: 'Galactic Violet',
    gradient: 'from-violet-600 to-indigo-700',
    border: 'border-violet-500/60',
    shadow: 'shadow-violet-900/40',
    accent: '#8b5cf6',
  },
  {
    id: 'emerald-dragon',
    name: 'Emerald Dragon',
    gradient: 'from-emerald-500 to-teal-700',
    border: 'border-emerald-500/60',
    shadow: 'shadow-emerald-900/40',
    accent: '#10b981',
  },
  {
    id: 'solar-amber',
    name: 'Solar Amber',
    gradient: 'from-amber-500 to-orange-600',
    border: 'border-amber-500/60',
    shadow: 'shadow-amber-900/40',
    accent: '#f59e0b',
  },
  {
    id: 'sakura-rose',
    name: 'Sakura Rose',
    gradient: 'from-rose-500 to-pink-600',
    border: 'border-rose-500/60',
    shadow: 'shadow-rose-900/40',
    accent: '#f43f5e',
  },
  {
    id: 'synthwave-fuchsia',
    name: 'Synthwave Neon',
    gradient: 'from-fuchsia-600 to-purple-800',
    border: 'border-fuchsia-500/60',
    shadow: 'shadow-fuchsia-900/40',
    accent: '#d946ef',
  },
  {
    id: 'midnight-navy',
    name: 'Midnight Navy',
    gradient: 'from-blue-600 to-slate-900',
    border: 'border-blue-500/60',
    shadow: 'shadow-blue-900/40',
    accent: '#3b82f6',
  },
  {
    id: 'sunset-blaze',
    name: 'Sunset Blaze',
    gradient: 'from-orange-500 to-red-600',
    border: 'border-orange-500/60',
    shadow: 'shadow-orange-900/40',
    accent: '#ea580c',
  },
  {
    id: 'matrix-lime',
    name: 'Matrix Lime',
    gradient: 'from-lime-500 to-emerald-700',
    border: 'border-lime-500/60',
    shadow: 'shadow-lime-900/40',
    accent: '#84cc16',
  },
];

export const PROFILE_EMOJIS = [
  '🍿', '🎬', '👑', '⚡', '🎭', '🔥', '💎', '🚀', '⭐', '🕶️', '🐺', '🦊', '🦁', '👾', '🎮', '🪐',
];

export const PROFILE_INITIALS = [
  'NX', 'CS', 'VK', 'SL', 'AP', 'MK', 'DX', 'FX', 'ZX', 'RV',
  'BX', 'TX', 'LX', 'PX', 'QX', 'KX', 'WX', 'JX', 'GX', 'HX',
];

const NAME_PREFIXES = [
  'Cine', 'Neon', 'Cyber', 'Shadow', 'Cosmic', 'Solar', 'Velox',
  'Hyper', 'Nova', 'Viper', 'Aero', 'Quantum', 'Pixel', 'Echo', 'Vortex',
];

export interface UserProfile {
  id: string;
  name: string;
  username?: string;
  usernameLastChangedAt?: number;
  initials: string;
  emoji: string;
  avatarType: 'monogram' | 'emoji';
  paletteId: string;
  createdAt: number;
}

export const USERNAME_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function checkUsernameCooldown(lastChangedAt?: number | null, isAdmin?: boolean): {
  allowed: boolean;
  daysRemaining: number;
  nextAvailableDate?: Date;
} {
  // Administrators can change their username freely anytime without 30-day cooldown
  if (isAdmin) {
    return { allowed: true, daysRemaining: 0 };
  }
  if (!lastChangedAt) {
    return { allowed: true, daysRemaining: 0 };
  }
  const elapsed = Date.now() - lastChangedAt;
  if (elapsed >= USERNAME_COOLDOWN_MS) {
    return { allowed: true, daysRemaining: 0 };
  }
  const remainingMs = USERNAME_COOLDOWN_MS - elapsed;
  const daysRemaining = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  const nextAvailableDate = new Date(lastChangedAt + USERNAME_COOLDOWN_MS);
  return {
    allowed: false,
    daysRemaining,
    nextAvailableDate,
  };
}

const STORAGE_KEY = 'cinestream_user_profile_v1';

/**
 * Default clean guest profile for unauthenticated visitors.
 * Guests do NOT have random generated names, handles, or edit permissions.
 */
export function generateGuestProfile(): UserProfile {
  return {
    id: 'guest',
    name: '',
    username: undefined,
    initials: 'CS',
    emoji: '🍿',
    avatarType: 'emoji',
    paletteId: 'nova-aurora',
    createdAt: Date.now(),
  };
}

interface UserProfileContextType {
  profile: UserProfile;
  activePalette: UserColorPalette;
  isCloudSynced: boolean;
  updateProfile: (partial: Partial<UserProfile>) => void;
  updateAccountDetails: (params: {
    name?: string;
    username?: string;
    newPassword?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  checkUsernameCooldown: (lastChangedAt?: number | null, isAdmin?: boolean) => {
    allowed: boolean;
    daysRemaining: number;
    nextAvailableDate?: Date;
  };
  randomizeProfile: () => void;
  allPalettes: UserColorPalette[];
  allEmojis: string[];
  allInitials: string[];
}

const UserProfileContext = createContext<UserProfileContextType | undefined>(undefined);

export const UserProfileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isCloudSynced, setIsCloudSynced] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          // If cached data is an old guest persona or starts with cinestream_usr_, reset to clean guest
          if (!parsed.id || parsed.id === 'guest' || parsed.id.startsWith('cinestream_usr_')) {
            return generateGuestProfile();
          }
          if (parsed.id && parsed.name) {
            if (!PROFILE_PALETTES.some((p) => p.id === parsed.paletteId)) {
              parsed.paletteId = PROFILE_PALETTES[0].id;
            }
            return parsed;
          }
        }
      }
    } catch {
      // ignore
    }

    const guest = generateGuestProfile();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(guest));
    } catch {}
    return guest;
  });

  // Cross-tab synchronization on the same device
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && parsed.id && parsed.name) {
            setProfile(parsed);
          }
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Supabase Cloud Profile Sync
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const loadCloudProfile = async (authUser: any) => {
      if (!authUser || !authUser.id) return;
      const userId = authUser.id;

      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .single();

        const cleanEmailHandle = authUser.email
          ? authUser.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '_')
          : 'member';
        const fallbackUsername = authUser.user_metadata?.username || cleanEmailHandle;

        // Helper to detect if a username handle was an accidental placeholder generated by generateUniqueProfile (e.g. "solar_captain671")
        const isGeneratedPlaceholder = (handle?: string | null): boolean => {
          if (!handle) return false;
          const lower = handle.toLowerCase();
          return NAME_PREFIXES.some((p) => lower.startsWith(p.toLowerCase() + '_'));
        };

        if (!error && data) {
          setIsCloudSynced(true);

          let resolvedUsername = data.username;
          // Auto-heal if username is missing or was set to an accidental guest generator handle without being manually set
          if (
            !resolvedUsername ||
            (!data.username_last_changed_at && isGeneratedPlaceholder(resolvedUsername))
          ) {
            resolvedUsername = fallbackUsername;
            // Update Supabase in background
            supabase
              .from('profiles')
              .update({ username: resolvedUsername, updated_at: new Date().toISOString() })
              .eq('id', userId)
              .then(({ error: patchErr }) => {
                if (patchErr) console.warn('[Profile] Failed to auto-heal username in DB:', patchErr);
              });
          }

          const rawMetadata = authUser.user_metadata || {};
          const metaAvatarType = (rawMetadata.avatar_type as 'monogram' | 'emoji') || undefined;
          const metaEmoji = rawMetadata.emoji || undefined;
          const metaPalette = rawMetadata.theme_palette || rawMetadata.paletteId || undefined;
          const metaInitials = rawMetadata.initials || undefined;

          const userFallbackName =
            rawMetadata.full_name ||
            rawMetadata.name ||
            (authUser.email ? authUser.email.split('@')[0] : 'CineStream Member');

          // Prioritize user's chosen metadata if DB had fallen back to hardcoded defaults
          const finalAvatarType =
            (data.avatar_type as 'monogram' | 'emoji') || metaAvatarType || 'emoji';
          const finalEmoji =
            (data.emoji && data.emoji !== '🍿' ? data.emoji : (metaEmoji || data.emoji || '🍿'));
          const finalPalette =
            (data.theme_palette && data.theme_palette !== 'netflix-crimson'
              ? data.theme_palette
              : (metaPalette || data.theme_palette || 'netflix-crimson'));
          const finalInitials =
            data.initials || metaInitials || userFallbackName.slice(0, 2).toUpperCase() || 'CS';

          const updated: UserProfile = {
            id: data.id,
            name: data.name || userFallbackName,
            username: resolvedUsername,
            usernameLastChangedAt: data.username_last_changed_at
              ? new Date(data.username_last_changed_at).getTime()
              : undefined,
            avatarType: finalAvatarType,
            initials: finalInitials,
            emoji: finalEmoji,
            paletteId: finalPalette,
            createdAt: data.created_at ? new Date(data.created_at).getTime() : Date.now(),
          };

          setProfile(updated);
          try {
            localStorage.setItem(`cinestream_user_profile_${userId}`, JSON.stringify(updated));
            localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
          } catch {}

          // If DB had hardcoded popcorn or crimson but user registered with custom choices, heal DB
          if (
            (metaEmoji && data.emoji === '🍿' && metaEmoji !== '🍿') ||
            (metaPalette && data.theme_palette === 'netflix-crimson' && metaPalette !== 'netflix-crimson') ||
            (metaAvatarType && data.avatar_type !== metaAvatarType)
          ) {
            supabase
              .from('profiles')
              .update({
                avatar_type: finalAvatarType,
                emoji: finalEmoji,
                theme_palette: finalPalette,
                initials: finalInitials,
                updated_at: new Date().toISOString(),
              })
              .eq('id', userId)
              .then();
          }
        } else {
          // If profile row doesn't exist yet (e.g. new user), create using metadata
          const rawMetadata = authUser.user_metadata || {};
          const metaAvatarType = (rawMetadata.avatar_type as 'monogram' | 'emoji') || 'emoji';
          const metaEmoji = rawMetadata.emoji || '🍿';
          const metaPalette = rawMetadata.theme_palette || rawMetadata.paletteId || 'netflix-crimson';

          const fullName =
            rawMetadata.full_name ||
            rawMetadata.name ||
            authUser.email?.split('@')[0] ||
            'CineStream Member';
          const defaultUsername = fallbackUsername;
          const initials =
            rawMetadata.initials ||
            fullName
              .split(' ')
              .map((n: string) => n[0])
              .join('')
              .toUpperCase()
              .slice(0, 2) ||
            'CS';

          const newProfileData: UserProfile = {
            id: userId,
            name: fullName,
            username: defaultUsername,
            usernameLastChangedAt: undefined,
            initials,
            emoji: metaEmoji,
            avatarType: metaAvatarType,
            paletteId: metaPalette,
            createdAt: Date.now(),
          };

          // Immediately reflect in UI & local persistence
          setIsCloudSynced(true);
          setProfile(newProfileData);
          try {
            localStorage.setItem(`cinestream_user_profile_${userId}`, JSON.stringify(newProfileData));
            localStorage.setItem(STORAGE_KEY, JSON.stringify(newProfileData));
          } catch {}

          // Persist to Supabase profiles table in background
          try {
            await supabase.from('profiles').upsert({
              id: userId,
              name: fullName,
              username: defaultUsername,
              avatar_type: metaAvatarType,
              emoji: metaEmoji,
              initials,
              theme_palette: metaPalette,
              updated_at: new Date().toISOString(),
            });
          } catch (dbErr) {
            console.warn('Background profile upsert error:', dbErr);
          }
        }
      } catch (err) {
        console.warn('Error loading cloud profile:', err);
        // Fallback: If user is authenticated, ensure UI shows synced state
        setIsCloudSynced(true);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadCloudProfile(session.user);
      } else {
        setIsCloudSynced(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadCloudProfile(session.user);
      } else {
        setIsCloudSynced(false);
        const freshGuest = generateGuestProfile();
        setProfile(freshGuest);
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {}
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const updateProfile = (partial: Partial<UserProfile>) => {
    // Guest accounts cannot update profile information
    if (!isCloudSynced) {
      console.warn('[Profile] Guest accounts cannot update profile information.');
      return;
    }

    setProfile((prev) => {
      const updated: UserProfile = { ...prev, ...partial };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        if (updated.id && !updated.id.startsWith('cinestream_usr_')) {
          localStorage.setItem(`cinestream_user_profile_${updated.id}`, JSON.stringify(updated));
        }
      } catch (err) {
        console.warn('Failed to save profile to localStorage:', err);
      }

      // Sync to cloud if user is logged in
      if (isSupabaseConfigured && isCloudSynced) {
        supabase.auth.getUser().then(({ data: { user } }) => {
          if (user) {
            const payload: Record<string, any> = {
              name: updated.name,
              avatar_type: updated.avatarType,
              initials: updated.initials,
              emoji: updated.emoji,
              theme_palette: updated.paletteId,
              updated_at: new Date().toISOString(),
            };
            if (updated.username !== undefined) {
              payload.username = updated.username;
            }
            if (updated.usernameLastChangedAt !== undefined) {
              payload.username_last_changed_at = updated.usernameLastChangedAt
                ? new Date(updated.usernameLastChangedAt).toISOString()
                : null;
            }

            supabase
              .from('profiles')
              .upsert({ id: user.id, ...payload }, { onConflict: 'id' })
              .then();

            // Also update auth user metadata if name or username changed
            if (partial.name || partial.username) {
              supabase.auth.updateUser({
                data: {
                  full_name: updated.name,
                  name: updated.name,
                  username: updated.username,
                },
              }).then();
            }
          }
        });
      }

      return updated;
    });
  };

  const updateAccountDetails = async (params: {
    name?: string;
    username?: string;
    newPassword?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    // Guest accounts cannot update profile information
    if (!isCloudSynced) {
      return {
        success: false,
        error: 'Akun tamu tidak dapat mengubah informasi profil. Silakan masuk atau daftar akun terlebih dahulu.',
      };
    }

    try {
      const cleanName = params.name !== undefined ? params.name.trim() : undefined;
      const cleanUsername = params.username !== undefined ? params.username.trim().toLowerCase().replace(/^@/, '') : undefined;

      // 1. Password change validation & execution
      if (params.newPassword) {
        if (params.newPassword.length < 6) {
          return { success: false, error: 'Kata sandi minimal harus 6 karakter.' };
        }
        if (!isSupabaseConfigured) {
          return { success: false, error: 'Koneksi Supabase belum terkonfigurasi.' };
        }
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          return { success: false, error: 'Silakan masuk akun terlebih dahulu untuk mengubah kata sandi.' };
        }
        const { error: passErr } = await supabase.auth.updateUser({ password: params.newPassword });
        if (passErr) {
          return { success: false, error: passErr.message || 'Gagal memperbarui kata sandi.' };
        }
      }

      // 2. Name validation
      if (cleanName !== undefined) {
        if (!cleanName || cleanName.length < 2) {
          return { success: false, error: 'Nama lengkap minimal 2 karakter.' };
        }
        if (cleanName.length > 50) {
          return { success: false, error: 'Nama lengkap maksimal 50 karakter.' };
        }
      }

      // 3. Username validation & 30-day cooldown enforcement (1x per bulan)
      let nextUsernameLastChangedAt = profile.usernameLastChangedAt;
      if (cleanUsername !== undefined && cleanUsername !== (profile.username || '').toLowerCase()) {
        if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
          return {
            success: false,
            error: 'Username hanya boleh berupa huruf kecil (a-z), angka (0-9), garis bawah (_), dan panjang 3-20 karakter.',
          };
        }

        // Check admin-only restrictions & reserved handles
        let authUser: any = null;
        if (isSupabaseConfigured) {
          try {
            const { data } = await supabase.auth.getUser();
            authUser = data?.user;
          } catch {}
        }
        const isAdmin = isAdminUser(authUser, profile as any);
        const adminCheck = validateAdminUsernameRestrictions(cleanUsername, authUser, isAdmin);
        if (!adminCheck.allowed) {
          return {
            success: false,
            error: adminCheck.message || 'Username tidak diizinkan oleh sistem.',
          };
        }

        // Enforce 30-day cooldown ONLY for regular users (Admins have unlimited bypass)
        if (!isAdmin) {
          const cooldown = checkUsernameCooldown(profile.usernameLastChangedAt);
          if (!cooldown.allowed) {
            const dateStr = cooldown.nextAvailableDate ? cooldown.nextAvailableDate.toLocaleDateString() : '';
            return {
              success: false,
              error: `Username hanya dapat diubah 1x per satu bulan (30 hari). Silakan coba lagi dalam ${cooldown.daysRemaining} hari${dateStr ? ` (${dateStr})` : ''}.`,
            };
          }
        }

        // Check if username already exists in Supabase
        if (isSupabaseConfigured) {
          try {
            const currentUserId = profile.id.startsWith('cinestream_usr_') ? null : profile.id;

            // 1. Try Supabase RPC check_username_available
            let rpcCompleted = false;
            try {
              const { data: rpcAvailable, error: rpcErr } = await supabase.rpc('check_username_available', {
                check_username: cleanUsername,
                current_user_id: currentUserId,
              });

              if (!rpcErr && typeof rpcAvailable === 'boolean') {
                rpcCompleted = true;
                if (!rpcAvailable) {
                  return { success: false, error: `Username @${cleanUsername} sudah digunakan oleh pengguna lain.` };
                }
              }
            } catch {
              // RPC fallback
            }

            // 2. Direct query fallback against profiles table
            if (!rpcCompleted) {
              const cleanVariant = cleanUsername.replace(/_/g, ' ');
              const { data: existingMatches } = await supabase
                .from('profiles')
                .select('id, username, name')
                .or(`username.ilike.${cleanUsername},name.ilike.${cleanUsername},name.ilike.%${cleanVariant}%`)
                .limit(10);

              if (Array.isArray(existingMatches) && existingMatches.length > 0) {
                const match = existingMatches.find((u) => u.id !== currentUserId);
                if (match) {
                  return { success: false, error: `Username @${cleanUsername} sudah digunakan oleh pengguna lain.` };
                }
              }
            }
          } catch {
            // ignore network issues on check
          }
        }

        nextUsernameLastChangedAt = Date.now();
      }

      // 4. Apply updates
      const updates: Partial<UserProfile> = {};
      if (cleanName !== undefined) updates.name = cleanName;
      if (cleanUsername !== undefined && cleanUsername !== profile.username) {
        updates.username = cleanUsername;
        updates.usernameLastChangedAt = nextUsernameLastChangedAt;
      }

      if (Object.keys(updates).length > 0) {
        updateProfile(updates);
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Terjadi kesalahan saat menyimpan profil.' };
    }
  };

  const randomizeProfile = () => {
    // Guest accounts cannot customize or randomize profile
    if (!isCloudSynced) {
      console.warn('[Profile] Guest accounts cannot randomize profile.');
      return;
    }

    const randomSeed = Math.floor(Math.random() * 10000);
    const palette = PROFILE_PALETTES[randomSeed % PROFILE_PALETTES.length];
    const emoji = PROFILE_EMOJIS[(randomSeed + 7) % PROFILE_EMOJIS.length];
    const initial = PROFILE_INITIALS[(randomSeed + 3) % PROFILE_INITIALS.length];
    const avatarType: 'monogram' | 'emoji' = Math.random() > 0.4 ? 'monogram' : 'emoji';

    const newProfile: UserProfile = {
      ...profile,
      paletteId: palette.id,
      emoji,
      initials: initial,
      avatarType,
    };

    setProfile(newProfile);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newProfile));
      if (newProfile.id && !newProfile.id.startsWith('cinestream_usr_')) {
        localStorage.setItem(`cinestream_user_profile_${newProfile.id}`, JSON.stringify(newProfile));
      }
    } catch {}

    if (isSupabaseConfigured && isCloudSynced) {
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (user) {
          supabase
            .from('profiles')
            .update({
              avatar_type: newProfile.avatarType,
              initials: newProfile.initials,
              emoji: newProfile.emoji,
              theme_palette: newProfile.paletteId,
              updated_at: new Date().toISOString(),
            })
            .eq('id', user.id)
            .then();
        }
      });
    }
  };

  const guestFallbackProfile: UserProfile = {
    id: 'guest',
    name: '',
    username: undefined,
    initials: 'CS',
    emoji: '🍿',
    avatarType: 'emoji',
    paletteId: 'nova-aurora',
    createdAt: Date.now(),
  };

  const effectiveProfile: UserProfile = isCloudSynced ? profile : guestFallbackProfile;

  const activePalette = isCloudSynced
    ? (PROFILE_PALETTES.find((p) => p.id === effectiveProfile.paletteId) || PROFILE_PALETTES[0])
    : PROFILE_PALETTES[0];

  return (
    <UserProfileContext.Provider
      value={{
        profile: effectiveProfile,
        activePalette,
        isCloudSynced,
        updateProfile,
        updateAccountDetails,
        checkUsernameCooldown,
        randomizeProfile,
        allPalettes: PROFILE_PALETTES,
        allEmojis: PROFILE_EMOJIS,
        allInitials: PROFILE_INITIALS,
      }}
    >
      {children}
    </UserProfileContext.Provider>
  );
};


export const useUserProfile = () => {
  const context = useContext(UserProfileContext);
  if (!context) {
    throw new Error('useUserProfile must be used within a UserProfileProvider');
  }
  return context;
};
