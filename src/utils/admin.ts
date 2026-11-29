import type { User } from '@supabase/supabase-js';
import type { UserProfile } from '../context/UserProfileContext';
import { supabase, isSupabaseConfigured } from '../services/supabase';

/**
 * Whitelist of primary administrator emails.
 * Includes project owner / developer email.
 */
export const DEFAULT_ADMIN_EMAILS: string[] = [
  'renaldy.maulana.rm@gmail.com',
];

/**
 * Special database identifier for cloud-synced global announcements.
 * Stored in Supabase so every device (Desktop, Mobile, Tablet, PWA) receives it.
 */
export const BROADCAST_MEDIA_ID = '__cinestream_broadcast_announcement__';

/**
 * Supabase Realtime broadcast channel name for instant cross-device notifications.
 */
export const BROADCAST_REALTIME_CHANNEL = 'cinestream_announcements_channel';

/**
 * SQL script needed in Supabase SQL editor to enable public cross-device announcements.
 */
export const SUPABASE_ANNOUNCEMENT_SQL = `-- =========================================================================
-- Cinestream: Skrip SQL Pengumuman Global Supabase
-- Menjadikan pengumuman dapat dibaca oleh SELURUH pengunjung (HP, Tab, PWA, PC)
-- =========================================================================

-- 1. Buat tabel announcements jika belum ada
CREATE TABLE IF NOT EXISTS public.announcements (
    id text PRIMARY KEY DEFAULT 'active_announcement',
    title text NOT NULL DEFAULT 'PENGUMUMAN',
    message text NOT NULL,
    type text NOT NULL DEFAULT 'info',
    active boolean NOT NULL DEFAULT true,
    link_text text,
    link_url text,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

-- 2. Aktifkan Row Level Security (RLS)
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- 3. Kebijakan BACA PUBLIK: Siapa pun (termasuk pengunjung HP / Tab / PWA tanpa login) BISA MEMBACA pengumuman
DROP POLICY IF EXISTS "Public can view announcements" ON public.announcements;
CREATE POLICY "Public can view announcements"
    ON public.announcements
    FOR SELECT
    TO public
    USING (true);

-- 4. Kebijakan KELOLA HANYA UNTUK ADMIN TERDAFTAR:
-- Hanya akun admin terotentikasi dengan email JWT terverifikasi yang bisa INSERT, UPDATE, DELETE
DROP POLICY IF EXISTS "Anyone can manage announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admin manage announcements" ON public.announcements;
CREATE POLICY "Admin manage announcements"
    ON public.announcements
    FOR ALL
    TO authenticated
    USING (
      (auth.jwt() ->> 'email') IN (
        'renaldy.maulana.rm@gmail.com'
      )
    )
    WITH CHECK (
      (auth.jwt() ->> 'email') IN (
        'renaldy.maulana.rm@gmail.com'
      )
    );

-- 5. Kebijakan Fallback pada tabel watchlist
DROP POLICY IF EXISTS "Public can view broadcast announcements on watchlist" ON public.watchlist;
CREATE POLICY "Public can view broadcast announcements on watchlist"
    ON public.watchlist
    FOR SELECT
    TO public
    USING (media_id = '__cinestream_broadcast_announcement__');
`;

/**
 * SQL script needed in Supabase SQL editor to ensure public profiles visibility,
 * auto-creation of profiles upon user signup, and backfilling existing auth users.
 */
