import React from 'react';
import {
  Compass,
  Calendar,
  HelpCircle,
  LifeBuoy,
  UserCheck,
  LogIn,
  LogOut,
  Bell,
  Building2,
  Search,
} from 'lucide-react';
import type { SupportedLocale } from '../../types/amaro';
import { useCountriesRegistry } from '../../data/lightCountriesRegistry';
import type { CountryOperationalState } from '../../data/unCountries';
import { PWAInstallButton } from './PWAControls';

export type MainTab =
  | 'explorer'
  | 'journey'
  | 'assistant'
  | 'rescue'
  | 'promote'
  | 'workspace';

export type AmaroTab = MainTab;

interface AmaroHeaderProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  locale: SupportedLocale;
  selectedCountryCode?: string;
  onSelectCountry?: (code: string) => void;
  entryMode?: 'home' | 'country' | 'locked_country';
  onGoHome?: () => void;
  countryOperationalStates?: Record<string, CountryOperationalState>;
  isAdmin?: boolean;
  isAdminPreview?: boolean;
  onAdminPreviewCountry?: (code: string) => void;
  isSignedIn: boolean;
  isSigningIn: boolean;
  unreadNotifications: number;
  muteNonEssential?: boolean;
  onToggleMuteNonEssential?: () => void;
  smartJourneyCtaLabel?: string;
  onSmartJourneyCta?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenGlobalSearch?: () => void;
  onOpenNotifications?: () => void;
}

export const AmaroHeader: React.FC<AmaroHeaderProps> = ({
  activeTab,
  onSelectTab,
  locale,
  selectedCountryCode = 'CI',
  entryMode = 'country',
  isSignedIn,
  isSigningIn,
  unreadNotifications,
  onSignIn,
  onSignOut,
  onOpenGlobalSearch,
  onOpenNotifications,
}) => {
  const countriesRegistry = useCountriesRegistry(selectedCountryCode);
  const currentCountry =
    countriesRegistry.find((c) => c.code === selectedCountryCode) ||
    countriesRegistry.find((c) => c.code === 'CI') ||
    countriesRegistry[0];
  const countryName = locale === 'fr' ? currentCountry.nameFr : currentCountry.nameEn;

  const navItems: Array<{
    id: MainTab;
    labelFr: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'explorer',
      labelFr: 'Accueil',
      labelEn: 'Home',
      icon: Compass,
    },
    {
      id: 'journey',
      labelFr: 'Mon séjour',
      labelEn: 'My trip',
      icon: Calendar,
      badge: unreadNotifications > 0 ? unreadNotifications : undefined,
    },
    {
      id: 'assistant',
      labelFr: 'Aide',
      labelEn: 'Help',
      icon: HelpCircle,
    },
    {
      id: 'promote',
      labelFr: 'Pro',
      labelEn: 'Pro',
      icon: Building2,
    },
    {
      id: 'rescue',
      labelFr: 'Urgence',
      labelEn: 'Emergency',
      icon: LifeBuoy,
    },
    {
      id: 'workspace',
      labelFr: 'Compte',
      labelEn: 'Account',
      icon: UserCheck,
    },
  ];

  return (
    <>
      <header className="no-print sticky top-0 z-40 bg-[#071826]/95 backdrop-blur-md text-white border-b border-teal-900/50 shadow-sm max-w-full overflow-x-clip">
        <div className="h-[2.5px] w-full amaro-tricolor-line" aria-hidden="true" />
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 lg:py-0 lg:min-h-[60px] flex items-center justify-between gap-3">
          <div className="min-h-[44px] flex items-center gap-2.5 min-w-0 shrink">
            <img
              src="/amaro-emblem.png"
              alt="Logo AMARO.VOYAGE"
              className="h-9 sm:h-10 w-auto object-contain shrink-0 select-none transition-transform duration-200 hover:scale-105"
            />
            <div className="leading-tight min-w-0">
              <span className="block font-display font-bold text-sm sm:text-base tracking-wide text-white truncate">
                AMARO<span className="text-amber-400">.VOYAGE</span>
              </span>
              <span className="hidden sm:block text-xs text-teal-200/85 truncate">
                {entryMode === 'locked_country'
                  ? locale === 'fr'
                    ? 'Destination en préparation'
                    : 'Destination in preparation'
                  : countryName}
              </span>
            </div>
          </div>

          {/* Desktop Navigation — Unified 6 items */}
          <nav
            aria-label={locale === 'fr' ? 'Navigation principale' : 'Primary navigation'}
            className="hidden lg:flex items-center gap-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white/10 text-amber-300 shadow-xs'
                      : 'text-slate-200 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      item.id === 'rescue'
                        ? 'text-rose-400'
                        : item.id === 'promote'
                        ? 'text-amber-400'
                        : isActive
                        ? 'text-amber-300'
                        : 'text-teal-300/80'
                    }`}
                  />
                  <span>{locale === 'fr' ? item.labelFr : item.labelEn}</span>
                  {item.badge ? (
                    <span className="ml-0.5 px-1.5 py-0.5 text-[11px] font-bold rounded-md bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0.5 inset-x-3 h-[2px] rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-teal-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Search, Auth & Notification Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenGlobalSearch && (
              <button
                type="button"
                onClick={onOpenGlobalSearch}
                title={
                  locale === 'fr'
                    ? 'Rechercher une prestation'
                    : 'Search services'
                }
                aria-label={
                  locale === 'fr'
                    ? 'Rechercher parmi toutes les prestations'
                    : 'Search all services'
                }
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 hover:text-amber-200 transition-all duration-150 active:scale-95"
              >
                <Search className="w-4 h-4" />
              </button>
            )}
            <PWAInstallButton locale={locale} />
            {isSignedIn && onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                title="Ouvrir mes notifications AMARO"
                aria-label={`Notifications AMARO (${unreadNotifications} non lue(s))`}
                className="relative min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 rounded-lg text-xs border bg-white/5 hover:bg-white/15 border-white/15 text-slate-100 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                  </span>
                )}
              </button>
            )}

            {isSignedIn ? (
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                <span>{locale === 'fr' ? 'Déconnexion' : 'Sign out'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 disabled:opacity-60 transition-all shadow-sm whitespace-nowrap active:scale-95"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {isSigningIn
                    ? locale === 'fr'
                      ? 'Connexion...'
                      : 'Signing in...'
                    : locale === 'fr'
                    ? 'Connexion'
                    : 'Sign in'}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation — Strictly 6 tabs: Accueil, Mon séjour, Aide, Pro, Urgence, Compte */}
      <nav
        aria-label={locale === 'fr' ? 'Navigation mobile' : 'Mobile navigation'}
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#071826]/95 backdrop-blur-md border-t border-teal-900/50 px-1 py-1 grid grid-cols-6 gap-0.5"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative min-h-[48px] flex flex-col items-center justify-center py-1 rounded-md text-xs font-medium transition-colors ${
                isActive ? 'text-amber-300 bg-white/10' : 'text-slate-300'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-[2px] rounded-full bg-amber-400"
                />
              )}
              <Icon
                className={`w-4 h-4 mb-0.5 shrink-0 ${
                  item.id === 'rescue' && !isActive ? 'text-rose-400' : ''
                }`}
              />
              <span className="truncate max-w-full px-0.5 leading-tight text-[11px]">
                {locale === 'fr' ? item.labelFr : item.labelEn}
              </span>
              {item.badge ? (
                <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-slate-950 text-xs font-bold flex items-center justify-center leading-none tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>
    </>
  );
};
