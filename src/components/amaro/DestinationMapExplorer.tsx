import { useMemo, useState } from 'react';
import { ArrowRight, Compass, MapPin, Navigation, Sparkles } from 'lucide-react';
import type { CatalogueItem, LocaleCode, ServiceCategory } from '../../types/amaro';
import { COTE_DIVOIRE_COUNTRY_DEF } from '../../data/coteDivoireCountryDef';
import { evaluateCountryCitiesBookability } from '../../lib/cityReadinessHelper';

interface CityNode {
  id: string;
  name: string;
  region: string;
  x: number;
  y: number;
  summary: string;
  tag: string;
}

const CI_CITY_NODES: CityNode[] = [
  {
    id: 'korhogo',
    name: 'Korhogo',
    region: 'Savanes · Grand Nord',
    x: 205,
    y: 96,
    tag: 'Arts sénoufo',
    summary: 'Capitale du Poro, toiles peintes de Fakaha, tisserands et traditions du Nord.',
  },
  {
    id: 'bouake',
    name: 'Bouaké',
    region: 'Gbêkê · Centre',
    x: 224,
    y: 192,
    tag: 'Carrefour & culture baoulé',
    summary: 'Grand pôle central, artisans, marchés vivants et escapades vers Sakassou.',
  },
  {
    id: 'man',
    name: 'Man',
    region: 'Tonkpi · 18 Montagnes',
    x: 92,
    y: 238,
    tag: 'Cascades & ponts de lianes',
    summary: 'Reliefs verdoyants de l’Ouest, Mont Tonkpi, cascades et culture dan.',
  },
  {
    id: 'yamoussoukro',
    name: 'Yamoussoukro',
    region: 'District Autonome · Centre',
    x: 208,
    y: 256,
    tag: 'Capitale politique',
    summary: 'Basilique Notre-Dame de la Paix, Lac aux Caïmans et Fondation Félix Houphouët-Boigny.',
  },
  {
    id: 'sassandra',
    name: 'Sassandra',
    region: 'Gbôklé · Littoral Ouest',
    x: 146,
    y: 374,
    tag: 'Embouchure & phare',
    summary: 'Plages sauvages, histoire maritime et rencontre du fleuve Sassandra avec l’Atlantique.',
  },
  {
    id: 'san-pedro',
    name: 'San-Pédro',
    region: 'Bas-Sassandra · Littoral Ouest',
    x: 112,
    y: 394,
    tag: 'Port & criques',
    summary: 'Criques atlantiques de Taki, Monogaga et accès vers le parc national de Taï.',
  },
  {
    id: 'grand-bereby',
    name: 'Grand-Béréby',
    region: 'Bas-Sassandra · Extrême Ouest',
    x: 78,
    y: 410,
    tag: 'Baies des Sirènes',
    summary: 'Tortues marines, rochers côtiers, pirogues et criques préservées.',
  },
  {
    id: 'abidjan',
    name: 'Abidjan',
    region: 'Lagune Ébrié · Porte d’entrée ABJ',
    x: 288,
    y: 358,
    tag: 'Métropole lagunaire',
    summary: 'Aéroport international FHB, Plateau, Cocody, Parc du Banco et gastronomie des maquis.',
  },
  {
    id: 'grand-bassam',
    name: 'Grand-Bassam',
    region: 'Sud-Comoé · Littoral Est',
    x: 318,
    y: 368,
    tag: 'Patrimoine UNESCO',
    summary: 'Quartier France classé UNESCO, Musée du Costume et plages océanes à 45 min d’Abidjan.',
  },
  {
    id: 'assinie',
    name: 'Assinie-Mafia',
    region: 'Sud-Comoé · Lagune Aby',
    x: 348,
    y: 372,
    tag: 'Langue de sable & lagune',
    summary: 'Presqu’île entre lagune calme et océan Atlantique, retraites côtières et navigation.',
  },
];

interface DestinationMapExplorerProps {
  locale: LocaleCode;
  catalogue: CatalogueItem[];
  selectedCityId?: string;
  onSelectCity: (cityId: string, category?: ServiceCategory) => void;
  onStartStayInCity?: (cityId: string) => void;
  compact?: boolean;
}

