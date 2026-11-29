import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { useUserProfile } from '../../context/UserProfileContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useSound } from '../../context/SoundContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose }) => {
  useBodyScrollLock(isOpen);

  const { profile, activePalette, updateAccountDetails, checkUsernameCooldown } = useUserProfile();
  const { user, openAuthModal } = useAuth();
  const { language } = useLanguage();
  const { playClick, playSuccess } = useSound();

  const [name, setName] = useState(profile.name || '');
  const [username, setUsername] = useState(profile.username || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Calculate username cooldown
  const cooldown = checkUsernameCooldown(profile.usernameLastChangedAt);
  const isUsernameLocked = !cooldown.allowed;

  // Sync state whenever modal opens or profile changes
  useEffect(() => {
    if (isOpen) {
      setName(profile.name || '');
      setUsername(profile.username || '');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  }, [isOpen, profile]);

  if (!isOpen) return null;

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
    if (cleanUsername !== (profile.username || '').toLowerCase()) {
      if (isUsernameLocked) {
        const nextDate = cooldown.nextAvailableDate ? cooldown.nextAvailableDate.toLocaleDateString() : '';
        setErrorMessage(
          language === 'en'
            ? `Username can only be changed once per month (30 days). Try again in ${cooldown.daysRemaining} days${nextDate ? ` (${nextDate})` : ''}.`
            : `Username hanya dapat diubah 1x per satu bulan (30 hari). Anda dapat mengubahnya kembali dalam ${cooldown.daysRemaining} hari${nextDate ? ` (${nextDate})` : ''}.`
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
            ? (language === 'en' ? 'Profile and password updated successfully!' : 'Profil dan kata sandi berhasil diperbarui!')
            : (language === 'en' ? 'Profile updated successfully!' : 'Profil berhasil diperbarui!')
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

  const modalContent = (
    <div
      className="fixed inset-0 z-[10005] flex items-center justify-center p-3 xs:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          playClick();
          onClose();
        }
      }}
    >
      <div
        className="relative w-full max-w-[480px] max-h-[92vh] rounded-3xl bg-[#121212] border border-white/15 shadow-2xl shadow-black/95 text-slate-100 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 select-text"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Palette Gradient Banner */}
        <div className={`relative h-24 bg-gradient-to-r ${activePalette.gradient} p-4 flex items-start justify-between shrink-0 overflow-hidden`}>
          <div className="absolute inset-0 bg-black/25" />
          <div className="absolute -right-6 -top-6 w-32 h-32 rounded-full bg-white/10 blur-xl pointer-events-none" />

          <div className="relative z-10 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-black/40 backdrop-blur-md border border-white/20 flex items-center justify-center text-white">
              <User className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white tracking-wide">
                {language === 'en' ? 'Edit Profile & Security' : 'Edit Profil & Keamanan Akun'}
              </h2>
              <p className="text-[11px] text-white/80 font-mono">
                {language === 'en' ? 'Full name, custom @username & password' : 'Nama lengkap, username kustom & kata sandi'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playClick();
              onClose();
            }}
            disabled={isSaving}
            className="relative z-10 p-1.5 rounded-full bg-black/40 hover:bg-black/60 text-white/80 hover:text-white transition-all cursor-pointer border border-white/10 shadow-sm disabled:opacity-50"
            title={language === 'en' ? 'Close' : 'Tutup'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto no-scrollbar space-y-5">
          {/* Status alerts */}
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed font-medium">{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed font-medium">{successMessage}</div>
            </div>
          )}

          {/* Section 1: Full Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-200 flex items-center justify-between">
              <span>{language === 'en' ? 'Full Name / Display Name' : 'Nama Lengkap / Nama Tampilan'}</span>
              <span className="text-[10px] font-normal text-slate-400">{name.length}/50</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={50}
                placeholder={language === 'en' ? 'e.g. John Doe' : 'Contoh: Renaldy Maulana'}
                className="w-full bg-white/[0.05] border border-white/10 rounded-xl pl-10 pr-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E50914] transition-colors"
                required
              />
            </div>
            <p className="text-[10px] text-slate-400">
              {language === 'en'
                ? 'Your display name shown on reviews, watch parties, and public activity.'
                : 'Nama yang muncul di kartu profil, ulasan, dan watch party Anda.'}
            </p>
          </div>

          {/* Section 2: Custom Username (1x per month restriction) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <AtSign className="w-3.5 h-3.5 text-amber-400" />
                <span>{language === 'en' ? 'Custom Username' : 'Username Kustom (@username)'}</span>
              </label>

              {/* Cooldown Status Badge */}
              {isUsernameLocked ? (
                <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-950/60 border border-amber-500/40 text-amber-300 text-[10px] font-mono font-semibold">
                  <Lock className="w-3 h-3 text-amber-400" />
                  <span>{cooldown.daysRemaining} {language === 'en' ? 'days left' : 'hari lagi'}</span>
                </div>
              ) : (
                <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-semibold">
                  <Unlock className="w-3 h-3 text-emerald-400" />
                  <span>{language === 'en' ? 'Available' : 'Dapat Diubah'}</span>
                </div>
              )}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs font-bold">
                @
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                maxLength={20}
                disabled={isUsernameLocked}
                placeholder="username_kustom"
                className={`w-full bg-white/[0.05] border rounded-xl pl-8 pr-3.5 py-2.5 text-xs font-mono transition-colors ${
                  isUsernameLocked
                    ? 'border-white/5 text-slate-400 bg-white/[0.02] cursor-not-allowed'
                    : 'border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500'
                }`}
              />
            </div>

            {/* Cooldown info box */}
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] text-[11px] leading-relaxed">
              {isUsernameLocked ? (
                <div className="flex items-start gap-2 text-amber-300/90">
                  <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <p>
                    {language === 'en'
                      ? `Username has already been updated. To prevent abuse, usernames can only be changed once every 30 days. You can change it again on ${cooldown.nextAvailableDate?.toLocaleDateString()} (${cooldown.daysRemaining} days remaining).`
                      : `Username sudah pernah diubah. Sesuai kebijakan, username hanya dapat diubah 1x per satu bulan (30 hari). Anda dapat menggantinya kembali pada ${cooldown.nextAvailableDate?.toLocaleDateString()} (${cooldown.daysRemaining} hari lagi).`}
                  </p>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-slate-300">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <p>
                    {language === 'en'
                      ? 'Custom username format: 3-20 characters (a-z, 0-9, _). Note: You can only change your username once per month (every 30 days).'
                      : 'Format username: 3-20 karakter (huruf kecil a-z, angka 0-9, garis bawah _). Perhatian: Username hanya dapat diubah 1x per satu bulan.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Password & Security */}
          <div className="pt-2 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-red-400" />
                <span>{language === 'en' ? 'Account Password' : 'Kata Sandi Akun'}</span>
              </label>

              {user?.email && (
                <span className="text-[10px] font-mono text-emerald-400 truncate max-w-[180px]">
                  {user.email}
                </span>
              )}
            </div>

            {user ? (
              <div className="space-y-2.5">
                {/* New Password */}
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={language === 'en' ? 'New password (min 6 chars, leave empty to keep)' : 'Kata sandi baru (min 6 karakter, kosongkan jika tidak ingin diubah)'}
                    className="w-full bg-white/[0.05] border border-white/10 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E50914] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Confirm Password */}
                {newPassword.length > 0 && (
                  <div className="relative animate-in fade-in duration-200">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={language === 'en' ? 'Confirm new password' : 'Ulangi kata sandi baru'}
                      className="w-full bg-white/[0.05] border border-white/10 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E50914] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                )}

                <p className="text-[10px] text-slate-400 leading-relaxed">
                  {language === 'en'
                    ? 'Leave password fields empty if you only want to update your name or custom username. If you logged in with Google, you can set a password here to enable email/password login as well.'
                    : 'Biarkan kolom kata sandi kosong jika hanya ingin mengubah nama atau username. Jika Anda login dengan Google, mengatur kata sandi di sini memungkinkan Anda juga bisa login menggunakan email & kata sandi.'}
                </p>
              </div>
            ) : (
              /* Guest Notice */
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Shield className="w-4 h-4 text-amber-400" />
                  <span>{language === 'en' ? 'Guest Profile (Local Only)' : 'Profil Tamu (Tersimpan Lokal)'}</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {language === 'en'
                    ? 'Sign in or register an account to protect your profile with a cloud password and sync your data across devices.'
                    : 'Masuk atau daftarkan akun untuk mengaktifkan proteksi kata sandi dan mencadangkan data profil Anda ke cloud.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    onClose();
                    openAuthModal('signin');
                  }}
                  className="py-1.5 px-3 rounded-lg bg-[#E50914] hover:bg-red-600 text-white text-xs font-bold transition-all cursor-pointer"
                >
                  {language === 'en' ? 'Sign In / Register' : 'Masuk / Daftar Akun'}
                </button>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                playClick();
                onClose();
              }}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
            >
              {language === 'en' ? 'Cancel' : 'Batal'}
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-[#E50914] hover:bg-red-600 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-red-950/40 transition-all cursor-pointer disabled:opacity-50 active:scale-95"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{language === 'en' ? 'Saving...' : 'Menyimpan...'}</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Save Changes' : 'Simpan Perubahan'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};