export const SUPABASE_PROFILES_SETUP_SQL = `-- =========================================================================
-- Cinestream: Skrip SQL Sinkronisasi Profil Pengguna & Aturan Keamanan (RLS)
-- Menjadikan semua profil pengguna terdaftar muncul di Admin Command Center
-- =========================================================================

-- 1. Pastikan tabel public.profiles tersedia dengan struktur yang lengkap
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name text NOT NULL DEFAULT 'CineStream Member',
    username text,
    username_last_changed_at timestamptz,
    avatar_type text NOT NULL DEFAULT 'emoji',
    emoji text DEFAULT '🍿',
    initials text DEFAULT 'CS',
    theme_palette text DEFAULT 'netflix-crimson',
    updated_at timestamptz DEFAULT now()
);

-- Tambahkan kolom username jika tabel profiles sudah ada sebelumnya
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username_last_changed_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_idx ON public.profiles (LOWER(username)) WHERE username IS NOT NULL;

-- 2. Aktifkan Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. Kebijakan BACA: Izinkan SEMUA pengunjung & Admin membaca data profil pengguna
-- (Tanpa kebijakan ini, RLS bawaan Supabase hanya mengizinkan user melihat profil dirinya sendiri,
--  sehingga Admin Command Center hanya menampilkan 1 pengguna)
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Profiles are viewable by users who created them." ON public.profiles;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.profiles;

CREATE POLICY "Public profiles are viewable by everyone"
    ON public.profiles
    FOR SELECT
    TO public
    USING (true);

-- 4. Kebijakan INSERT / UPDATE: Pengguna hanya dapat memperbarui profil miliknya sendiri
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
    ON public.profiles
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = id);

-- 5. Fungsi & Trigger Otomatis: Buat profil seketika saat ada user baru mendaftar (Google / Email)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, name, username, avatar_type, emoji, initials, theme_palette, updated_at)
    VALUES (
        NEW.id,
        COALESCE(
            NEW.raw_user_meta_data->>'full_name',
            NEW.raw_user_meta_data->>'name',
            NEW.raw_user_meta_data->>'display_name',
            NEW.raw_user_meta_data->>'username',
            SPLIT_PART(NEW.email, '@', 1),
            'CineStream Member'
        ),
        LOWER(COALESCE(
            NEW.raw_user_meta_data->>'username',
            SPLIT_PART(NEW.email, '@', 1),
            'member'
        )),
        'emoji',
        '🍿',
        UPPER(SUBSTRING(COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'display_name', SPLIT_PART(NEW.email, '@', 1), 'CS') FROM 1 FOR 2)),
        'netflix-crimson',
        NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        name = COALESCE(public.profiles.name, EXCLUDED.name),
        username = COALESCE(public.profiles.username, EXCLUDED.username),
        updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. SINKRONISASI SEKARANG: Masukkan semua akun yang sudah ada di auth.users (termasuk Jaeger) ke public.profiles
INSERT INTO public.profiles (id, name, username, avatar_type, emoji, initials, theme_palette, updated_at)
SELECT 
    id,
    COALESCE(
        raw_user_meta_data->>'full_name',
        raw_user_meta_data->>'name',
        raw_user_meta_data->>'display_name',
        raw_user_meta_data->>'username',
        SPLIT_PART(email, '@', 1),
        'CineStream Member'
    ) AS name,
    LOWER(COALESCE(
        raw_user_meta_data->>'username',
        SPLIT_PART(email, '@', 1),
        'member'
    )) AS username,
    'emoji' AS avatar_type,
    '🍿' AS emoji,
    UPPER(SUBSTRING(COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', raw_user_meta_data->>'display_name', SPLIT_PART(email, '@', 1), 'CS') FROM 1 FOR 2)) AS initials,
    'netflix-crimson' AS theme_palette,
    NOW() AS updated_at
FROM auth.users
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    username = COALESCE(public.profiles.username, EXCLUDED.username),
    updated_at = NOW();

-- 7. FUNGSI CEK KETERSEDIAAN USERNAME SECARA REAL-TIME (SECURITY DEFINER)
-- Berjalan dengan izin SECURITY DEFINER sehingga pengecekan keunikan username
-- tidak pernah terblokir oleh batasan RLS antar-pengguna yang berbeda.
CREATE OR REPLACE FUNCTION public.check_username_available(
    check_username text,
    current_user_id uuid DEFAULT NULL
)
RETURNS boolean AS $$
DECLARE
    clean text := LOWER(TRIM(BOTH '@' FROM TRIM(check_username)));
    found_id uuid;
    is_requester_admin boolean := false;
BEGIN
    IF clean IS NULL OR LENGTH(clean) < 3 THEN
        RETURN false;
    END IF;

    -- Periksa apakah pemanggil adalah administrator terverifikasi
    IF current_user_id IS NOT NULL THEN
        SELECT EXISTS (
            SELECT 1 FROM auth.users
            WHERE id = current_user_id
              AND (
                  LOWER(email) IN ('renaldy.maulana.rm@gmail.com')
                  OR raw_app_meta_data->>'role' IN ('admin', 'superadmin')
              )
        ) INTO is_requester_admin;
    END IF;

    -- Aturan 1: Kata 'admin' hanya diperbolehkan untuk Administrator resmi
    IF clean LIKE '%admin%' AND NOT is_requester_admin THEN
        RETURN false;
    END IF;

    -- Aturan 2: Username Administrator ('renaldy_maulana_rm', dll) dilindungi secara permanen
    IF clean IN ('renaldy_maulana_rm', 'renaldy_maulana', 'renaldy', 'renaldymaulana', 'renaldymaulanarm') AND NOT is_requester_admin THEN
        RETURN false;
    END IF;

    -- Aturan 3: Periksa apakah username atau nama identik/mirip sudah terdaftar oleh pengguna lain
    SELECT id INTO found_id
    FROM public.profiles
    WHERE (
        LOWER(username) = clean 
        OR LOWER(REPLACE(name, ' ', '_')) = clean
        OR LOWER(REPLACE(name, ' ', '')) = clean
    )
    AND (current_user_id IS NULL OR id != current_user_id)
    LIMIT 1;

    -- Kembalikan TRUE jika masih tersedia, FALSE jika sudah dipakai
    RETURN found_id IS NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Berikan izin eksekusi kepada anon dan authenticated pengguna
GRANT EXECUTE ON FUNCTION public.check_username_available(text, uuid) TO anon, authenticated, public;
`;

