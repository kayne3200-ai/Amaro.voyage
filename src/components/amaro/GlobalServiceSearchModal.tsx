import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Search,
  ShieldCheck,
  X,
  ArrowRight,
  Building2,
} from 'lucide-react';
import type {
  CatalogueItem,
  CurrencyCode,
  LocaleCode,
  ServiceCategory,
} from '../../types/amaro';
import { TRANSLATIONS } from '../../i18n/translations';
import { isAmaroOwnAssistanceOffer } from '../../data/amaroGovernanceDefaults';
import { convertCurrencyIndicative } from '../../lib/offerEngine';
import { isCountryOpen, type CountryOperationalState } from '../../data/unCountries';

function convertDisplayPrice(
  amount: number,
  from: string,
  to: CurrencyCode,
  rates?: Record<'EUR' | 'XOF' | 'USD', number>
): string {
  const normalizedFrom = String(from || 'XOF').trim().toUpperCase();
  const normalizedTo = String(to || 'XOF').trim().toUpperCase();
  const displayFrom = normalizedFrom === 'XOF' ? 'FCFA' : normalizedFrom;
  if (normalizedFrom === normalizedTo) {
    return `${Math.round(amount).toLocaleString('fr-FR')} ${displayFrom}`;
  }
  const converted = convertCurrencyIndicative(amount, normalizedFrom, normalizedTo, rates);
  const displayTo = normalizedTo === 'XOF' ? 'FCFA' : normalizedTo;
  const formatted =
    normalizedTo === 'XOF' || normalizedTo === 'XAF'
      ? Math.round(converted).toLocaleString('fr-FR')
      : converted.toFixed(2);
  return `${Math.round(amount).toLocaleString('fr-FR')} ${displayFrom} (≈ ${formatted} ${displayTo})`;
}

interface GlobalServiceSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  catalogue: CatalogueItem[];
  selectedCountryCode: string;
  countryOperationalStates?: Record<string, CountryOperationalState>;
  isAdmin: boolean;
  isAdminPreview?: boolean;
  allowDemoData?: boolean;
  currency: CurrencyCode;
  rates?: Record<'EUR' | 'XOF' | 'USD', number>;
  locale: LocaleCode;
  onSelectService: (item: CatalogueItem) => void;
}

const QUICK_CATEGORIES: Array<{ id: ServiceCategory | 'all'; labelFr: string; labelEn: string }> = [
  { id: 'all', labelFr: 'Tout', labelEn: 'All' },
  { id: 'accommodation', labelFr: 'Hébergement', labelEn: 'Stays' },
  { id: 'transport', labelFr: 'Transport', labelEn: 'Transport' },
  { id: 'site', labelFr: 'Sites', labelEn: 'Sites' },
  { id: 'restaurant', labelFr: 'Tables', labelEn: 'Dining' },
  { id: 'wellness', labelFr: 'Bien-être', labelEn: 'Wellness' },
  { id: 'translation', labelFr: 'Guides', labelEn: 'Guides' },
  { id: 'shopping', labelFr: 'Artisanat', labelEn: 'Crafts' },
];

export const GlobalServiceSearchModal: React.FC<GlobalServiceSearchModalProps> = ({
  isOpen,
  onClose,
  catalogue,
  selectedCountryCode,
  countryOperationalStates,
  isAdmin,
  isAdminPreview,
  allowDemoData = false,
  currency,
  rates,
  locale,
  onSelectService,
}) => {
  const [query, setQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<ServiceCategory | 'all'>('all');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const t = TRANSLATIONS[locale] || TRANSLATIONS.fr;

  useEffect(() => {
    if (!isOpen) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const pool = useMemo(() => {
    const canView =
      isAdmin ||
      isAdminPreview ||
      isCountryOpen(selectedCountryCode, countryOperationalStates, isAdmin);
    if (!canView) return [];
    return catalogue
      .filter((item) => {
        if (!isAdmin && item.status !== 'published') return false;
        if (item.dataOrigin === 'demo_test' && !allowDemoData && !isAdmin) return false;
        if ((item.countryCode || 'CI') !== selectedCountryCode) return false;
        return true;
      })
      .sort((a, b) => {
        const aPartner = !isAmaroOwnAssistanceOffer(a) && a.dataOrigin === 'verified_partner' ? 1 : 0;
        const bPartner = !isAmaroOwnAssistanceOffer(b) && b.dataOrigin === 'verified_partner' ? 1 : 0;
        return bPartner - aPartner;
      });
  }, [
    catalogue,
    selectedCountryCode,
    countryOperationalStates,
    isAdmin,
    isAdminPreview,
    allowDemoData,
  ]);

  const results = useMemo(() => {
    const norm = query
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    return pool
      .filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (!norm) return true;
        const hay = [
          item.title,
          item.cityId,
          item.neighborhood || '',
          item.address || '',
          item.description || '',
          t.categories[item.category] || item.category,
        ]
          .join(' ')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return hay.includes(norm);
      })
      .slice(0, 30);
  }, [pool, query, categoryFilter, t.categories]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-start justify-center p-3 sm:p-6 pt-8 sm:pt-14"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Search Input Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-5 h-5 text-amber-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              locale === 'en'
                ? 'Search all hotels, transport, sites, restaurants, guides...'
                : 'Rechercher parmi toutes les prestations (hôtel, chauffeur, site, table...)'
            }
            aria-label="Rechercher parmi toutes les prestations"
            className="flex-1 min-h-[40px] bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1"
            >
              Effacer
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la recherche"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Quick Filters */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto">
          {QUICK_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                {locale === 'en' ? cat.labelEn : cat.labelFr}
              </button>
            );
          })}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
          <p className="px-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {results.length} prestation{results.length > 1 ? 's' : ''} trouvée{results.length > 1 ? 's' : ''} ({selectedCountryCode})
          </p>

          {results.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <Building2 className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Aucune prestation trouvée pour « {query} »
              </p>
              <p className="text-xs text-slate-500">
                Essayez un autre nom de ville, quartier ou catégorie.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-950">
              {results.map((item) => {
                const isPartner = item.dataOrigin === 'verified_partner';
                const priceLabel =
                  item.priceKnown === false
                    ? t.common.priceOnRequest
                    : item.priceAmount === 0
                    ? 'Accès libre'
                    : convertDisplayPrice(item.priceAmount, item.currency, currency, rates);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectService(item);
                    }}
                    className="w-full text-left p-3.5 hover:bg-slate-50 dark:hover:bg-slate-900/80 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                          {t.categories[item.category]}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500 capitalize">
                          <MapPin className="w-3 h-3" />
                          {item.cityId}
                        </span>
                        {isPartner && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <ShieldCheck className="w-3 h-3" />
                            Partenaire AMARO
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      {(item.neighborhood || item.address) && (
                        <p className="text-xs text-slate-500 truncate">
                          {item.neighborhood || item.address}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-2.5">
                      <span className="text-xs font-mono font-bold text-slate-900 dark:text-amber-300 tabular-nums">
                        {priceLabel}
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
