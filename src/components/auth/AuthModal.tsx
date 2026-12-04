import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  ArrowLeft,
  Eye,
  EyeOff,
  AtSign,
  Dices,
  Palette,
  Smile,
  Type,
  Check,
  ShieldCheck,
  ShieldAlert,
  RotateCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  useUserProfile,
  PROFILE_PALETTES,
  PROFILE_EMOJIS,
  PROFILE_INITIALS,
} from '../../context/UserProfileContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useLanguage } from '../../context/LanguageContext';
import { useSound } from '../../context/SoundContext';
import {
  validateEmail,
  validatePassword,
  sanitizeText,
  checkRateLimit,
  resetRateLimit,
  evaluatePasswordStrength,
  validateUsername,
} from '../../utils/security';
import { validateAdminUsernameRestrictions } from '../../utils/admin';
import { LegalModal } from '../common/LegalModal';

export interface AuthModalProps {
  onClose?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onClose }) => {
  const {
    isAuthModalOpen,
    authMode,
    oauthError,
    clearOAuthError,
    authReason,
    clearAuthReason,
    openAuthModal,
    closeAuthModal,
    signInWithEmail,
    signUpWithEmail,
    resendConfirmationEmail,
    signInWithGoogle,
    resetPasswordForEmail,
    updateUserPassword,
    verifyOtpForPasswordReset,
  } = useAuth();
  const { updateProfile } = useUserProfile();
  const { language } = useLanguage();
  const { playClick, playSuccess } = useSound();

  // Basic Form States
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState('');
  const [isResendingConfirm, setIsResendingConfirm] = useState(false);

  // UI Interactive States
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [legalTab, setLegalTab] = useState<'privacy' | 'terms' | null>(null);

  // Streaming Persona Selection States (for Sign Up)
  const [selectedAvatarType, setSelectedAvatarType] = useState<'emoji' | 'monogram'>('emoji');
  const [selectedEmoji, setSelectedEmoji] = useState('🍿');
  const [selectedInitials, setSelectedInitials] = useState('CS');
  const [selectedPaletteId, setSelectedPaletteId] = useState('nova-aurora');
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);

  // Status States
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (oauthError) {
      setErrorMsg(oauthError);
    }
  }, [oauthError]);

  useBodyScrollLock(isAuthModalOpen);

  // Countdown timer for 2FA OTP resend
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Active Selected Color Palette
  const selectedPalette = useMemo(() => {
    return PROFILE_PALETTES.find((p) => p.id === selectedPaletteId) || PROFILE_PALETTES[0];
  }, [selectedPaletteId]);

  // Real-time Password Strength Evaluation
  const passwordStrength = useMemo(() => {
    return evaluatePasswordStrength(password);
  }, [password]);

  // Real-time Password Confirmation Match Status
  const isPasswordMatch = useMemo(() => {
    if (!confirmPassword) return null;
    return password === confirmPassword;
  }, [password, confirmPassword]);

  const handleCloseModal = () => {
    playClick();
    clearOAuthError();
    clearAuthReason();
    closeAuthModal();
    onClose?.();
  };

  useEffect(() => {
    if (!isAuthModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAuthModalOpen, onClose]);

  if (!isAuthModalOpen) return null;

  const isSignUp = authMode === 'signup';
  const isForgot = authMode === 'forgot';
  const isVerifyOtp = authMode === 'verify-otp';
  const isUpdatePassword = authMode === 'update-password';
  const isConfirmEmail = authMode === 'confirm-email';

  // Resend confirmation email handler
  const handleResendConfirmation = async () => {
    const targetEmail = unconfirmedEmail || email;
    if (!targetEmail) return;
    setIsResendingConfirm(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const { error } = await resendConfirmationEmail(targetEmail);
      if (error) {
        setErrorMsg(error.message);
      } else {
        playSuccess();
        setResendCooldown(60);
        setSuccessMsg(
          language === 'en'
            ? 'Verification link resent! Please check your inbox and spam folder.'
            : 'Tautan verifikasi berhasil dikirim ulang! Silakan periksa kotak masuk dan folder spam Anda.'
        );
      }
    } catch {
      setErrorMsg(
        language === 'en'
          ? 'Failed to resend confirmation email.'
          : 'Gagal mengirim ulang email verifikasi.'
      );
    } finally {
      setIsResendingConfirm(false);
    }
  };

  // Shuffle / Randomize Avatar & Color Persona
  const handleShufflePersona = () => {
    playClick();
    const randomEmoji = PROFILE_EMOJIS[Math.floor(Math.random() * PROFILE_EMOJIS.length)];
    const randomPalette = PROFILE_PALETTES[Math.floor(Math.random() * PROFILE_PALETTES.length)];
    const randomInitials = PROFILE_INITIALS[Math.floor(Math.random() * PROFILE_INITIALS.length)];
    const randomType: 'emoji' | 'monogram' = Math.random() > 0.4 ? 'emoji' : 'monogram';

    setSelectedEmoji(randomEmoji);
    setSelectedPaletteId(randomPalette.id);
    setSelectedInitials(randomInitials);
    setSelectedAvatarType(randomType);

    // Auto-generate a fun username suggestion if field is empty or default
    if (!username || username.startsWith('cine_')) {
      const randomTag = Math.floor(100 + Math.random() * 900);
      setUsername(`cine_${randomTag}`);
    }
  };

  const handleSwitchMode = (
    newMode: 'signin' | 'signup' | 'forgot' | 'update-password' | 'verify-otp' | 'confirm-email'
  ) => {
    playClick();
    setErrorMsg(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
    setOtpCode('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    openAuthModal(newMode);
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || !email) return;
    playClick();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);

    try {
      const { error } = await resetPasswordForEmail(email.trim());
      if (error) {
        setErrorMsg(error.message);
      } else {
        playSuccess();
        setResendCooldown(60);
        setSuccessMsg(
          language === 'en'
            ? 'A fresh 6-digit 2FA code has been sent to your email!'
            : 'Kode 2FA 6-digit baru telah dikirim ke email Anda!'
        );
      }
    } catch {
      setErrorMsg(
        language === 'en' ? 'Failed to resend 2FA code.' : 'Gagal mengirim ulang kode 2FA.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    // ── CASE 1: FORGOT PASSWORD (Send 2FA 6-Digit Code via Email) ──
    if (isForgot) {
      const rateCheck = checkRateLimit('auth_forgot_attempt', 3, 60000, 60000);
      if (!rateCheck.allowed) {
        setErrorMsg(
          language === 'en'
            ? `Too many reset requests. Please wait ${rateCheck.retryAfterSeconds} seconds before trying again.`
            : `Terlalu banyak permintaan. Silakan tunggu ${rateCheck.retryAfterSeconds} detik sebelum mencoba lagi.`
        );
        return;
      }

      const cleanEmail = email.trim();
      if (!validateEmail(cleanEmail)) {
        setErrorMsg(
          language === 'en' ? 'Please enter a valid email address.' : 'Silakan masukkan format email yang valid.'
        );
        return;
      }

      setIsLoading(true);
      try {
        const { error } = await resetPasswordForEmail(cleanEmail);
        if (error) {
          const lower = error.message.toLowerCase();
          if (lower.includes('error sending confirmation email')) {
            setErrorMsg(
              language === 'en'
                ? 'Failed to send confirmation email: Supabase free email rate limit exceeded or custom SMTP required in Supabase Dashboard.'
                : 'Gagal mengirim email konfirmasi: Layanan pengiriman email Supabase mencapai batas limit per jam atau memerlukan Custom SMTP di dashboard Supabase.'
            );
          } else {
            setErrorMsg(error.message);
          }
        } else {
          resetRateLimit('auth_forgot_attempt');
          playSuccess();
          setResendCooldown(60);
          setSuccessMsg(
            language === 'en'
              ? '6-digit 2FA security code has been sent to your email! Please enter the code below.'
              : 'Kode keamanan 2FA 6-digit telah dikirim ke email Anda! Silakan masukkan kode di bawah.'
          );
          // Transition directly to 2FA OTP verification screen!
          openAuthModal('verify-otp');
        }
      } catch {
        setErrorMsg(
          language === 'en'
            ? 'Failed to send 2FA security code. Please try again.'
            : 'Gagal mengirim kode keamanan 2FA. Silakan coba lagi.'
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // ── CASE 2: VERIFY 2FA 6-DIGIT OTP & SAVE NEW PASSWORD ──
    if (isVerifyOtp) {
      const rateCheck = checkRateLimit('auth_otp_attempt', 5, 60000, 60000);
      if (!rateCheck.allowed) {
        setErrorMsg(
          language === 'en'
            ? `Too many attempts. Please wait ${rateCheck.retryAfterSeconds} seconds.`
            : `Terlalu banyak percobaan. Silakan tunggu ${rateCheck.retryAfterSeconds} detik.`
        );
        return;
      }

      const cleanOtp = otpCode.trim().replace(/\D/g, '');
      if (cleanOtp.length !== 6) {
        setErrorMsg(
          language === 'en'
            ? 'Please enter the complete 6-digit verification code.'
            : 'Silakan masukkan 6 digit kode verifikasi dengan lengkap.'
        );
        return;
      }

      const passCheck = validatePassword(password, language);
      if (!passCheck.isValid) {
        setErrorMsg(passCheck.message || 'Password too weak');
        return;
      }

      if (password !== confirmPassword) {
        setErrorMsg(
          language === 'en' ? 'Passwords do not match.' : 'Konfirmasi password tidak cocok.'
        );
        return;
      }

      setIsLoading(true);
      try {
        const { error } = await verifyOtpForPasswordReset(email.trim(), cleanOtp, password);
        if (error) {
          setErrorMsg(
            language === 'en'
              ? 'Invalid or expired 2FA code. Please check your email or request a new code.'
              : 'Kode 2FA salah atau telah kedaluwarsa. Silakan periksa email Anda atau minta kode baru.'
          );
        } else {
          resetRateLimit('auth_otp_attempt');
          playSuccess();
          setSuccessMsg(
            language === 'en'
              ? '2FA verified successfully! Your new password is now active.'
              : 'Verifikasi 2FA berhasil! Password baru Anda telah aktif.'
          );
          setTimeout(() => {
            closeAuthModal();
          }, 2000);
        }
      } catch {
        setErrorMsg(
          language === 'en'
            ? 'Failed to verify 2FA code. Please try again.'
            : 'Gagal memverifikasi kode 2FA. Silakan coba lagi.'
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // ── CASE 3: UPDATE NEW PASSWORD (Triggered via Direct Email Link) ──
    if (isUpdatePassword) {
      const passCheck = validatePassword(password, language);
      if (!passCheck.isValid) {
        setErrorMsg(passCheck.message || 'Password too weak');
        return;
      }

      if (password !== confirmPassword) {
        setErrorMsg(
          language === 'en' ? 'Passwords do not match.' : 'Konfirmasi password tidak cocok.'
        );
        return;
      }

      setIsLoading(true);
      try {
        const { error } = await updateUserPassword(password);
        if (error) {
          const lower = error.message.toLowerCase();
          if (lower.includes('error sending confirmation email')) {
            setErrorMsg(
              language === 'en'
                ? 'Failed to send confirmation email: Supabase free email rate limit exceeded or custom SMTP required in Supabase Dashboard.'
                : 'Gagal mengirim email konfirmasi: Layanan pengiriman email Supabase mencapai batas limit per jam atau memerlukan Custom SMTP di dashboard Supabase.'
            );
          } else {
            setErrorMsg(error.message);
          }
        } else {
          playSuccess();
          setSuccessMsg(
            language === 'en'
              ? 'Password updated successfully! Welcome back to Cinestream Nova.'
              : 'Password baru berhasil disimpan! Selamat menikmati tayangan Cinestream Nova.'
          );
          setTimeout(() => {
            closeAuthModal();
          }, 2000);
        }
      } catch {
        setErrorMsg(
          language === 'en'
            ? 'Failed to update password. Please try again.'
            : 'Gagal memperbarui kata sandi. Silakan coba lagi.'
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // ── CASE 4: SIGN UP OR SIGN IN ──
    const rateCheck = checkRateLimit('auth_form_attempt', 5, 30000, 30000);
    if (!rateCheck.allowed) {
      setErrorMsg(
        language === 'en'
          ? `Too many failed attempts. Please wait ${rateCheck.retryAfterSeconds} seconds before trying again.`
          : `Terlalu banyak percobaan. Silakan tunggu ${rateCheck.retryAfterSeconds} detik sebelum mencoba lagi.`
      );
      return;
    }

    const cleanEmail = email.trim();
    if (!validateEmail(cleanEmail)) {
      setErrorMsg(
        language === 'en' ? 'Please enter a valid email address.' : 'Silakan masukkan format email yang valid.'
      );
      return;
    }

    setIsLoading(true);

    try {
      if (isSignUp) {
        // 1. Validate Full Name
        const cleanName = sanitizeText(fullName, 100);
        if (!cleanName) {
          setErrorMsg(
            language === 'en' ? 'Please enter your full name.' : 'Silakan masukkan nama lengkap Anda.'
          );
          setIsLoading(false);
          return;
        }

        // 2. Validate Username Handle
        const cleanUsername = sanitizeText(username, 30).toLowerCase().replace(/^@+/, '');
        const userCheck = validateUsername(cleanUsername);
        if (!userCheck.isValid) {
          setErrorMsg(
            language === 'en'
              ? userCheck.messageEn || 'Invalid username'
              : userCheck.messageId || 'Username tidak valid'
          );
          setIsLoading(false);
          return;
        }

        // 2b. Strict Admin Restrictions (Keyword 'admin' and Admin-reserved handles)
        const adminCheck = validateAdminUsernameRestrictions(cleanUsername, { email: cleanEmail }, false);
        if (!adminCheck.allowed) {
          setErrorMsg(adminCheck.message || 'Username tidak diizinkan oleh sistem.');
          setIsLoading(false);
          return;
        }

        // 3. Password Strength Enforcement
        const passCheck = validatePassword(password, language);
        if (!passCheck.isValid) {
          setErrorMsg(passCheck.message || 'Password too weak');
          setIsLoading(false);
          return;
        }

        // 4. Password Match Enforcement
        if (password !== confirmPassword) {
          setErrorMsg(
            language === 'en' ? 'Passwords do not match.' : 'Konfirmasi password tidak cocok.'
          );
          setIsLoading(false);
          return;
        }

        // 5. Terms & Privacy Policy Check
        if (!agreeTerms) {
          setErrorMsg(
            language === 'en'
              ? 'Please accept the Terms of Service & Privacy Policy to continue.'
              : 'Harap centang persetujuan Ketentuan Layanan & Kebijakan Privasi untuk melanjutkan.'
          );
          setIsLoading(false);
          return;
        }

        // 6. Sign Up with Full Profile Metadata
        const { data, error } = await signUpWithEmail(cleanEmail, password, {
          fullName: cleanName,
          username: cleanUsername,
          avatarType: selectedAvatarType,
          emoji: selectedEmoji,
          paletteId: selectedPaletteId,
          initials: selectedInitials,
        });

        if (error) {
          const lower = error.message.toLowerCase();
          if (lower.includes('error sending confirmation email')) {
            setErrorMsg(
              language === 'en'
                ? 'Failed to send confirmation email: Supabase free email rate limit exceeded or custom SMTP required in Supabase Dashboard.'
                : 'Gagal mengirim email konfirmasi: Layanan pengiriman email Supabase mencapai batas limit per jam atau memerlukan Custom SMTP di dashboard Supabase.'
            );
          } else {
            setErrorMsg(error.message);
          }
        } else {
          updateProfile({
            name: cleanName,
            username: cleanUsername,
            avatarType: selectedAvatarType,
            emoji: selectedEmoji,
            paletteId: selectedPaletteId,
            initials: selectedInitials,
          });

          resetRateLimit('auth_form_attempt');
          playSuccess();

          // Check if Supabase requires email confirmation (data.user exists but data.session is null)
          if (data?.user && !data?.session) {
            setUnconfirmedEmail(cleanEmail);
            setResendCooldown(60);
            openAuthModal('confirm-email');
          } else {
            setSuccessMsg(
              language === 'en'
                ? 'Account and Cinema Profile created! Welcome to Cinestream Nova.'
                : 'Akun dan Profil Bioskop berhasil dibuat! Selamat datang di Cinestream Nova.'
            );
            setTimeout(() => {
              closeAuthModal();
            }, 1800);
          }
        }
      } else {
        const { error } = await signInWithEmail(cleanEmail, password);
        if (error) {
          if (error.message.toLowerCase().includes('email not confirmed')) {
            setUnconfirmedEmail(cleanEmail);
            setResendCooldown(30);
            openAuthModal('confirm-email');
            return;
          }
          setErrorMsg(
            error.message.includes('Invalid login')
              ? language === 'en'
                ? 'Invalid email or password'
                : 'Email atau password salah'
              : error.message
          );
        } else {
          resetRateLimit('auth_form_attempt');
          playSuccess();
          closeAuthModal();
        }
      }
    } catch {
      setErrorMsg(
        language === 'en'
          ? 'An unexpected error occurred. Please try again.'
          : 'Terjadi kesalahan. Silakan coba lagi.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    playClick();
    setIsLoading(true);
    setErrorMsg(null);
    const { error } = await signInWithGoogle();
    if (error) {
      setErrorMsg(error.message);
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 overscroll-contain">
      {/* Backdrop */}
      <div
        onClick={handleCloseModal}
        className="absolute inset-0 bg-black/80 backdrop-blur-md transition-opacity duration-300 touch-none cursor-pointer"
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-lg max-h-[92vh] flex flex-col bg-[#18181c] border border-white/[0.1] rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden z-10 animate-scale-up">
        {/* Top Accent Glowing Bar */}
        <div className="h-1 bg-gradient-to-r from-red-600 via-amber-500 to-rose-600 shrink-0" />

        {/* Close Button */}
        <button
          onClick={handleCloseModal}
          className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer z-20"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Scrollable Content Container */}
        <div className="overflow-y-auto custom-scrollbar p-5 sm:p-8 space-y-5 flex-1">
          {/* Header Title */}
          <div className="text-center space-y-1.5">
            <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-[11px] font-bold tracking-wider uppercase text-cyan-300">
              {isConfirmEmail ? (
                <>
                  <Mail className="w-3.5 h-3.5" />
                  <span>Cinestream Nova Email Verification</span>
                </>
              ) : isVerifyOtp ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>2FA Security Verification</span>
                </>
              ) : isForgot ? (
                <>
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Cinestream Nova Account Recovery</span>
                </>
              ) : isUpdatePassword ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Cinestream Nova Password Update</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Cinestream Nova Cloud Sync</span>
                </>
              )}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-display text-white tracking-wide uppercase">
              {isConfirmEmail
                ? language === 'en'
                  ? 'Verify Your Email'
                  : 'Konfirmasi Email Anda'
                : isVerifyOtp
                ? language === 'en'
                  ? 'Verify 2FA Code'
                  : 'Verifikasi Kode 2FA'
                : isForgot
                ? language === 'en'
                  ? 'Reset Password'
                  : 'Lupa Password'
                : isUpdatePassword
                ? language === 'en'
                  ? 'Set New Password'
                  : 'Buat Password Baru'
                : isSignUp
                ? language === 'en'
                  ? 'Create Cinema Account'
                  : 'Buat Akun Bioskop'
                : language === 'en'
                ? 'Welcome Back'
                : 'Selamat Datang'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 max-w-sm mx-auto leading-relaxed">
              {isConfirmEmail
                ? language === 'en'
                  ? 'Please check your email inbox to activate your cinema account.'
                  : 'Silakan periksa kotak masuk email Anda untuk mengaktifkan akun.'
                : isVerifyOtp
                ? language === 'en'
                  ? `Enter the 6-digit code sent to ${email} and your new password.`
                  : `Masukkan 6-digit kode OTP yang dikirim ke ${email} dan password baru Anda.`
                : isForgot
                ? language === 'en'
                  ? 'Enter your registered email to receive a 6-digit 2FA verification code.'
                  : 'Masukkan email terdaftar Anda untuk menerima kode verifikasi 2FA 6-digit.'
                : isUpdatePassword
                ? language === 'en'
                  ? 'Please enter and confirm your new secure password.'
                  : 'Masukkan dan konfirmasi kata sandi baru Anda yang aman.'
                : isSignUp
                ? language === 'en'
                  ? 'Customize your personal cinema persona and sync watchlists across devices.'
                  : 'Pilih persona profil streaming Anda dan nikmati sinkronisasi riwayat tontonan.'
                : language === 'en'
                ? 'Sign in to continue watching where you left off.'
                : 'Masuk untuk melanjutkan tontonan dari perangkat manapun.'}
            </p>
          </div>

          {/* 18+ Adult Anime or Custom Auth Notice */}
          {authReason && (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-200 text-xs leading-relaxed animate-fade-in shadow-inner">
              <ShieldAlert className="w-4 h-4 shrink-0 text-red-400" />
              <span className="font-medium">{authReason}</span>
            </div>
          )}

          {/* Error & Success Alerts */}
          {errorMsg && (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs leading-relaxed animate-fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs leading-relaxed animate-fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Email Confirmation Screen */}
          {isConfirmEmail && (
            <div className="text-center py-4 space-y-4 animate-fade-in">
              <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto shadow-lg shadow-amber-950/40">
                <Mail className="w-8 h-8 animate-bounce-subtle" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-lg font-display font-bold text-white tracking-wide">
                  {language === 'en' ? 'Check Your Inbox' : 'Periksa Kotak Masuk Email'}
                </h3>
                <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed">
                  {language === 'en'
                    ? 'We have sent an activation link to '
                    : 'Kami telah mengirimkan tautan aktivasi ke '}
                  <span className="font-mono font-bold text-amber-400">{unconfirmedEmail || email}</span>.
                  {language === 'en'
                    ? ' Please open the link in your email to confirm your account and start streaming.'
                    : ' Silakan klik tautan di email tersebut untuk mengonfirmasi akun Anda dan mulai menonton.'}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] text-slate-400 max-w-sm mx-auto leading-relaxed text-left space-y-1">
                <p className="font-semibold text-slate-300">💡 {language === 'en' ? 'Helpful Tips:' : 'Tips Bantuan:'}</p>
                <p>• {language === 'en' ? 'If the email does not appear in your inbox, check Spam / Junk or Promotions folder.' : 'Jika email tidak muncul di kotak masuk utama, periksa folder Spam atau tab Promosi.'}</p>
                <p>• {language === 'en' ? 'After clicking the confirmation link, return here and sign in.' : 'Setelah mengklik tautan konfirmasi di email, silakan kembali ke sini dan masuk.'}</p>
              </div>

              <div className="pt-2 space-y-2 max-w-sm mx-auto">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || isResendingConfirm}
                  onClick={handleResendConfirmation}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-white transition-all cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isResendingConfirm ? 'animate-spin text-amber-400' : ''}`} />
                  <span>
                    {resendCooldown > 0
                      ? `${language === 'en' ? 'Resend in' : 'Kirim ulang dalam'} ${resendCooldown}s`
                      : language === 'en' ? 'Resend Confirmation Email' : 'Kirim Ulang Email Konfirmasi'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    handleSwitchMode('signin');
                  }}
                  className="w-full py-2 px-4 rounded-xl text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  ← {language === 'en' ? 'Back to Sign In' : 'Kembali ke Halaman Masuk'}
                </button>
              </div>
            </div>
          )}

          {/* Google 1-Click Login (Sign In & Sign Up) */}
          {!isForgot && !isVerifyOtp && !isUpdatePassword && !isConfirmEmail && (
            <>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-bold text-sm shadow-md hover:shadow-lg transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>
                  {language === 'en' ? 'Continue with Google' : 'Lanjutkan dengan Google'}
                </span>
              </button>

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-[1px] bg-white/[0.08]" />
                <span className="text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                  {language === 'en' ? 'or register with email' : 'atau daftar dengan email'}
                </span>
                <div className="flex-1 h-[1px] bg-white/[0.08]" />
              </div>
            </>
          )}

          {/* ── PERSONALIZED AVATAR & PERSONA SELECTOR (SIGN UP ONLY) ── */}
          {isSignUp && (
            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {/* Avatar Preview Box */}
                  <div
                    className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${selectedPalette.gradient} p-0.5 border-2 border-[#181818] shadow-lg ${selectedPalette.shadow} flex items-center justify-center relative shrink-0 transition-transform hover:scale-105`}
                  >
                    <div className="w-full h-full rounded-[14px] flex items-center justify-center bg-black/25 backdrop-blur-xs select-none">
                      {selectedAvatarType === 'emoji' ? (
                        <span className="text-2xl filter drop-shadow-md">{selectedEmoji}</span>
                      ) : (
                        <span className="font-display font-black text-lg text-white tracking-wider">
                          {selectedInitials}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white">
                        {language === 'en' ? 'Streaming Persona' : 'Persona Profil'}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-medium">
                        {selectedPalette.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      @{username ? username.replace(/^@+/, '') : 'username'} ·{' '}
                      {selectedAvatarType === 'emoji' ? 'Icon Emoji' : 'Inisial Monogram'}
                    </p>
                  </div>
                </div>

                {/* Persona Action Buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleShufflePersona}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-all cursor-pointer active:scale-95 shadow-sm"
                    title={language === 'en' ? 'Shuffle avatar & colors' : 'Acak avatar & warna'}
                  >
                    <Dices className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-[11px]">{language === 'en' ? 'Shuffle' : 'Acak'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setShowAvatarPicker(!showAvatarPicker);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
                      showAvatarPicker
                        ? 'bg-red-600 text-white border-red-500 shadow-md'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {showAvatarPicker
                      ? language === 'en' ? 'Close' : 'Tutup'
                      : language === 'en' ? 'Edit' : 'Ubah'}
                  </button>
                </div>
              </div>

              {/* Expandable Avatar & Palette Customizer */}
              {showAvatarPicker && (
                <div className="pt-3 border-t border-white/[0.08] space-y-3 animate-fade-in">
                  {/* Avatar Type Switcher */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        setSelectedAvatarType('emoji');
                      }}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                        selectedAvatarType === 'emoji'
                          ? 'bg-white/15 border-white text-white'
                          : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Smile className="w-3.5 h-3.5 text-amber-400" />
                      <span>Emoji</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        setSelectedAvatarType('monogram');
                      }}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                        selectedAvatarType === 'monogram'
                          ? 'bg-white/15 border-white text-white'
                          : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Type className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Monogram</span>
                    </button>
                  </div>

                  {/* Emoji Quick Picker */}
                  {selectedAvatarType === 'emoji' ? (
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                        {language === 'en' ? 'Choose Emoji' : 'Pilih Ikon Emoji'}
                      </span>
                      <div className="grid grid-cols-8 gap-1">
                        {PROFILE_EMOJIS.slice(0, 16).map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              playClick();
                              setSelectedEmoji(em);
                            }}
                            className={`h-7 rounded-lg flex items-center justify-center text-base hover:bg-white/20 transition-all cursor-pointer ${
                              selectedEmoji === em ? 'bg-white/25 scale-110 shadow-sm' : 'bg-white/[0.03]'
                            }`}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                        {language === 'en' ? 'Choose Initials' : 'Pilih Inisial'}
                      </span>
                      <div className="grid grid-cols-5 gap-1">
                        {PROFILE_INITIALS.slice(0, 10).map((init) => (
                          <button
                            key={init}
                            type="button"
                            onClick={() => {
                              playClick();
                              setSelectedInitials(init);
                            }}
                            className={`h-7 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              selectedInitials === init
                                ? 'bg-white/25 text-white border border-white/40'
                                : 'bg-white/[0.03] text-slate-400 hover:text-white'
                            }`}
                          >
                            {init}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Color Palette Row */}
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5 flex items-center gap-1">
                      <Palette className="w-3 h-3 text-rose-400" />
                      <span>{language === 'en' ? 'Color Theme' : 'Tema Warna'}</span>
                    </span>
                    <div className="grid grid-cols-6 gap-1.5">
                      {PROFILE_PALETTES.slice(0, 6).map((p) => {
                        const isSelected = selectedPaletteId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              playClick();
                              setSelectedPaletteId(p.id);
                            }}
                            className={`h-6 rounded-lg bg-gradient-to-br ${p.gradient} flex items-center justify-center transition-all cursor-pointer hover:scale-105 ${
                              isSelected ? 'ring-2 ring-white scale-105' : 'opacity-80 hover:opacity-100'
                            }`}
                            title={p.name}
                          >
                            {isSelected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dynamic Form */}
          {!isConfirmEmail && (
            <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name & Username in 2 Columns on desktop when isSignUp */}
            {isSignUp && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Full Name */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between h-4">
                    <label className="text-xs font-semibold text-slate-300">
                      {language === 'en' ? 'Full Name' : 'Nama Lengkap'}
                    </label>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {language === 'en' ? 'Display' : 'Tampilan'}
                    </span>
                  </div>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={language === 'en' ? 'John Doe' : 'Budi Pratama'}
                      className="w-full h-10 pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] focus:border-red-500 focus:ring-1 focus:ring-red-500 text-sm text-white placeholder:text-slate-500 outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Username */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between h-4">
                    <label className="text-xs font-semibold text-slate-300">Username</label>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {language === 'en' ? 'Public ID' : 'ID Publik'}
                    </span>
                  </div>
                  <div className="relative">
                    <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                      placeholder="cinefan_01"
                      className="w-full h-10 pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] focus:border-red-500 focus:ring-1 focus:ring-red-500 text-sm text-white placeholder:text-slate-500 outline-none transition-all font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Email Address (Shown on signin, signup, forgot) */}
            {!isUpdatePassword && !isVerifyOtp && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] focus:border-red-500 focus:ring-1 focus:ring-red-500 text-sm text-white placeholder:text-slate-500 outline-none transition-all"
                  />
                </div>
              </div>
            )}

            {/* ── 2FA 6-DIGIT OTP INPUT (ONLY ON VERIFY-OTP) ── */}
            {isVerifyOtp && (
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-red-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{language === 'en' ? '6-Digit 2FA Security Code' : 'Kode Keamanan 2FA 6-Digit'}</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0 || isLoading}
                    className="text-[11px] font-semibold text-slate-400 hover:text-white disabled:opacity-40 flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <RotateCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                    <span>
                      {resendCooldown > 0
                        ? `${resendCooldown}s`
                        : language === 'en'
                        ? 'Resend Code'
                        : 'Kirim Ulang'}
                    </span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full text-center tracking-[0.4em] font-mono text-2xl font-bold py-3 rounded-xl bg-white/[0.05] border border-red-500/40 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 text-white placeholder:text-slate-600 outline-none transition-all"
                  />
                </div>
                <p className="text-[11px] text-slate-400 text-center">
                  {language === 'en'
                    ? `Enter the 6-digit code sent to ${email}`
                    : `Masukkan 6-digit kode keamanan yang terkirim ke ${email}`}
                </p>
              </div>
            )}

            {/* Primary Password Input (Hidden only on forgot password) */}
            {!isForgot && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">
                    {isUpdatePassword || isVerifyOtp
                      ? language === 'en' ? 'New Password' : 'Password Baru'
                      : 'Password'}
                  </label>
                  {!isSignUp && !isUpdatePassword && !isVerifyOtp && (
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('forgot')}
                      className="text-[11px] text-red-400 hover:text-red-300 font-semibold cursor-pointer transition-colors"
                    >
                      {language === 'en' ? 'Forgot password?' : 'Lupa password?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] focus:border-red-500 focus:ring-1 focus:ring-red-500 text-sm text-white placeholder:text-slate-500 outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Real-time Password Strength Meter */}
                {(isSignUp || isUpdatePassword || isVerifyOtp) && password.length > 0 && (
                  <div className="pt-1.5 space-y-1.5 animate-fade-in">
                    {/* Visual Segmented Strength Bar */}
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4].map((seg) => (
                        <div
                          key={seg}
                          className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                            passwordStrength.score >= seg
                              ? passwordStrength.color
                              : 'bg-white/10'
                          }`}
                        />
                      ))}
                      <span className="text-[10px] font-bold text-slate-400 ml-1.5">
                        {language === 'en' ? passwordStrength.labelEn : passwordStrength.labelId}
                      </span>
                    </div>

                    {/* Requirements Micro Checklist */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400 pt-0.5">
                      <span className={`flex items-center gap-1 ${passwordStrength.hasMinLength ? 'text-emerald-400' : ''}`}>
                        {passwordStrength.hasMinLength ? (
                          <Check className="w-3 h-3 stroke-[3]" />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                        )}
                        <span>{language === 'en' ? '8+ chars' : 'Min 8 karakter'}</span>
                      </span>
                      <span className={`flex items-center gap-1 ${passwordStrength.hasNumberOrSymbol ? 'text-emerald-400' : ''}`}>
                        {passwordStrength.hasNumberOrSymbol ? (
                          <Check className="w-3 h-3 stroke-[3]" />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                        )}
                        <span>{language === 'en' ? 'Number / Symbol' : 'Angka / Simbol'}</span>
                      </span>
                      <span className={`flex items-center gap-1 ${passwordStrength.hasUpperLower ? 'text-emerald-400' : ''}`}>
                        {passwordStrength.hasUpperLower ? (
                          <Check className="w-3 h-3 stroke-[3]" />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                        )}
                        <span>{language === 'en' ? 'Uppercase & lowercase' : 'Huruf besar & kecil'}</span>
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Confirm Password Input */}
            {(isSignUp || isUpdatePassword || isVerifyOtp) && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">
                    {language === 'en' ? 'Confirm Password' : 'Konfirmasi Password'}
                  </label>
                  {isPasswordMatch !== null && (
                    <span
                      className={`text-[11px] font-semibold flex items-center gap-1 animate-fade-in ${
                        isPasswordMatch ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {isPasswordMatch ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{language === 'en' ? 'Passwords match' : 'Password cocok'}</span>
                        </>
                      ) : (
                        <span>
                          {language === 'en' ? 'Does not match yet' : 'Konfirmasi belum cocok'}
                        </span>
                      )}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] focus:border-red-500 focus:ring-1 focus:ring-red-500 text-sm text-white placeholder:text-slate-500 outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Terms of Service & Privacy Policy Checkbox (Sign Up Only) */}
            {isSignUp && (
              <div className="pt-1">
                <div className="flex items-start gap-2.5 select-none">
                  <label className="relative flex items-center mt-0.5 cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={agreeTerms}
                      onChange={(e) => setAgreeTerms(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-4 h-4 rounded-md border border-white/20 bg-white/5 peer-checked:bg-red-600 peer-checked:border-red-500 flex items-center justify-center transition-all">
                      {agreeTerms && <Check className="w-3 h-3 text-white stroke-[3]" />}
                    </div>
                  </label>
                  <span className="text-xs text-slate-400 leading-snug">
                    {language === 'en' ? (
                      <>
                        <span
                          onClick={() => setAgreeTerms(!agreeTerms)}
                          className="cursor-pointer hover:text-slate-300"
                        >
                          I agree to the{' '}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            playClick();
                            setLegalTab('terms');
                          }}
                          className="text-red-400 font-semibold hover:underline hover:text-red-300 transition-colors cursor-pointer inline focus:outline-none"
                        >
                          Terms of Service
                        </button>{' '}
                        <span
                          onClick={() => setAgreeTerms(!agreeTerms)}
                          className="cursor-pointer hover:text-slate-300"
                        >
                          and{' '}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            playClick();
                            setLegalTab('privacy');
                          }}
                          className="text-red-400 font-semibold hover:underline hover:text-red-300 transition-colors cursor-pointer inline focus:outline-none"
                        >
                          Privacy Policy
                        </button>
                        .
                      </>
                    ) : (
                      <>
                        <span
                          onClick={() => setAgreeTerms(!agreeTerms)}
                          className="cursor-pointer hover:text-slate-300"
                        >
                          Saya menyetujui{' '}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            playClick();
                            setLegalTab('terms');
                          }}
                          className="text-red-400 font-semibold hover:underline hover:text-red-300 transition-colors cursor-pointer inline focus:outline-none"
                        >
                          Ketentuan Layanan
                        </button>{' '}
                        <span
                          onClick={() => setAgreeTerms(!agreeTerms)}
                          className="cursor-pointer hover:text-slate-300"
                        >
                          dan{' '}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            playClick();
                            setLegalTab('privacy');
                          }}
                          className="text-cyan-400 font-semibold hover:underline hover:text-cyan-300 transition-colors cursor-pointer inline focus:outline-none"
                        >
                          Kebijakan Privasi
                        </button>{' '}
                        <span
                          onClick={() => setAgreeTerms(!agreeTerms)}
                          className="cursor-pointer hover:text-slate-300"
                        >
                          Cinestream Nova.
                        </span>
                      </>
                    )}
                  </span>
                </div>
              </div>
            )}

            {/* Action Submit Button */}
            <button
              type="submit"
              disabled={isLoading || (isSignUp && !agreeTerms)}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#4F46E5] hover:from-[#0EA5E9] hover:to-[#6366F1] text-white font-bold text-sm tracking-wide shadow-lg shadow-cyan-950/50 hover:shadow-cyan-900/60 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-40 disabled:pointer-events-none mt-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{language === 'en' ? 'Processing...' : 'Memproses...'}</span>
                </>
              ) : (
                <span>
                  {isVerifyOtp
                    ? language === 'en'
                      ? 'Verify 2FA & Save New Password'
                      : 'Verifikasi 2FA & Simpan Password Baru'
                    : isForgot
                    ? language === 'en'
                      ? 'Send 2FA Security Code'
                      : 'Kirim Kode Keamanan 2FA'
                    : isUpdatePassword
                    ? language === 'en'
                      ? 'Save New Password'
                      : 'Simpan Password Baru'
                    : isSignUp
                    ? language === 'en'
                      ? 'Create Cinema Account'
                      : 'Daftar & Buat Profil'
                    : language === 'en'
                    ? 'Sign In'
                    : 'Masuk'}
                </span>
              )}
            </button>
          </form>
          )}

          {/* Footer Navigation Toggles */}
          {!isConfirmEmail && (
            <div className="text-center pt-2">
            {isVerifyOtp ? (
              <div className="flex items-center justify-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('forgot')}
                  className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Change Email' : 'Ganti Email'}</span>
                </button>
                <span className="text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('signin')}
                  className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  {language === 'en' ? 'Back to Sign In' : 'Kembali ke Masuk'}
                </button>
              </div>
            ) : isForgot ? (
              <button
                type="button"
                onClick={() => handleSwitchMode('signin')}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{language === 'en' ? 'Back to Sign In' : 'Kembali ke halaman Masuk'}</span>
              </button>
            ) : isUpdatePassword ? (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  closeAuthModal();
                }}
                className="text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                {language === 'en' ? 'Cancel' : 'Batal'}
              </button>
            ) : (
              <p className="text-xs text-slate-400">
                {isSignUp
                  ? language === 'en'
                    ? 'Already have an account?'
                    : 'Sudah punya akun?'
                  : language === 'en'
                  ? "Don't have an account yet?"
                  : 'Belum punya akun?'}
                <button
                  type="button"
                  onClick={() => handleSwitchMode(isSignUp ? 'signin' : 'signup')}
                  className="ml-1.5 text-red-400 hover:text-red-300 font-bold underline underline-offset-2 cursor-pointer transition-colors"
                >
                  {isSignUp
                    ? language === 'en'
                      ? 'Sign In'
                      : 'Masuk di sini'
                    : language === 'en'
                    ? 'Create one'
                    : 'Daftar gratis'}
                </button>
              </p>
            )}
          </div>
          )}
        </div>
      </div>

      {/* ── Interactive Legal Modal (Terms of Service / Privacy Policy) ── */}
      {legalTab && (
        <LegalModal
          isOpen={Boolean(legalTab)}
          initialTab={legalTab}
          onClose={() => setLegalTab(null)}
        />
      )}
    </div>
  );
};