/**
 * Retrieves the list of all registered admin emails, combining hardcoded defaults
 * and any emails provided in the environment variable `VITE_ADMIN_EMAILS`.
 */
export function getAdminEmails(): string[] {
  const envEmailsRaw = import.meta.env.VITE_ADMIN_EMAILS;
  const envEmails = typeof envEmailsRaw === 'string'
    ? envEmailsRaw.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
    : [];

  const combined = new Set([
    ...DEFAULT_ADMIN_EMAILS.map((e) => e.trim().toLowerCase()),
    ...envEmails,
  ]);

  return Array.from(combined);
}

/**
 * Checks if a given user/profile has administrator privileges.
 * 
 * SECURITY HARDENED:
 * Requires an active, authenticated Supabase session (`user != null` with valid `email`).
 * Never trusts unauthenticated client-side localStorage properties to prevent privilege escalation.
 */
export function isAdminUser(
  user: User | { email?: string | null; app_metadata?: Record<string, any> } | null | undefined,
  _profile?: (UserProfile & { role?: string; is_admin?: boolean }) | null | undefined
): boolean {
  if (!user || !user.email) return false;

  const userEmail = user.email.trim().toLowerCase();
  const adminEmails = getAdminEmails();

  // 1. Verify user email against administrator whitelist
  if (adminEmails.includes(userEmail)) {
    return true;
  }

  // 2. Verify server-signed Supabase auth token metadata
  const appRole = (user as User)?.app_metadata?.role;
  if (appRole === 'admin' || appRole === 'superadmin') {
    return true;
  }

  return false;
}

/**
 * Returns a list of handles and name variants permanently reserved for Cinestream administrators.
 */
