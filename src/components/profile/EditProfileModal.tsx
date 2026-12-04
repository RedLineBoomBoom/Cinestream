import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  User,
  AtSign,
  KeyRound,
  Eye,
  EyeOff,
  Check,
  AlertCircle,
  CheckCircle2,
  Lock,
  Unlock,
  Shield,
  Loader2,
  Calendar,
  Sparkles,
  Globe,
  Copy,
  ShieldCheck,
} from 'lucide-react';
import { useUserProfile } from '../../context/UserProfileContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useSound } from '../../context/SoundContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { isAdminUser, validateAdminUsernameRestrictions } from '../../utils/admin';
import { supabase, isSupabaseConfigured } from '../../services/supabase';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose }) => {
  useBodyScrollLock(isOpen);

  const { profile, activePalette, updateAccountDetails, checkUsernameCooldown } = useUserProfile();
  const { user, openAuthModal } = useAuth();
  const { language } = useLanguage();
  const { playClick, playSuccess, playHover } = useSound();

  const isAdmin = isAdminUser(user, profile as any);

  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');
  const [name, setName] = useState(profile.name || '');
  const [username, setUsername] = useState(profile.username || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Real-time username availability validation states
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'current' | 'available' | 'taken' | 'forbidden' | 'invalid'
  >('idle');
  const [usernameFeedback, setUsernameFeedback] = useState<string | null>(null);

  // Calculate username cooldown (Admins have unlimited bypass)
  const cooldown = checkUsernameCooldown(profile.usernameLastChangedAt, isAdmin);
  const isUsernameLocked = !isAdmin && !cooldown.allowed;

  // Detect OAuth Google Provider
  const isGoogleUser = Boolean(
    user?.app_metadata?.provider === 'google' ||
    (user?.app_metadata?.providers && Array.isArray(user.app_metadata.providers) && user.app_metadata.providers.includes('google'))
  );

  // Sync state whenever modal opens or profile changes
  useEffect(() => {
    if (isOpen) {
      setName(profile.name || '');
      setUsername(profile.username || '');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMessage(null);
      setSuccessMessage(null);
      setUsernameStatus('current');
      setUsernameFeedback(null);
    }
  }, [isOpen, profile]);

  const currentCleanHandle = (profile.username || '').trim().toLowerCase().replace(/^@/, '');
  const cleanHandle = (username || 'user').trim().toLowerCase().replace(/^@/, '');
  const isUsernameModified = cleanHandle !== currentCleanHandle;

  // Real-time debounced username availability check
  useEffect(() => {
    if (!isOpen) return;

    // If cooldown is active, username is locked
    if (isUsernameLocked) {
      setUsernameStatus('idle');
      setUsernameFeedback(null);
      return;
    }

    // Unchanged handle
    if (!isUsernameModified) {
      setUsernameStatus('current');
      setUsernameFeedback(null);
      return;
    }

    // Too short
    if (!cleanHandle || cleanHandle.length < 3) {
      setUsernameStatus('invalid');
      setUsernameFeedback(
        language === 'en'
          ? 'Username must be at least 3 characters.'
          : 'Username minimal harus 3 karakter.'
      );
      return;
    }

    // Regex check: lowercase alphanumeric and underscore
    if (!/^[a-z0-9_]{3,20}$/.test(cleanHandle)) {
      setUsernameStatus('invalid');
      setUsernameFeedback(
        language === 'en'
          ? 'Username can only contain lowercase letters (a-z), numbers (0-9), and underscores (_).'
          : 'Username hanya boleh terdiri dari huruf kecil (a-z), angka (0-9), dan garis bawah (_).'
      );
      return;
    }

    // 1. Strict Administrator & Keyword Restrictions Check (Instant, 0ms lag)
    const adminCheck = validateAdminUsernameRestrictions(cleanHandle, user, isAdmin);
    if (!adminCheck.allowed) {
      if (adminCheck.reason === 'admin_keyword') {
        setUsernameStatus('forbidden');
      } else {
        setUsernameStatus('taken');
      }
      setUsernameFeedback(adminCheck.message || 'Username tidak diizinkan.');
      return;
    }

    // Reserved system handles
    const RESERVED_HANDLES = [
      'administrator',
      'cinestream',
      'system',
      'root',
      'official',
      'support',
      'help',
      'api',
      'auth',
      'moderator',
      'staff',
      'null',
      'undefined',
    ];
    if (RESERVED_HANDLES.includes(cleanHandle)) {
      setUsernameStatus('taken');
      setUsernameFeedback(
        language === 'en'
          ? `The handle @${cleanHandle} is reserved for system use.`
          : `Username @${cleanHandle} dicadangkan untuk sistem. Silakan pilih username lain.`
      );
      return;
    }

    // Begin debounced lookup
    setUsernameStatus('checking');
    setUsernameFeedback(null);

    const timer = setTimeout(async () => {
      try {
        let isAvailable = true;
        const currentUserId = user?.id || (profile.id.startsWith('cinestream_usr_') ? null : profile.id);

        if (isSupabaseConfigured) {
          // 1. Try Supabase RPC check_username_available
          let rpcCompleted = false;
          try {
            const { data: rpcAvailable, error: rpcErr } = await supabase.rpc('check_username_available', {
              check_username: cleanHandle,
              current_user_id: currentUserId,
            });

            if (!rpcErr && typeof rpcAvailable === 'boolean') {
              rpcCompleted = true;
              isAvailable = rpcAvailable;
            }
          } catch {
            // RPC fallback to direct query
          }

          // 2. Direct query fallback or double-verification
          if (!rpcCompleted || isAvailable) {
            try {
              const cleanVariant = cleanHandle.replace(/_/g, ' ');
              const { data: matches, error: qErr } = await supabase
                .from('profiles')
                .select('id, username, name')
                .or(`username.ilike.${cleanHandle},name.ilike.${cleanHandle},name.ilike.%${cleanVariant}%`)
                .limit(10);

              if (!qErr && Array.isArray(matches) && matches.length > 0) {
                const otherUserMatch = matches.find((m) => m.id !== currentUserId);
                if (otherUserMatch) {
                  isAvailable = false;
                }
              }
            } catch {
              // Ignore network issue in fallback
            }
          }
        }

        if (!isAvailable) {
          setUsernameStatus('taken');
          setUsernameFeedback(
            language === 'en'
              ? `Username @${cleanHandle} is already used by another user. Please choose a different handle.`
              : `Username @${cleanHandle} sudah digunakan oleh user lain. Silakan pilih username yang berbeda.`
          );
        } else {
          setUsernameStatus('available');
          setUsernameFeedback(null);
        }
      } catch {
        setUsernameStatus('available');
        setUsernameFeedback(null);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [cleanHandle, isUsernameModified, isUsernameLocked, isOpen, language, user, profile.id, isAdmin]);

  // Real-time password strength calculation
  const passwordStrength = useMemo(() => {
    if (!newPassword) return { score: 0, label: '', color: 'bg-white/10' };
    let score = 0;
    if (newPassword.length >= 6) score += 1;
    if (newPassword.length >= 9) score += 1;
    if (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword)) score += 1;
    if (/[0-9]/.test(newPassword) && /[^A-Za-z0-9]/.test(newPassword)) score += 1;

    switch (score) {
      case 1:
        return { score: 1, label: language === 'en' ? 'Weak' : 'Lemah', color: 'bg-red-500' };
      case 2:
        return { score: 2, label: language === 'en' ? 'Moderate' : 'Sedang', color: 'bg-amber-500' };
      case 3:
        return { score: 3, label: language === 'en' ? 'Good' : 'Kuat', color: 'bg-blue-500' };
      case 4:
        return { score: 4, label: language === 'en' ? 'Very Strong' : 'Sangat Kuat', color: 'bg-emerald-500' };
      default:
        return { score: 0, label: language === 'en' ? 'Too Short' : 'Terlalu Pendek', color: 'bg-slate-600' };
    }
  }, [newPassword, language]);

  if (!isOpen) return null;

  const publicProfileUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://cinestream-nova.vercel.app'}/@${cleanHandle}`;
  const isSaveDisabled =
    isSaving ||
    (isUsernameModified &&
      (usernameStatus === 'taken' ||
        usernameStatus === 'forbidden' ||
        usernameStatus === 'invalid' ||
        usernameStatus === 'checking'));

  const handleCopyPublicUrl = () => {
    playClick();
    navigator.clipboard.writeText(publicProfileUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanName = name.trim();
    const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');

    // 1. Validation Name
    if (!cleanName || cleanName.length < 2) {
      setErrorMessage(language === 'en' ? 'Full name must be at least 2 characters.' : 'Nama lengkap minimal 2 karakter.');
      return;
    }

    // 2. Validation Password (if entered)
    if (newPassword) {
      if (!user) {
        setErrorMessage(language === 'en' ? 'You must be signed in to set or change your password.' : 'Anda harus masuk akun terlebih dahulu untuk mengatur kata sandi.');
        return;
      }
      if (newPassword.length < 6) {
        setErrorMessage(language === 'en' ? 'New password must be at least 6 characters.' : 'Kata sandi baru minimal 6 karakter.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMessage(language === 'en' ? 'Password confirmation does not match.' : 'Konfirmasi kata sandi tidak cocok.');
        return;
      }
    }

    // 3. Validation Username
    if (isUsernameModified) {
      if (isUsernameLocked) {
        const nextDate = cooldown.nextAvailableDate ? cooldown.nextAvailableDate.toLocaleDateString() : '';
        setErrorMessage(
          language === 'en'
            ? `Username can only be changed once per month (30 days). Next available in ${cooldown.daysRemaining} days (${nextDate}).`
            : `Username hanya dapat diubah 1x per satu bulan (30 hari). Anda dapat mengubahnya kembali dalam ${cooldown.daysRemaining} hari (${nextDate}).`
        );
        return;
      }
      // Strict admin keyword & reserved identity validation
      const adminCheck = validateAdminUsernameRestrictions(cleanUsername, user, isAdmin);
      if (!adminCheck.allowed) {
        setErrorMessage(adminCheck.message || 'Username tidak diizinkan oleh sistem.');
        return;
      }

      if (usernameStatus === 'taken' || usernameStatus === 'forbidden') {
        setErrorMessage(
          usernameFeedback ||
            (language === 'en'
              ? `Username @${cleanUsername} is unavailable. Please choose a different handle.`
              : `Username @${cleanUsername} tidak dapat digunakan. Silakan pilih username yang berbeda.`)
        );
        return;
      }
      if (usernameStatus === 'checking') {
        setErrorMessage(
          language === 'en'
            ? 'Verifying username availability, please wait a moment...'
            : 'Sedang memeriksa ketersediaan username, harap tunggu sebentar...'
        );
        return;
      }
      if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
        setErrorMessage(
          language === 'en'
            ? 'Username can only contain lowercase letters (a-z), numbers (0-9), underscores (_), and be 3-20 characters long.'
            : 'Username hanya boleh terdiri dari huruf kecil (a-z), angka (0-9), garis bawah (_), dan panjang 3-20 karakter.'
        );
        return;
      }
    }

    setIsSaving(true);
    playClick();

    try {
      const res = await updateAccountDetails({
        name: cleanName,
        username: cleanUsername,
        newPassword: newPassword || undefined,
      });

      if (!res.success) {
        setErrorMessage(res.error || (language === 'en' ? 'Failed to update profile.' : 'Gagal memperbarui profil.'));
      } else {
        playSuccess();
        setSuccessMessage(
          newPassword
            ? (language === 'en' ? 'Profile and credentials updated successfully!' : 'Profil dan kata sandi berhasil diperbarui!')
            : (language === 'en' ? 'Profile identity updated successfully!' : 'Identitas profil berhasil diperbarui!')
        );
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          onClose();
        }, 1200);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || (language === 'en' ? 'An unexpected error occurred.' : 'Terjadi kesalahan sistem.'));
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  if (!user) {
    const lockedGuestContent = (
      <div
        className="fixed inset-0 z-[10005] flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200 select-none"
        onClick={onClose}
      >
        <div
          className="relative w-full max-w-[420px] rounded-[28px] bg-gradient-to-b from-[#131318] via-[#0E0E12] to-[#0A0A0D] border border-white/15 p-6 shadow-2xl text-center space-y-4 ring-1 ring-white/10"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-14 h-14 rounded-2xl bg-red-600/20 border border-red-500/30 flex items-center justify-center mx-auto text-red-400">
            <Lock className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white mb-1">
              {language === 'en' ? 'Sign In Required' : 'Masuk Akun Diperlukan'}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {language === 'en'
                ? 'Guest accounts cannot edit profile information or set a custom handle. Please sign in or register to create your custom profile.'
                : 'Akun tamu tidak dapat mengubah informasi profil atau membuat username. Silakan masuk atau daftar akun terlebih dahulu.'}
            </p>
          </div>
          <div className="flex gap-2 pt-2">
            <button
              onClick={() => {
                playClick();
                onClose();
              }}
              className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-all cursor-pointer"
            >
              {language === 'en' ? 'Close' : 'Tutup'}
            </button>
            <button
              onClick={() => {
                playClick();
                onClose();
                openAuthModal('signup');
              }}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-xs font-bold text-white transition-all shadow-lg shadow-red-900/40 cursor-pointer"
            >
              {language === 'en' ? 'Sign In / Register' : 'Masuk / Daftar'}
            </button>
          </div>
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(lockedGuestContent, document.body) : null;
  }

  const modalContent = (
    <div
      className="fixed inset-0 z-[10005] flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          playClick();
          onClose();
        }
      }}
    >
      {/* Executive Obsidian Card */}
      <div
        className="relative w-full max-w-[540px] max-h-[92vh] rounded-[28px] bg-gradient-to-b from-[#131318] via-[#0E0E12] to-[#0A0A0D] border border-white/15 shadow-[0_25px_70px_rgba(0,0,0,0.85)] text-slate-100 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 select-text ring-1 ring-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle Ambient Crimson Glow */}
        <div className="absolute top-0 right-1/4 w-72 h-36 bg-red-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 left-10 w-48 h-48 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />

        {/* --- LUXURY HEADER --- */}
        <div className="relative z-10 px-6 pt-6 pb-4 border-b border-white/[0.08] bg-white/[0.01] shrink-0">
          <div className="flex items-center justify-between gap-4">
            {/* Live Profile Visual + Identity */}
            <div className="flex items-center gap-3.5 min-w-0">
              {/* Elevated Dual-Ring Avatar Badge */}
              <div
                className={`w-13 h-13 rounded-2xl bg-gradient-to-br ${activePalette.gradient} p-0.5 ring-2 ring-white/15 shadow-xl shadow-black/60 flex items-center justify-center shrink-0 select-none`}
              >
                <div className="w-full h-full rounded-[14px] bg-black/30 backdrop-blur-sm flex items-center justify-center text-white">
                  {profile.avatarType === 'monogram' ? (
                    <span className="font-display font-black text-lg tracking-wider drop-shadow-md">
                      {profile.initials || 'CS'}
                    </span>
                  ) : (
                    <span className="text-2xl filter drop-shadow-md">
                      {profile.emoji || '🍿'}
                    </span>
                  )}
                </div>
              </div>

              {/* Title & Live Status */}
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-[0.15em] text-red-500 bg-red-500/10 px-2 py-0.5 rounded-full border border-red-500/20">
                    Account Suite
                  </span>
                  {isAdmin ? (
                    <span className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-full border border-amber-500/30">
                      <Shield className="w-3 h-3 text-amber-400" />
                      Admin
                    </span>
                  ) : user ? (
                    <span className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                      <ShieldCheck className="w-3 h-3 text-emerald-400" />
                      Verified
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded-full border border-white/10">
                      Guest
                    </span>
                  )}
                </div>

                <h2 className="text-base sm:text-lg font-bold text-white tracking-wide truncate max-w-[280px]">
                  {language === 'en' ? 'Edit Profile & Security' : 'Edit Profil & Keamanan Akun'}
                </h2>
              </div>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={() => {
                playClick();
                onClose();
              }}
              disabled={isSaving}
              className="p-2 rounded-full bg-white/[0.05] hover:bg-white/[0.12] text-slate-400 hover:text-white transition-all cursor-pointer border border-white/10 shrink-0 shadow-sm disabled:opacity-50"
              title={language === 'en' ? 'Close' : 'Tutup'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Luxury Segmented Tab Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 mt-4 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                playClick();
                setActiveTab('profile');
              }}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg transition-all cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-gradient-to-r from-red-600/30 via-red-600/20 to-transparent text-white font-bold border border-red-500/30 shadow-md shadow-red-950/40'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              <User className="w-3.5 h-3.5 text-red-400" />
              <span>{language === 'en' ? 'Public Identity' : 'Identitas Profil'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playClick();
                setActiveTab('security');
              }}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg transition-all cursor-pointer ${
                activeTab === 'security'
                  ? 'bg-gradient-to-r from-red-600/30 via-red-600/20 to-transparent text-white font-bold border border-red-500/30 shadow-md shadow-red-950/40'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span>{language === 'en' ? 'Security & Password' : 'Keamanan & Sandi'}</span>
            </button>
          </div>
        </div>

        {/* --- FORM CONTENT BODY --- */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-5">
          {/* Status Alerts */}
          {errorMessage && (
            <div className="p-4 rounded-2xl bg-red-950/50 border border-red-500/50 text-red-200 text-xs flex items-start gap-3 animate-in fade-in shadow-lg shadow-red-950/30">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed font-medium">{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div className="p-4 rounded-2xl bg-emerald-950/50 border border-emerald-500/50 text-emerald-200 text-xs flex items-start gap-3 animate-in fade-in shadow-lg shadow-emerald-950/30">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed font-medium">{successMessage}</div>
            </div>
          )}

          {/* TAB 1: PUBLIC IDENTITY */}
          {activeTab === 'profile' && (
            <div className="space-y-5 animate-in fade-in duration-200">
              {/* Field 1: Full Name / Display Name */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.08] hover:border-white/15 transition-all space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-red-400" />
                    <span>{language === 'en' ? 'Display Name' : 'Nama Tampilan Publik'}</span>
                  </label>
                  <span className="text-[10px] font-mono text-slate-500">
                    {name.length}/50
                  </span>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={50}
                    placeholder={language === 'en' ? 'Your full name...' : 'Contoh: Renaldy Maulana'}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition-all font-medium"
                    required
                  />
                </div>

                <p className="text-[10px] text-slate-400 leading-relaxed">
                  {language === 'en'
                    ? 'The primary name shown on your reviews, watch parties, community activity, and profile card.'
                    : 'Nama utama yang tampil di ulasan, ruang watch party, dan kartu profil publik Anda.'}
                </p>
              </div>

              {/* Field 2: Custom Username Handle (@handle) with 30-Day Cooldown & Real-Time Availability Check */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.08] hover:border-white/15 transition-all space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <AtSign className="w-3.5 h-3.5 text-amber-400" />
                    <span>{language === 'en' ? 'Custom Username Handle' : 'Username Kustom (@handle)'}</span>
                  </label>

                  {/* Dynamic Availability & Cooldown Status Badge */}
                  {isUsernameLocked ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-950/60 border border-amber-500/40 text-amber-300 text-[10px] font-mono font-bold shadow-sm">
                      <Lock className="w-3 h-3 text-amber-400" />
                      <span>{language === 'en' ? `Locked (${cooldown.daysRemaining}d)` : `Terkunci (${cooldown.daysRemaining} hari)`}</span>
                    </div>
                  ) : usernameStatus === 'checking' ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-amber-300 text-[10px] font-mono font-medium shadow-sm animate-pulse">
                      <Loader2 className="w-3 h-3 text-amber-400 animate-spin" />
                      <span>{language === 'en' ? 'Checking...' : 'Memeriksa...'}</span>
                    </div>
                  ) : usernameStatus === 'forbidden' ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-950/90 border border-red-500/80 text-red-300 text-[10px] font-mono font-bold shadow-md shadow-red-950/60 animate-pulse">
                      <Shield className="w-3 h-3 text-red-400" />
                      <span>{language === 'en' ? 'Admin Only' : '✕ Khusus Admin'}</span>
                    </div>
                  ) : usernameStatus === 'taken' ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-950/90 border border-red-500/80 text-red-300 text-[10px] font-mono font-bold shadow-md shadow-red-950/60 animate-pulse">
                      <X className="w-3 h-3 text-red-400 stroke-[2.5]" />
                      <span>{language === 'en' ? 'Already Taken' : '✕ Sudah Digunakan'}</span>
                    </div>
                  ) : usernameStatus === 'available' ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/60 text-emerald-300 text-[10px] font-mono font-bold shadow-md shadow-emerald-950/40">
                      <Check className="w-3 h-3 text-emerald-400 stroke-[2.5]" />
                      <span>{language === 'en' ? 'Available' : '✓ Tersedia'}</span>
                    </div>
                  ) : usernameStatus === 'invalid' ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-950/60 border border-amber-500/40 text-amber-300 text-[10px] font-mono font-medium shadow-sm">
                      <AlertCircle className="w-3 h-3 text-amber-400" />
                      <span>{language === 'en' ? 'Invalid Format' : 'Format Tidak Sesuai'}</span>
                    </div>
                  ) : usernameStatus === 'current' ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-slate-400 text-[10px] font-mono font-medium shadow-sm">
                      <Check className="w-3 h-3 text-slate-500" />
                      <span>{language === 'en' ? 'Current Handle' : 'Username Saat Ini'}</span>
                    </div>
                  ) : isAdmin ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-mono font-bold shadow-sm">
                      <Shield className="w-3 h-3 text-amber-400" />
                      <span>{language === 'en' ? 'Admin Bypass' : 'Bebas Ubah (Admin)'}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300 text-[10px] font-mono font-medium shadow-sm">
                      <Unlock className="w-3 h-3 text-slate-400" />
                      <span>{language === 'en' ? 'Ready to Change' : 'Bisa Diubah'}</span>
                    </div>
                  )}
                </div>

                {/* Handle Input with Stylized Prefix & Live Status Icon */}
                <div className="relative">
                  <span
                    className={`absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-black select-none transition-colors ${
                      usernameStatus === 'taken' || usernameStatus === 'forbidden'
                        ? 'text-red-400'
                        : usernameStatus === 'available'
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  >
                    @
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                    maxLength={20}
                    disabled={isUsernameLocked}
                    placeholder="username_kustom"
                    className={`w-full rounded-xl pl-8 pr-10 py-2.5 text-xs font-mono transition-all ${
                      isUsernameLocked
                        ? 'border border-white/5 text-slate-500 bg-black/60 cursor-not-allowed select-none'
                        : usernameStatus === 'taken' || usernameStatus === 'forbidden'
                        ? 'bg-red-950/25 border-2 border-red-500 ring-2 ring-red-500/25 text-red-200 placeholder:text-red-400/50 focus:outline-none'
                        : usernameStatus === 'available'
                        ? 'bg-black/40 border border-emerald-500/60 text-emerald-200 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500'
                        : 'bg-black/40 border border-white/10 text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500'
                    }`}
                  />
                  {/* Right Status Indicator Icon */}
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    {usernameStatus === 'checking' && (
                      <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                    )}
                    {(usernameStatus === 'taken' || usernameStatus === 'forbidden') && (
                      <X className="w-4 h-4 text-red-400 stroke-[2.5]" />
                    )}
                    {usernameStatus === 'available' && (
                      <Check className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
                    )}
                  </div>
                </div>

                {/* Real-time Taken & Forbidden Warning Alert Banner */}
                {(usernameStatus === 'taken' || usernameStatus === 'forbidden') && (
                  <div className="p-3.5 rounded-xl bg-gradient-to-r from-red-950/80 via-red-900/40 to-red-950/60 border border-red-500/60 text-red-200 text-xs flex items-start gap-3 animate-in fade-in duration-200 shadow-lg shadow-red-950/50">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div className="leading-relaxed">
                      <div className="font-bold text-red-300 text-[11px] uppercase tracking-wider mb-0.5">
                        {usernameStatus === 'forbidden'
                          ? (language === 'en' ? 'Admin Only Username' : 'Peringatan: Khusus Administrator')
                          : (language === 'en' ? 'Username Unavailable' : 'Peringatan: Username Sudah Digunakan')}
                      </div>
                      <div className="text-red-200 font-medium">
                        {usernameFeedback ||
                          (language === 'en'
                            ? `Username @${cleanHandle} is unavailable. Please pick a different unique handle.`
                            : `Username @${cleanHandle} sudah digunakan oleh user lain. Silakan pilih username yang berbeda.`)}
                      </div>
                    </div>
                  </div>
                )}

                {/* Available Success Confirmation */}
                {usernameStatus === 'available' && (
                  <div className="flex items-center gap-2 text-emerald-400 text-[11px] font-medium px-1 animate-in fade-in duration-200">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>
                      {language === 'en'
                        ? `✨ Username @${cleanHandle} is available and ready to use!`
                        : `✨ Username @${cleanHandle} tersedia dan dapat digunakan!`}
                    </span>
                  </div>
                )}

                {/* Invalid Format Feedback */}
                {usernameStatus === 'invalid' && username.length > 0 && (
                  <div className="flex items-center gap-2 text-amber-400/90 text-[11px] font-medium px-1 animate-in fade-in duration-200">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{usernameFeedback}</span>
                  </div>
                )}

                {/* Live Public URL Preview Pill */}
                <div className="p-3 rounded-xl bg-black/40 border border-white/[0.08] flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="text-[11px] font-mono text-slate-300 truncate">
                      cinestream-nova.vercel.app/<strong className="text-amber-400 font-bold">@{cleanHandle}</strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyPublicUrl}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-[10px] font-semibold transition-all cursor-pointer shrink-0"
                    title={language === 'en' ? 'Copy Profile Link' : 'Salin Tautan Profil'}
                  >
                    {copiedUrl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedUrl ? (language === 'en' ? 'Copied' : 'Tersalin') : (language === 'en' ? 'Copy' : 'Salin')}</span>
                  </button>
                </div>

                {/* Explanatory Policy Box */}
                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] text-[11px] leading-relaxed">
                  {isAdmin ? (
                    <div className="flex items-start gap-2.5 text-amber-300/90">
                      <Shield className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <p>
                        {language === 'en'
                          ? 'Administrator Privilege: 30-day cooldown bypassed. You can freely change your custom username handle anytime without waiting 30 days.'
                          : 'Hak Istimewa Administrator: Batas cooldown 30 hari dilewati. Anda dapat mengubah username kustom kapan saja dengan bebas tanpa harus menunggu 30 hari.'}
                      </p>
                    </div>
                  ) : isUsernameLocked ? (
                    <div className="flex items-start gap-2.5 text-amber-300/90">
                      <Calendar className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <p>
                        {language === 'en'
                          ? `Security Cooldown Active: Your username was recently updated. In accordance with system policy, handles can only be updated once per month (30 days). You may update it again on ${cooldown.nextAvailableDate?.toLocaleDateString()} (${cooldown.daysRemaining} days remaining).`
                          : `Kebijakan Cooldown Aktif: Username Anda baru saja diperbarui. Sesuai standar keamanan sistem, username hanya dapat diubah 1x per satu bulan (30 hari). Anda dapat mengubahnya kembali pada ${cooldown.nextAvailableDate?.toLocaleDateString()} (${cooldown.daysRemaining} hari lagi).`}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 text-slate-400">
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <p>
                        {language === 'en'
                          ? 'Handle Rules: 3 to 20 characters using lowercase letters, numbers, and underscores. Note: Once changed, this handle is locked for 30 days.'
                          : 'Ketentuan Handle: 3 hingga 20 karakter berupa huruf kecil (a-z), angka (0-9), dan garis bawah (_). Perhatian: Setelah disimpan, username akan dikunci selama 30 hari.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SECURITY & PASSWORD */}
          {activeTab === 'security' && (
            <div className="space-y-5 animate-in fade-in duration-200">
              {/* Account Credentials Summary Card */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-300 uppercase tracking-wider">
                    {language === 'en' ? 'Account Credentials' : 'Kredensial Akun'}
                  </span>
                  {user?.email && (
                    <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Active Session
                    </span>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-black/40 border border-white/[0.08] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {user?.email || (language === 'en' ? 'Unauthenticated Guest' : 'Tamu Belum Terdaftar')}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      {user?.id ? `UID: ${user.id.substring(0, 18)}...` : 'Local device profile'}
                    </div>
                  </div>

                  {/* Provider Pill */}
                  {isGoogleUser ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-white text-[10px] font-semibold shrink-0">
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                      </svg>
                      <span>Google OAuth</span>
                    </div>
                  ) : user ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-950/60 border border-red-500/30 text-red-300 text-[10px] font-semibold shrink-0">
                      <KeyRound className="w-3 h-3 text-red-400" />
                      <span>Email & Password</span>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Password Setting Fields */}
              {user ? (
                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.08] hover:border-white/15 transition-all space-y-3.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-red-400" />
                      <span>{language === 'en' ? 'Update Password' : 'Perbarui Kata Sandi'}</span>
                    </label>
                    <span className="text-[10px] text-slate-500">
                      {language === 'en' ? 'Leave empty to keep' : 'Kosongkan jika tidak diubah'}
                    </span>
                  </div>

                  {/* New Password Input */}
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={language === 'en' ? 'New password (min 6 characters)' : 'Kata sandi baru (min 6 karakter)'}
                      className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition-all font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Password Strength Meter */}
                  {newPassword.length > 0 && (
                    <div className="space-y-1.5 animate-in fade-in duration-200">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-400">{language === 'en' ? 'Strength:' : 'Kekuatan Sandi:'}</span>
                        <span className={`font-bold font-mono ${passwordStrength.color.replace('bg-', 'text-')}`}>
                          {passwordStrength.label}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 h-1.5">
                        {[1, 2, 3, 4].map((i) => (
                          <div
                            key={i}
                            className={`rounded-full transition-all duration-300 ${
                              passwordStrength.score >= i ? passwordStrength.color : 'bg-white/10'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Confirm Password Input */}
                  {newPassword.length > 0 && (
                    <div className="relative animate-in fade-in duration-200 pt-1">
                      <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={language === 'en' ? 'Confirm new password' : 'Ulangi kata sandi baru'}
                        className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition-all font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  )}

                  {/* Match Feedback */}
                  {newPassword.length > 0 && confirmPassword.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px] font-medium pt-0.5">
                      {newPassword === confirmPassword ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">{language === 'en' ? 'Passwords match' : 'Kata sandi cocok'}</span>
                        </>
                      ) : (
                        <>
                          <X className="w-3.5 h-3.5 text-red-400" />
                          <span className="text-red-400">{language === 'en' ? 'Passwords do not match' : 'Konfirmasi kata sandi belum cocok'}</span>
                        </>
                      )}
                    </div>
                  )}

                  <p className="text-[10px] text-slate-400 leading-relaxed border-t border-white/[0.06] pt-2.5">
                    {isGoogleUser
                      ? (language === 'en'
                          ? 'Pro-tip: Since you originally authenticated with Google, setting a password here allows you to log in with EITHER Google OR your email and password.'
                          : 'Info Akun Google: Menyetel kata sandi di sini memungkinkan Anda untuk bisa masuk dengan Google MAUPUN dengan kombinasi email & kata sandi secara bebas.')
                      : (language === 'en'
                          ? 'Leave password fields empty if you only want to change your display name or custom username handle.'
                          : 'Biarkan kolom kata sandi kosong jika hanya ingin mengubah nama tampilan atau username kustom.')}
                  </p>
                </div>
              ) : (
                /* Guest Prompt */
                <div className="p-4 rounded-2xl bg-gradient-to-r from-red-600/15 via-rose-600/10 to-transparent border border-red-500/30 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-red-300">
                    <Shield className="w-4 h-4 text-amber-400" />
                    <span>{language === 'en' ? 'Cloud Security & Password Protection' : 'Proteksi Sandi & Keamanan Cloud'}</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {language === 'en'
                      ? 'You are currently using an unauthenticated Guest profile. Register or sign in with Google/Email to enable cloud password protection and sync your profile across devices.'
                      : 'Anda saat ini menggunakan profil Tamu lokal. Masuk atau daftarkan akun agar dapat mengatur kata sandi cloud dan menyinkronkan profil Anda di semua perangkat.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      onClose();
                      openAuthModal('signin');
                    }}
                    className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#4F46E5] hover:from-[#0EA5E9] hover:to-[#6366F1] text-white text-xs font-bold tracking-wide shadow-md transition-all active:scale-95 cursor-pointer"
                  >
                    {language === 'en' ? 'Sign In / Register Account' : 'Masuk / Daftar Akun'}
                  </button>
                </div>
              )}
            </div>
          )}
        </form>

        {/* --- LUXURY PINNED FOOTER --- */}
        <div className="relative z-10 px-6 py-4 border-t border-white/[0.08] bg-[#0C0C10]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
            <Lock className="w-3 h-3 text-slate-600" />
            <span className="hidden sm:inline">256-bit Encrypted Session</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playClick();
                onClose();
              }}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-white text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
            >
              {language === 'en' ? 'Cancel' : 'Batal'}
            </button>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSaveDisabled}
              onMouseEnter={isSaveDisabled ? undefined : playHover}
              className={`px-5 py-2.5 rounded-xl text-white text-xs font-bold flex items-center gap-2 shadow-xl ring-1 transition-all ${
                isSaveDisabled
                  ? 'bg-white/5 border border-white/10 text-slate-500 opacity-50 cursor-not-allowed shadow-none ring-0'
                  : 'bg-gradient-to-r from-[#06B6D4] via-[#0284C7] to-[#4F46E5] hover:from-[#22D3EE] hover:to-[#6366F1] shadow-cyan-950/60 ring-cyan-400/30 cursor-pointer active:scale-95'
              }`}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{language === 'en' ? 'Saving Changes...' : 'Menyimpan...'}</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>{language === 'en' ? 'Save Changes' : 'Simpan Perubahan'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};
