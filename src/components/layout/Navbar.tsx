import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Menu,
  X,
  Globe,
  SlidersHorizontal,
  Shield,
  Users,
  Dices,
  Calendar,
  ChevronDown,
  Tv,
} from 'lucide-react';
import { useWatchlist } from '../../context/WatchlistContext';
import { useUserProfile } from '../../context/UserProfileContext';
import { useAuth } from '../../context/AuthContext';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWatchParty } from '../../context/WatchPartyContext';
import { ProfileDropdown } from '../profile/ProfileDropdown';
import { BroadcastBanner } from './BroadcastBanner';
import { getTabUrl } from '../../utils/navigation';
import { isAdminUser } from '../../utils/admin';
import type { ModalSearchSource } from '../search/SearchModal';
import { MoodPickerModal } from '../discovery/MoodPickerModal';
import type { MediaItem } from '../../types/media';

interface NavbarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  onOpenSearch: (source?: ModalSearchSource) => void;
  onOpenWatchParty?: () => void;
  onPlayMedia?: (media: MediaItem) => void;
  isTheaterMode?: boolean;
  watchlistCount?: number;
  isHidden?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  onOpenSearch: _onOpenSearch,
  onOpenWatchParty: _onOpenWatchParty,
  onPlayMedia,
  isTheaterMode = false,
  watchlistCount,
  isHidden = false,
}) => {
  const { watchlist, historyItems } = useWatchlist();
  const { profile, activePalette } = useUserProfile();
  const { user } = useAuth();
  const { playClick, playHover } = useSound();
  const { language, toggleLanguage, t } = useLanguage();
  const { publicRooms } = useWatchParty();
  const liveRoomsCount = publicRooms?.length || 0;
  const isAdmin = isAdminUser(user, profile as any);
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [showMoodPicker, setShowMoodPicker] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const profileTriggerRef = useRef<HTMLButtonElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    };
    if (isMoreOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMoreOpen]);

  const completedCount = historyItems.filter((h) => h.completed).length;
  const inProgressCount = historyItems.filter((h) => !h.completed).length;

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 30);
      setIsMoreOpen(false);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Track active overlay to hide background floating search bars
  useEffect(() => {
    if (mobileMenuOpen || isProfileOpen || isMoreOpen) {
      document.body.setAttribute('data-nav-overlay-open', 'true');
    } else {
      document.body.removeAttribute('data-nav-overlay-open');
    }
    return () => {
      document.body.removeAttribute('data-nav-overlay-open');
    };
  }, [mobileMenuOpen, isProfileOpen, isMoreOpen]);

  const navLinks = [
    {
      id: 'home',
      label: t('navHome'),
      fullLabel: t('navHome'),
    },
    {
      id: 'advanced-search',
      label: language === 'en' ? 'Explore' : 'Jelajahi',
      fullLabel: t('navAdvancedSearch'),
    },
    {
      id: 'networks',
      label: 'Networks',
      fullLabel: 'Networks',
    },
    {
      id: 'watchlist',
      label: t('navWatchlist'),
      fullLabel: t('navWatchlist'),
      count: watchlistCount !== undefined ? watchlistCount : watchlist.length,
    },
    {
      id: 'watched',
      label: t('navWatched'),
      fullLabel: t('navWatched'),
      count: completedCount,
    },
    {
      id: 'history',
      label: language === 'en' ? 'History' : 'Riwayat',
      fullLabel: t('navHistory'),
      count: inProgressCount,
    },
    {
      id: 'schedule',
      label: language === 'en' ? 'Schedule' : 'Jadwal',
      fullLabel: language === 'en' ? 'Airing Schedule' : 'Jadwal Tayang',
    },
    {
      id: 'watch-party',
      label: language === 'en' ? 'Watch Party' : 'Nobar',
      fullLabel: t('partyTitle'),
      count: liveRoomsCount,
    },
    {
      id: 'releases',
      label: language === 'en' ? 'Releases' : 'Pembaruan',
      fullLabel: language === 'en' ? 'Release History' : 'Riwayat Pembaruan',
    },
  ];

  const primaryNavLinks = navLinks.slice(0, 5);
  const secondaryNavLinks = navLinks.slice(5);
  const isSecondaryActive = secondaryNavLinks.some((l) => l.id === activeTab);
  const secondaryBadgeCount = secondaryNavLinks.reduce((acc, curr) => acc + (curr.count || 0), 0);

  return (
    <>
    <header
      className={`fixed z-50 transition-all duration-500 ${
        isScrolled
          ? 'top-2 sm:top-3 left-1/2 -translate-x-1/2 w-[calc(100vw-1.5rem)] lg:w-max max-w-[96vw] bg-[#090b10]/95 backdrop-blur-2xl border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.9),inset_0_1px_1px_rgba(255,255,255,0.2)] rounded-2xl lg:rounded-full px-4 sm:px-6 lg:px-7 py-2'
          : 'top-0 inset-x-0 bg-gradient-to-b from-[#07080c] via-[#07080c]/90 to-transparent pb-3 sm:pb-4'
      } ${
        isHidden
          ? 'opacity-0 -translate-y-full pointer-events-none'
          : isTheaterMode
          ? 'opacity-20 blur-sm hover:opacity-100 hover:[filter:none] pointer-events-none hover:pointer-events-auto'
          : ''
      }`}
      style={
        !isScrolled
          ? { paddingTop: 'calc(env(safe-area-inset-top, 0px) + 14px)' }
          : undefined
      }
    >
      <div
        className={`w-full lg:w-max max-w-[96vw] mx-auto flex items-center justify-between lg:justify-center gap-2 sm:gap-4 lg:gap-5 xl:gap-6 2xl:gap-8 ${
          isScrolled ? '' : 'px-4 sm:px-6 lg:px-8'
        }`}
      >
        {/* Brand Logo - Left Column */}
        <div className="flex items-center justify-start shrink-0">
          <a
            href="/"
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
              e.preventDefault();
              playClick();
              onSelectTab('home');
            }}
            onMouseEnter={playHover}
            className="flex items-center gap-2.5 sm:gap-3 cursor-pointer select-none group no-underline text-inherit shrink-0"
          >
            <div className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#ff1f2c] via-[#E50914] to-[#8f040b] flex items-center justify-center shadow-[0_0_24px_rgba(229,9,20,0.55),inset_0_1px_0_rgba(255,255,255,0.35)] border border-white/15 group-hover:scale-105 transition-transform duration-300 shrink-0">
              <Play className="w-4 h-4 text-white fill-white ml-0.5 drop-shadow" />
            </div>

            <div className="flex flex-col">
              <span className="font-display font-black text-lg sm:text-xl xl:text-2xl 2xl:text-[28px] tracking-[0.04em] text-white leading-none uppercase drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] whitespace-nowrap">
                CINE<span className="text-[#E50914]">STREAM</span>
              </span>
              <span className="hidden xl:inline-block text-[8px] font-mono font-semibold tracking-[0.28em] text-[#ff4d57] uppercase mt-0.5">
                IMAX • CRIMSON EDITION
              </span>
            </div>
          </a>
        </div>

        {/* Desktop Navigation Links - Sculpted Segmented Glass Capsule */}
        <nav
          className={`hidden lg:flex items-center justify-center gap-0.5 xl:gap-1 2xl:gap-1.5 shrink-0 p-1 rounded-full bg-white/[0.06] border border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] ${
            isScrolled ? '' : 'backdrop-blur-xl'
          }`}
        >
          {/* Primary Links (always visible on lg and above) */}
          {primaryNavLinks.map((link) => {
            const isActive = activeTab === link.id;
            const targetUrl = getTabUrl(link.id);
            return (
              <a
                key={link.id}
                href={targetUrl}
                title={link.fullLabel || link.label}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
                  e.preventDefault();
                  playClick();
                  onSelectTab(link.id);
                }}
                onMouseEnter={playHover}
                className={`relative px-3 xl:px-3.5 2xl:px-4 py-1.5 rounded-full text-[11.5px] xl:text-xs 2xl:text-[13px] tracking-wide transition-all duration-300 flex items-center gap-1.5 no-underline cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-white font-bold bg-gradient-to-r from-[#E50914] to-[#b80710] shadow-[0_4px_16px_rgba(229,9,20,0.45),inset_0_1px_0_rgba(255,255,255,0.25)]'
                    : 'text-slate-300 hover:text-white font-medium hover:bg-white/[0.06]'
                }`}
              >
                {link.id === 'advanced-search' && (
                  <SlidersHorizontal className={`w-3 h-3 xl:w-3.5 xl:h-3.5 ${isActive ? 'text-white' : 'text-[#ff4d57]'}`} />
                )}
                {link.id === 'networks' && (
                  <Tv className={`w-3 h-3 xl:w-3.5 xl:h-3.5 ${isActive ? 'text-white' : 'text-[#ff4d57]'}`} />
                )}
                <span className="hidden 3xl:inline">{link.fullLabel || link.label}</span>
                <span className="3xl:hidden">{link.label}</span>

                {link.count !== undefined && link.count > 0 ? (
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold leading-none ${
                      isActive ? 'bg-black/35 text-white border border-white/25' : 'bg-white/15 text-white'
                    }`}
                  >
                    {link.count}
                  </span>
                ) : null}
              </a>
            );
          })}

          {/* Secondary Links for Ultra-Wide Desktop (2xl and above) */}
          <div className="hidden 2xl:flex items-center gap-0.5 xl:gap-1 2xl:gap-1.5 shrink-0">
            {secondaryNavLinks.map((link) => {
              const isActive = activeTab === link.id;
              const targetUrl = getTabUrl(link.id);
              return (
                <a
                  key={link.id}
                  href={targetUrl}
                  title={link.fullLabel || link.label}
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
                    e.preventDefault();
                    playClick();
                    onSelectTab(link.id);
                  }}
                  onMouseEnter={playHover}
                  className={`relative px-3 xl:px-3.5 2xl:px-4 py-1.5 rounded-full text-[11.5px] xl:text-xs 2xl:text-[13px] tracking-wide transition-all duration-300 flex items-center gap-1.5 no-underline cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-white font-bold bg-gradient-to-r from-[#E50914] to-[#b80710] shadow-[0_4px_16px_rgba(229,9,20,0.45),inset_0_1px_0_rgba(255,255,255,0.25)]'
                      : 'text-slate-300 hover:text-white font-medium hover:bg-white/[0.06]'
                  }`}
                >
                  {link.id === 'schedule' && (
                    <Calendar className={`w-3 h-3 xl:w-3.5 xl:h-3.5 ${isActive ? 'text-white' : 'text-[#ff4d57]'}`} />
                  )}
                  {link.id === 'watch-party' && (
                    <Users className={`w-3 h-3 xl:w-3.5 xl:h-3.5 ${isActive ? 'text-white' : liveRoomsCount > 0 ? 'text-emerald-400' : 'text-slate-400'}`} />
                  )}
                  <span className="hidden 3xl:inline">{link.fullLabel || link.label}</span>
                  <span className="3xl:hidden">{link.label}</span>

                  {link.id === 'watch-party' && liveRoomsCount > 0 ? (
                    <span className="flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-full font-bold leading-none bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400"></span>
                      </span>
                      {liveRoomsCount}
                    </span>
                  ) : link.count !== undefined && link.count > 0 ? (
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold leading-none ${
                        isActive ? 'bg-black/35 text-white border border-white/25' : 'bg-white/15 text-white'
                      }`}
                    >
                      {link.count}
                    </span>
                  ) : null}
                </a>
              );
            })}
          </div>

          {/* Compact "Lainnya / More" Dropdown for Tablets & Standard Desktop (< 2xl) */}
          <div ref={moreMenuRef} className="relative 2xl:hidden flex items-center">
            <button
              type="button"
              onClick={() => {
                playClick();
                setIsMoreOpen((prev) => !prev);
              }}
              onMouseEnter={playHover}
              className={`relative px-2.5 py-1.5 rounded-full text-[11.5px] xl:text-xs tracking-normal transition-all duration-200 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                isSecondaryActive || isMoreOpen
                  ? 'text-white font-bold bg-white/15 shadow-sm'
                  : 'text-slate-300 hover:text-white font-medium hover:bg-white/[0.08]'
              }`}
            >
              <span>{language === 'en' ? 'More' : 'Lainnya'}</span>
              <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${isMoreOpen ? 'rotate-180 text-white' : 'text-slate-400'}`} />

              {/* Dot badge if active or secondary items have counts */}
              {secondaryBadgeCount > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#E50914] animate-pulse" />
              )}
              {isSecondaryActive && (
                <span className="absolute bottom-0 inset-x-2 h-[2px] bg-[#E50914] rounded-full" />
              )}
            </button>

            {/* Dropdown Menu */}
            {isMoreOpen && (
              <div className="absolute top-full left-0 mt-2 min-w-[200px] rounded-xl bg-[#141414]/95 backdrop-blur-2xl border border-white/10 shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                {secondaryNavLinks.map((link) => {
                  const isActive = activeTab === link.id;
                  const targetUrl = getTabUrl(link.id);
                  return (
                    <a
                      key={link.id}
                      href={targetUrl}
                      onClick={(e) => {
                        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
                        e.preventDefault();
                        playClick();
                        setIsMoreOpen(false);
                        onSelectTab(link.id);
                      }}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-all no-underline cursor-pointer ${
                        isActive
                          ? 'bg-[#E50914] text-white font-bold shadow-md'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {link.id === 'schedule' && (
                          <Calendar className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-violet-400'}`} />
                        )}
                        {link.id === 'watch-party' && (
                          <Users className={`w-3.5 h-3.5 ${isActive ? 'text-white' : liveRoomsCount > 0 ? 'text-emerald-400' : 'text-slate-400'}`} />
                        )}
                        <span>{link.fullLabel || link.label}</span>
                      </div>

                      {link.id === 'watch-party' && liveRoomsCount > 0 ? (
                        <span className="flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-full font-bold bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
                          {liveRoomsCount}
                        </span>
                      ) : link.count !== undefined && link.count > 0 ? (
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${isActive ? 'bg-white text-black' : 'bg-white/20 text-white'}`}>
                          {link.count}
                        </span>
                      ) : null}
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right Controls - Right Column */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 justify-self-end">
          {/* Mood Picker / Surprise Me */}
          <button
            onClick={() => { playClick(); setShowMoodPicker(true); }}
            onMouseEnter={playHover}
            aria-label={language === 'en' ? 'Surprise Me — Mood Picker' : 'Kejutkan Aku — Mood Picker'}
            title={language === 'en' ? 'Surprise Me — Mood Picker' : 'Kejutkan Aku — Mood Picker'}
            className="hidden sm:flex items-center justify-center gap-1.5 h-8.5 w-8.5 3xl:w-auto px-0 3xl:px-3.5 rounded-full bg-white/[0.04] hover:bg-[#E50914]/20 border border-white/10 hover:border-[#E50914]/50 text-red-100 transition-all text-xs font-semibold shadow-sm cursor-pointer active:scale-95 shrink-0"
          >
            <Dices className="w-3.5 h-3.5 text-[#ff4d57] shrink-0" />
            <span className="hidden 3xl:inline font-bold whitespace-nowrap">
              {language === 'en' ? 'Surprise Me' : 'Kejutkan Aku'}
            </span>
          </button>

          {/* Language Selector Toggle (ID / EN) */}
          <button
            onClick={() => {
              playClick();
              toggleLanguage();
            }}
            onMouseEnter={playHover}
            aria-label={t('switchLang')}
            className="flex items-center justify-center gap-1 h-8.5 px-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/15 hover:border-[#E50914]/55 text-xs transition-all text-white group shrink-0 cursor-pointer"
            title={language === 'id' ? 'Switch to English' : 'Ganti ke Bahasa Indonesia'}
          >
            <Globe className="w-3.5 h-3.5 text-[#ff4d57] group-hover:rotate-12 transition-transform duration-300 shrink-0" />
            <span className="font-mono text-[11px] font-black tracking-wider text-white">
              {language.toUpperCase()}
            </span>
          </button>

          {/* Exclusive Admin Quick Access (ONLY for Verified Admins) */}
          {isAdmin && (
            <button
              onClick={() => {
                playClick();
                onSelectTab('admin');
              }}
              onMouseEnter={playHover}
              className={`hidden sm:flex items-center justify-center gap-1.5 h-8 w-8 2xl:w-auto px-0 2xl:px-2.5 rounded-full text-xs font-bold transition-all border cursor-pointer shrink-0 ${
                activeTab === 'admin'
                  ? 'bg-[#E50914] text-white border-[#E50914] shadow-lg shadow-red-950/40'
                  : 'bg-red-950/40 hover:bg-red-900/60 text-red-200 border-red-500/40 hover:border-red-500/70'
              }`}
              title="Admin Command Center"
            >
              <Shield className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="hidden 2xl:inline text-[11px] uppercase tracking-wider font-mono">Admin</span>
            </button>
          )}

          {/* Unique Per-Device Profile Avatar Button */}
          <div className="relative shrink-0">
            <button
              ref={profileTriggerRef}
              data-profile-trigger="true"
              onClick={() => {
                playClick();
                setMobileMenuOpen(false);
                setIsProfileOpen((prev) => !prev);
              }}
              onMouseEnter={playHover}
              className={`w-8 h-8 rounded-lg bg-gradient-to-br ${activePalette.gradient} p-0.5 shadow-md ${activePalette.shadow} hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center select-none border ${activePalette.border}`}
              title={user ? `${profile.name || 'Member'} (${language === 'en' ? 'Click to manage profile' : 'Klik untuk kelola profil'})` : (language === 'en' ? 'Guest Profile' : 'Profil Tamu')}
            >
              <div className="w-full h-full rounded-[6px] flex items-center justify-center bg-black/15 backdrop-blur-xs text-white">
                {profile.avatarType === 'monogram' && profile.initials ? (
                  <span className="font-display font-black text-[11px] tracking-wider drop-shadow-xs">
                    {profile.initials}
                  </span>
                ) : (
                  <span className="text-sm leading-none drop-shadow-xs">
                    {profile.emoji || '🍿'}
                  </span>
                )}
              </div>
            </button>

            {/* Profile Dropdown Card */}
            <ProfileDropdown
              isOpen={isProfileOpen}
              onClose={() => setIsProfileOpen(false)}
              onSelectTab={onSelectTab}
              triggerRef={profileTriggerRef}
            />
          </div>

          {/* Mobile Menu Toggle Button */}
          <button
            onClick={() => {
              setIsProfileOpen(false);
              setMobileMenuOpen((prev) => !prev);
            }}
            aria-label={mobileMenuOpen ? 'Close Menu' : 'Open Menu'}
            className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg bg-white/[0.04] border border-white/[0.08] text-slate-300 hover:text-white transition-colors shrink-0"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Global Broadcast Announcement Banner */}
      <BroadcastBanner />

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-white/[0.08] bg-[#141414]/98 backdrop-blur-3xl px-6 py-5 space-y-2 mt-2">
          {/* Mobile Profile Card Header */}
          <div
            onClick={() => {
              playClick();
              setMobileMenuOpen(false);
              setIsProfileOpen(true);
            }}
            className="flex items-center justify-between p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] cursor-pointer transition-all mb-3"
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl bg-gradient-to-br ${activePalette.gradient} p-0.5 shadow-md ${activePalette.shadow} flex items-center justify-center shrink-0 border ${activePalette.border}`}
              >
                <div className="w-full h-full rounded-[10px] flex items-center justify-center bg-black/20 text-white">
                  {profile.avatarType === 'monogram' && profile.initials ? (
                    <span className="font-display font-black text-xs tracking-wider">
                      {profile.initials}
                    </span>
                  ) : (
                    <span className="text-base leading-none">
                      {profile.emoji || '🍿'}
                    </span>
                  )}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate max-w-[180px]">
                  {user && profile.name ? profile.name : (language === 'en' ? 'Guest' : 'Tamu')}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  {user && profile.username ? `@${profile.username}` : (language === 'en' ? 'Guest Mode' : 'Mode Tamu')}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-bold text-white/80 bg-white/10 px-2.5 py-1 rounded-full border border-white/10">
              {language === 'en' ? 'Manage' : 'Kelola'}
            </span>
          </div>
          {navLinks.map((link) => {
            const targetUrl = getTabUrl(link.id);
            return (
              <a
                key={link.id}
                href={targetUrl}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
                  e.preventDefault();
                  playClick();
                  onSelectTab(link.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-md text-sm transition-all no-underline cursor-pointer ${
                  activeTab === link.id
                    ? 'bg-[#E50914] text-white font-bold shadow-md'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {link.id === 'advanced-search' && (
                    <SlidersHorizontal className="w-4 h-4 text-white" />
                  )}
                  {link.id === 'networks' && (
                    <Tv className={`w-4 h-4 ${activeTab === link.id ? 'text-white' : 'text-[#ff4d57]'}`} />
                  )}
                  {link.id === 'schedule' && (
                    <Calendar className="w-4 h-4 text-violet-400" />
                  )}
                  {link.id === 'watch-party' && (
                    <Users className="w-4 h-4 text-violet-400" />
                  )}
                  <span>{link.label}</span>
                </div>
                {link.id === 'watch-party' && liveRoomsCount > 0 ? (
                  <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/25 text-emerald-300 border border-emerald-400/30">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400"></span>
                    </span>
                    {liveRoomsCount} Live
                  </span>
                ) : link.count !== undefined && link.count > 0 ? (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-brand-crimson text-white">
                    {link.count}
                  </span>
                ) : null}
              </a>
            );
          })}

          {/* Mood Picker / Surprise Me (Mobile Drawer) */}
          <button
            onClick={() => {
              playClick();
              setMobileMenuOpen(false);
              setShowMoodPicker(true);
            }}
            className="w-full flex items-center justify-between px-4 py-3 rounded-md text-sm font-semibold transition-all cursor-pointer bg-gradient-to-r from-amber-500/15 via-orange-500/15 to-red-500/15 border border-amber-500/30 text-amber-200 hover:text-white hover:bg-amber-500/25"
          >
            <div className="flex items-center gap-2.5">
              <Dices className="w-4 h-4 text-amber-400 animate-spin-once" />
              <span>{language === 'en' ? 'Mood Picker — Surprise Me!' : 'Mood Picker — Kejutkan Aku!'}</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
              🎲 {language === 'en' ? 'Spin' : 'Putar'}
            </span>
          </button>

          {/* Exclusive Admin Quick Access (Mobile Drawer, ONLY for Admins) */}
          {isAdmin && (
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                playClick();
                onSelectTab('admin');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-md text-sm transition-all no-underline cursor-pointer border ${
                activeTab === 'admin'
                  ? 'bg-[#E50914] text-white font-bold shadow-md border-red-600'
                  : 'bg-red-950/30 text-red-200 border-red-500/30 hover:bg-red-900/40'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-amber-400" />
                <span className="font-bold">Admin Command Center</span>
              </div>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-red-500/20 text-red-300">
                PRO
              </span>
            </a>
          )}

          {/* Mobile Language Switcher */}
          <button
            onClick={() => {
              playClick();
              toggleLanguage();
            }}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm transition-all text-slate-300 hover:bg-white/5 border border-white/5 mt-1"
          >
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-brand-champagne" />
              <span>{language === 'id' ? 'Bahasa Indonesia (ID)' : 'English (EN)'}</span>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-brand-gold/15 text-brand-gold font-bold">
              {language === 'id' ? 'Ganti ke EN' : 'Switch to ID'}
            </span>
          </button>
        </div>
      )}
    </header>
    {showMoodPicker && (
      <MoodPickerModal
        onClose={() => setShowMoodPicker(false)}
        onSelectMedia={onPlayMedia}
      />
    )}
  </>
  );
};