export function getAdminReservedHandles(): string[] {
  const adminEmails = getAdminEmails();
  const reserved = new Set<string>();

  for (const email of adminEmails) {
    const prefix = email.split('@')[0].toLowerCase();
    // 'renaldy.maulana.rm' -> 'renaldy_maulana_rm'
    const handleWithUnderscore = prefix.replace(/[^a-z0-9_]/g, '_');
    reserved.add(handleWithUnderscore);

    // 'renaldy.maulana.rm' -> 'renaldymaulanarm'
    const handleClean = prefix.replace(/[^a-z0-9]/g, '');
    reserved.add(handleClean);

    // Common abbreviations and partials
    const parts = prefix.split(/[._-]/).filter(Boolean);
    if (parts.length > 0) {
      reserved.add(parts[0]); // 'renaldy'
      if (parts.length >= 2) {
        reserved.add(`${parts[0]}_${parts[1]}`); // 'renaldy_maulana'
        reserved.add(`${parts[0]}${parts[1]}`); // 'renaldymaulana'
      }
    }
  }

  // Explicit hardcoded owner protection
  reserved.add('renaldy_maulana_rm');
  reserved.add('renaldy_maulana');
  reserved.add('renaldy');
  reserved.add('renaldymaulana');
  reserved.add('renaldymaulanarm');

  return Array.from(reserved);
}

/**
 * Validates candidate username against administrator-only keywords ('admin')
 * and admin-reserved handles.
 */
export function validateAdminUsernameRestrictions(
  candidateUsername: string,
  currentUser: User | { email?: string | null; id?: string } | null | undefined,
  isAdmin: boolean
): { allowed: boolean; reason?: 'admin_keyword' | 'admin_reserved'; message?: string } {
  const clean = candidateUsername.trim().toLowerCase().replace(/^@/, '');
  if (!clean) return { allowed: true };

  // Rule 1: 'admin' keyword restriction:
  // Only verified administrators may have 'admin' in their username
  if (clean.includes('admin') && !isAdmin) {
    return {
      allowed: false,
      reason: 'admin_keyword',
      message: 'Username yang mengandung kata "admin" hanya dapat digunakan oleh Administrator resmi Cinestream. Pengguna biasa tidak diperkenankan menggunakan kata "admin".',
    };
  }

  // Rule 2: Admin-reserved handles:
  // If candidate matches an admin identity, verify if current user is that admin
  const reservedHandles = getAdminReservedHandles();
  if (reservedHandles.includes(clean)) {
    const userEmail = currentUser?.email?.toLowerCase().trim();
    const adminEmails = getAdminEmails();
    const isOwnerOfAdminHandle = userEmail && adminEmails.includes(userEmail);

    if (!isOwnerOfAdminHandle) {
      return {
        allowed: false,
        reason: 'admin_reserved',
        message: `Username @${clean} sudah digunakan oleh Administrator Cinestream. Silakan pilih username yang berbeda.`,
      };
    }
  }

  return { allowed: true };
}

export interface BroadcastAnnouncement {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'alert' | 'success';
  active: boolean;
  createdAt: string;
  linkText?: string;
  linkUrl?: string;
}

export const BROADCAST_STORAGE_KEY = 'cinestream_broadcast_announcement_v1';

/**
 * Fast local read (cache) for instant zero-latency rendering.
 */
export function getActiveAnnouncement(): BroadcastAnnouncement | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(BROADCAST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.active && parsed.message) {
      return parsed as BroadcastAnnouncement;
    }
  } catch {
    // ignore
  }
  return null;
}

// Global Supabase Realtime channel instance
let announcementChannel: ReturnType<typeof supabase.channel> | null = null;

/**
 * Gets or initializes the Supabase Realtime channel for instant cross-device broadcast.
 */
export function getAnnouncementChannel() {
  if (!isSupabaseConfigured) return null;
  if (!announcementChannel) {
    announcementChannel = supabase.channel(BROADCAST_REALTIME_CHANNEL, {
      config: {
        broadcast: { ack: false, self: true },
      },
    });
    announcementChannel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        console.log('[Broadcast] Supabase Realtime channel subscribed successfully.');
      }
    });
  }
  return announcementChannel;
}

/**
 * Broadcasts an announcement update in real-time to all connected devices.
 */
export function broadcastAnnouncementRealtime(announcement: BroadcastAnnouncement | null) {
  try {
    const ch = getAnnouncementChannel();
    if (ch) {
      ch.send({
        type: 'broadcast',
        event: 'announcement_sync',
        payload: announcement,
      });
    }
  } catch (err) {
    console.warn('[Broadcast] Realtime broadcast error:', err);
  }
}