export function DestinationMapExplorer({
  locale,
  catalogue,
  selectedCityId,
  onSelectCity,
  onStartStayInCity,
  compact = false,
}: DestinationMapExplorerProps) {
  const isFr = locale !== 'en';
  const [focusedCityId, setFocusedCityId] = useState<string>(
    selectedCityId && selectedCityId !== 'all' ? selectedCityId : 'abidjan'
  );

  const cityReadinessMap = useMemo(() => {
    return evaluateCountryCitiesBookability(
      'CI',
      COTE_DIVOIRE_COUNTRY_DEF.cities.map((c) => c.id),
      catalogue
    );
  }, [catalogue]);

  const categoryCountsByCity = useMemo(() => {
    const counts: Record<
      string,
      { accommodation: number; restaurant: number; site: number; transport: number; total: number }
    > = {};
    for (const node of CI_CITY_NODES) {
      counts[node.id] = { accommodation: 0, restaurant: 0, site: 0, transport: 0, total: 0 };
    }
    for (const item of catalogue) {
      if ((item.countryCode || 'CI') !== 'CI') continue;
      if (item.status !== 'published' || item.dataOrigin === 'demo_test') continue;
      const bucket = counts[item.cityId];
      if (!bucket) continue;
      bucket.total += 1;
      if (item.category === 'accommodation') bucket.accommodation += 1;
      if (item.category === 'restaurant') bucket.restaurant += 1;
      if (item.category === 'site') bucket.site += 1;
      if (item.category === 'transport') bucket.transport += 1;
    }
    return counts;
  }, [catalogue]);

  const activeNode =
    CI_CITY_NODES.find((n) => n.id === focusedCityId) || CI_CITY_NODES[7];
  const activeReadiness = cityReadinessMap[activeNode.id];
  const activeCounts = categoryCountsByCity[activeNode.id] || {
    accommodation: 0,
    restaurant: 0,
    site: 0,
    transport: 0,
    total: 0,
  };

  return (
    <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Bespoke Interactive Côte d'Ivoire SVG Map */}
        <div
          className={`lg:col-span-7 relative bg-gradient-to-br from-[#071826] via-[#0B2235] to-[#0E2F2C] text-white ${
            compact ? 'p-4 sm:p-5' : 'p-5 sm:p-7'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5" />
                <span>
                  {isFr
                    ? 'Carte interactive de Côte d’Ivoire'
                    : 'Interactive Ivory Coast Map'}
                </span>
              </p>
              <p className="text-xs text-slate-300">
                {isFr
                  ? 'Cliquez sur une ville pour consulter sa couverture et explorer ses fiches.'
                  : 'Select a city to inspect readiness and explore listings.'}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-400 ring-2 ring-teal-400/30" />
                <span>{isFr ? 'Ouverte' : 'Open'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80 ring-2 ring-amber-400/20" />
                <span>{isFr ? 'Bientôt disponible' : 'Coming soon'}</span>
              </span>
            </div>
          </div>

          <div className="relative w-full max-w-[460px] mx-auto">
            <svg
              viewBox="0 0 420 450"
              role="img"
              aria-label="Carte des 10 pôles touristiques de Côte d'Ivoire"
              className="w-full h-auto select-none drop-shadow-lg"
            >
              <defs>
                <linearGradient id="ciLandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#123A4A" />
                  <stop offset="55%" stopColor="#144446" />
                  <stop offset="100%" stopColor="#1B3E33" />
                </linearGradient>
                <linearGradient id="ciRouteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#FBBF24" stopOpacity="0.55" />
                </linearGradient>
              </defs>

              {/* Atlantic Ocean / Gulf of Guinea subtle waves */}
              <path
                d="M 20 428 Q 115 415 215 390 T 395 380"
                fill="none"
                stroke="#38BDF8"
                strokeOpacity="0.18"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <text
                x="198"
                y="432"
                textAnchor="middle"
                fill="#7DD3FC"
                fillOpacity="0.45"
                fontSize="10"
                letterSpacing="2"
                fontWeight="600"
              >
                GOLFE DE GUINÉE · OCÉAN ATLANTIQUE
              </text>

              {/* Côte d'Ivoire Geographic Silhouette */}
              <path
                d="M 102 68 L 160 52 L 222 44 L 278 58 L 324 88 L 340 144 L 352 212 L 348 282 L 368 358 L 355 378 L 315 374 L 284 366 L 236 368 L 182 372 L 136 388 L 96 408 L 62 418 L 54 378 L 58 320 L 48 272 L 64 222 L 72 164 L 84 112 Z"
                fill="url(#ciLandGrad)"
                stroke="#2DD4BF"
                strokeOpacity="0.45"
                strokeWidth="2"
                strokeLinejoin="round"
              />

              {/* Main Tourism Corridors from Abidjan */}
              <g stroke="url(#ciRouteGrad)" strokeWidth="1.5" strokeDasharray="3 3" fill="none">
                <line x1="288" y1="358" x2="208" y2="256" />
                <line x1="208" y1="256" x2="224" y2="192" />
                <line x1="224" y1="192" x2="205" y2="96" />
                <line x1="208" y1="256" x2="92" y2="238" />
                <line x1="288" y1="358" x2="318" y2="368" />
                <line x1="318" y1="368" x2="348" y2="372" />
                <line x1="288" y1="358" x2="146" y2="374" />
                <line x1="146" y1="374" x2="112" y2="394" />
                <line x1="112" y1="394" x2="78" y2="410" />
              </g>

              {/* City Markers */}
              {CI_CITY_NODES.map((node) => {
                const isSelected = node.id === activeNode.id;
                const readiness = cityReadinessMap[node.id];
                const bookable = Boolean(readiness?.bookable);
                const counts = categoryCountsByCity[node.id];
                const labelOnLeft =
                  node.id === 'man' ||
                  node.id === 'grand-bereby' ||
                  node.id === 'san-pedro' ||
                  node.id === 'yamoussoukro';
                const labelYOffset =
                  node.id === 'abidjan'
                    ? -14
                    : node.id === 'grand-bassam'
                    ? 17
                    : node.id === 'assinie'
                    ? -12
                    : node.id === 'sassandra'
                    ? -13
                    : 4;
                const labelXOffset = labelOnLeft ? -11 : 11;

                return (
                  <g
                    key={node.id}
                    onClick={() => setFocusedCityId(node.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setFocusedCityId(node.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.name} (${bookable ? 'ouverte' : 'bientôt disponible'})`}
                    className="cursor-pointer focus:outline-none group"
                  >
                    {isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={15}
                        fill={bookable ? '#2DD4BF' : '#FBBF24'}
                        fillOpacity="0.22"
                      />
                    )}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isSelected ? 7.5 : 5.5}
                      fill={bookable ? '#2DD4BF' : '#FBBF24'}
                      stroke="#071826"
                      strokeWidth="2"
                    />
                    <text
                      x={node.x + (node.id === 'abidjan' ? 0 : labelXOffset)}
                      y={node.y + labelYOffset}
                      textAnchor={
                        node.id === 'abidjan'
                          ? 'middle'
                          : labelOnLeft
                          ? 'end'
                          : 'start'
                      }
                      fill={isSelected ? '#FFFFFF' : '#E2E8F0'}
                      fontSize={isSelected ? '12' : '10.5'}
                      fontWeight={isSelected ? '700' : '600'}
                    >
                      {node.name}
                      {counts && counts.total > 0 ? ` (${counts.total})` : ''}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right: Focused City Dossier & Direct Jump */}
        <div className="lg:col-span-5 p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            {/* Quick city selector bar for keyboard/mobile ease */}
            <div className="flex flex-wrap gap-1.5">
              {CI_CITY_NODES.map((node) => {
                const active = node.id === activeNode.id;
                const bookable = Boolean(cityReadinessMap[node.id]?.bookable);
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setFocusedCityId(node.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950'
                        : bookable
                        ? 'bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                        : 'bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60'
                    }`}
                  >
                    {node.name}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{activeNode.region}</span>
                </span>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                    activeReadiness?.bookable
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {activeReadiness?.bookable
                    ? isFr
                      ? 'Ville réservable'
                      : 'Open for booking'
                    : isFr
                    ? 'Bientôt disponible'
                    : 'Coming soon'}
                </span>
              </div>

              <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {activeNode.name}
              </h3>
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                {activeNode.tag}
              </p>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeNode.summary}
              </p>
            </div>

            {/* Real Live Category Counts */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 tabular-nums">
              {[
                {
                  cat: 'accommodation' as ServiceCategory,
                  label: isFr ? 'Hébergements' : 'Stays',
                  count: activeCounts.accommodation,
                },
                {
                  cat: 'restaurant' as ServiceCategory,
                  label: isFr ? 'Tables' : 'Dining',
                  count: activeCounts.restaurant,
                },
                {
                  cat: 'site' as ServiceCategory,
                  label: isFr ? 'Sites' : 'Sites',
                  count: activeCounts.site,
                },
                {
                  cat: 'transport' as ServiceCategory,
                  label: isFr ? 'Transports' : 'Transport',
                  count: activeCounts.transport,
                },
              ].map((stat) => (
                <button
                  key={stat.cat}
                  type="button"
                  onClick={() => onSelectCity(activeNode.id, stat.cat)}
                  className="p-2.5 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 hover:border-teal-600 text-left transition-colors"
                >
                  <span className="font-mono text-base font-bold text-slate-900 dark:text-white block">
                    {stat.count}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </span>
                </button>
              ))}
            </div>

            {!activeReadiness?.bookable && activeReadiness?.missingCategories.length ? (
              <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                {isFr
                  ? `Cette escale ouvrira à la réservation dès qu’elle comptera au moins 1 hôtel, 1 table, 1 site et 1 transport vérifiés. Manquant : ${activeReadiness.missingCategories
                      .map((m) => m.label)
                      .join(', ')}.`
                  : activeReadiness.reasonText}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-stone-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onSelectCity(activeNode.id)}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>
                {isFr
                  ? `Explorer ${activeNode.name}`
                  : `Explore ${activeNode.name}`}
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
            {onStartStayInCity && activeReadiness?.bookable && (
              <button
                type="button"
                onClick={() => onStartStayInCity(activeNode.id)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-teal-700/40 bg-teal-50/70 hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-950/70 text-teal-900 dark:text-teal-200 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{isFr ? 'Planifier ici' : 'Plan stay'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