/**
 * Fetches the active broadcast announcement from Supabase cloud.
 * Queries the dedicated 'announcements' table first, falling back to 'watchlist',
 * ensuring all mobile devices, tablets, desktop browsers, and PWAs see the announcement.
 */
export async function fetchActiveAnnouncementFromCloud(): Promise<BroadcastAnnouncement | null> {
  if (!isSupabaseConfigured) {
    return getActiveAnnouncement();
  }

  // 1. Primary: Dedicated public 'announcements' table
  try {
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .eq('id', 'active_announcement')
      .maybeSingle();

    if (!error && data) {
      if (data.active && data.message && data.message.trim()) {
        const parsed: BroadcastAnnouncement = {
          id: data.id || 'active_announcement',
          title: data.title || 'PENGUMUMAN',
          message: data.message.trim(),
          type: (data.type as any) || 'info',
          active: true,
          createdAt: data.updated_at || data.created_at || new Date().toISOString(),
          linkText: data.link_text || undefined,
          linkUrl: data.link_url || undefined,
        };

        // Cache locally for fast future loads
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(BROADCAST_STORAGE_KEY, JSON.stringify(parsed));
          } catch {}
        }
        return parsed;
      } else {
        // Explicitly deactivated
        if (typeof window !== 'undefined') {
          try {
            localStorage.removeItem(BROADCAST_STORAGE_KEY);
          } catch {}
        }
        return null;
      }
    }
  } catch {
    // ignore, fall back to watchlist
  }

  // 2. Fallback: 'watchlist' table with broadcast media_id
  try {
    const { data, error } = await supabase
      .from('watchlist')
      .select('*')
      .eq('media_id', BROADCAST_MEDIA_ID)
      .order('created_at', { ascending: false })
      .limit(1);

    if (!error && data && data.length > 0) {
      const row = data[0];
      const isActive = row.year === '1' || row.year === 'true';
      if (isActive && row.synopsis && row.synopsis.trim()) {
        const parsed: BroadcastAnnouncement = {
          id: String(row.id || row.created_at || 'broadcast_cloud'),
          title: row.title || 'PENGUMUMAN',
          message: row.synopsis.trim(),
          type: (row.genre as any) || (row.media_type as any) || 'info',
          active: true,
          createdAt: row.created_at || new Date().toISOString(),
          linkText: row.backdrop || undefined,
          linkUrl: row.poster || undefined,
        };

        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(BROADCAST_STORAGE_KEY, JSON.stringify(parsed));
          } catch {}
        }
        return parsed;
      } else {
        if (typeof window !== 'undefined') {
          try {
            localStorage.removeItem(BROADCAST_STORAGE_KEY);
          } catch {}
        }
        return null;
      }
    }
  } catch (err) {
    console.warn('[Broadcast] Error fetching cloud announcement fallback:', err);
  }

  // 3. Keep local cache if cloud returned no definitive row
  return getActiveAnnouncement();
}

/**
 * Saves and broadcasts announcement globally across all devices via Supabase cloud
 * and WebSocket realtime channel.
 */
export async function saveAnnouncement(
  announcement: BroadcastAnnouncement | null,
  userId?: string
): Promise<{ success: boolean; cloudSynced: boolean; error?: string }> {
  // 1. Update local storage & dispatch local event
  if (typeof window !== 'undefined') {
    try {
      if (announcement) {
        localStorage.setItem(BROADCAST_STORAGE_KEY, JSON.stringify(announcement));
        window.dispatchEvent(new CustomEvent('cinestream_announcement_updated', { detail: announcement }));
      } else {
        localStorage.removeItem(BROADCAST_STORAGE_KEY);
        window.dispatchEvent(new CustomEvent('cinestream_announcement_updated', { detail: null }));
      }
    } catch (err) {
      console.error('Failed to save announcement to localStorage:', err);
    }
  }

  // 2. Realtime WebSocket Push (instantly received by all connected devices)
  broadcastAnnouncementRealtime(announcement);

  let cloudSynced = false;
  let cloudError: string | undefined;

  // 3. Cloud Sync to Supabase
  if (isSupabaseConfigured) {
    // A. Dedicated 'announcements' table (public readable)
    try {
      if (announcement && announcement.active && announcement.message.trim()) {
        const { error: annError } = await supabase.from('announcements').upsert({
          id: 'active_announcement',
          title: announcement.title || 'PENGUMUMAN',
          message: announcement.message.trim(),
          type: announcement.type || 'info',
          active: true,
          link_text: announcement.linkText || '',
          link_url: announcement.linkUrl || '',
          updated_at: new Date().toISOString(),
        });

        if (!annError) {
          cloudSynced = true;
        } else {
          cloudError = annError.message;
        }
      } else {
        // Deactivate
        const { error: annError } = await supabase.from('announcements').upsert({
          id: 'active_announcement',
          title: '',
          message: '',
          type: 'info',
          active: false,
          updated_at: new Date().toISOString(),
        });

        if (!annError) {
          cloudSynced = true;
        } else {
          cloudError = annError.message;
        }
      }
    } catch (err: any) {
      cloudError = err?.message || String(err);
    }

    // B. Watchlist fallback sync (if user is authenticated)
    if (userId) {
      try {
        if (announcement && announcement.active && announcement.message.trim()) {
          await supabase.from('watchlist').upsert(
            {
              user_id: userId,
              media_id: BROADCAST_MEDIA_ID,
              title: announcement.title || 'PENGUMUMAN',
              synopsis: announcement.message.trim(),
              media_type: 'movie', // Safe enum
              genre: announcement.type || 'info', // Store type in genre
              poster: announcement.linkUrl || '',
              backdrop: announcement.linkText || '',
              year: announcement.active ? '1' : '0',
              rating: 9.9, // Safe numeric
            },
            { onConflict: 'user_id,media_id' }
          );
        } else {
          await supabase
            .from('watchlist')
            .delete()
            .match({ user_id: userId, media_id: BROADCAST_MEDIA_ID });
        }
      } catch (err) {
        console.warn('[Broadcast] Watchlist fallback sync notice:', err);
      }
    }
  }

  return { success: true, cloudSynced, error: cloudError };
}

export interface CloudSyncDiagnostic {
  isConfigured: boolean;
  canReadAnnouncements: boolean;
  canReadWatchlist: boolean;
  realtimeReady: boolean;
  hasActiveCloudAnnouncement: boolean;
  error?: string;
}

/**
 * Diagnostic tool to check whether Supabase is configured and whether public visitors
 * on mobile/tablet/PWA can read announcements from cloud tables.
 */
export async function checkCloudAnnouncementStatus(): Promise<CloudSyncDiagnostic> {
  if (!isSupabaseConfigured) {
    return {
      isConfigured: false,
      canReadAnnouncements: false,
      canReadWatchlist: false,
      realtimeReady: false,
      hasActiveCloudAnnouncement: false,
      error: 'Supabase URL / Key is not configured',
    };
  }

  let canReadAnnouncements = false;
  let canReadWatchlist = false;
  let hasActiveCloudAnnouncement = false;
  let detectedError: string | undefined;

  // 1. Check announcements table
  try {
    const { data, error } = await supabase.from('announcements').select('id, active').limit(1);
    if (!error) {
      canReadAnnouncements = true;
      if (data && data.length > 0 && data[0].active) {
        hasActiveCloudAnnouncement = true;
      }
    } else {
      detectedError = error.message;
    }
  } catch (err: any) {
    detectedError = err?.message;
  }

  // 2. Check watchlist table
  try {
    const { data, error } = await supabase
      .from('watchlist')
      .select('media_id, year')
      .eq('media_id', BROADCAST_MEDIA_ID)
      .limit(1);
    if (!error) {
      canReadWatchlist = true;
      if (data && data.length > 0 && (data[0].year === '1' || data[0].year === 'true')) {
        hasActiveCloudAnnouncement = true;
      }
    }
  } catch {}

  return {
    isConfigured: true,
    canReadAnnouncements,
    canReadWatchlist,
    realtimeReady: Boolean(getAnnouncementChannel()),
    hasActiveCloudAnnouncement,
    error: detectedError,
  };
}
