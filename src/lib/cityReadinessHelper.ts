import type { CatalogueItem, ServiceCategory } from '../types/amaro';
import { COTE_DIVOIRE_COUNTRY_DEF } from '../data/coteDivoireCountryDef';

export type RequiredBookableCategoryKey =
  | 'accommodation'
  | 'restaurant'
  | 'site'
  | 'transport';

export interface MissingCategoryInfo {
  key: RequiredBookableCategoryKey;
  label: string;
}

export interface CityBookabilityStatus {
  countryCode: string;
  cityId: string;
  bookable: boolean;
  badgeLabel: 'Réservable' | 'Bientôt disponible';
  counts: Record<RequiredBookableCategoryKey, number>;
  missingCategories: MissingCategoryInfo[];
  reasonText: string;
}

export const REQUIRED_CITY_BOOKABLE_CATEGORIES: MissingCategoryInfo[] = [
  { key: 'accommodation', label: '1 hôtel / hébergement' },
  { key: 'restaurant', label: '1 restaurant' },
  { key: 'site', label: '1 site touristique' },
  { key: 'transport', label: '1 transport' },
];

const CI_CITY_ID_SET = new Set(COTE_DIVOIRE_COUNTRY_DEF.cities.map((c) => c.id));
const BJ_CITY_ID_SET = new Set([
  'cotonou',
  'portonovo',
  'ouidah',
  'abomey',
  'bohicon',
  'grandpopo',
  'natitingou',
  'parakou',
  'dassa',
  'nikki',
  'kandi',
  'pobe',
]);

export function inferCountryCodeFromCityId(cityId: string): 'CI' | 'BJ' {
  const clean = String(cityId || '').trim().toLowerCase();
  if (CI_CITY_ID_SET.has(clean)) return 'CI';
  if (BJ_CITY_ID_SET.has(clean)) return 'BJ';
  return 'CI';
}

export function evaluateCityBookability(
  countryCode: string,
  cityId: string,
  catalogue: ReadonlyArray<
    Pick<CatalogueItem, 'countryCode' | 'cityId' | 'category' | 'status' | 'dataOrigin'>
  >
): CityBookabilityStatus {
  const normCountry = String(countryCode || 'CI').toUpperCase().trim() || 'CI';
  const normCity = String(cityId || '').trim();

  const counts: Record<RequiredBookableCategoryKey, number> = {
    accommodation: 0,
    restaurant: 0,
    site: 0,
    transport: 0,
  };

  for (const item of catalogue) {
    const itemCountry = String(item.countryCode || 'CI').toUpperCase().trim() || 'CI';
    if (itemCountry !== normCountry || item.cityId !== normCity) continue;
    if (item.status !== 'published') continue;
    if (item.dataOrigin === 'demo_test') continue;
    if (
      item.category === 'accommodation' ||
      item.category === 'restaurant' ||
      item.category === 'site' ||
      item.category === 'transport'
    ) {
      counts[item.category] += 1;
    }
  }

  // Rule specifically applies to Côte d'Ivoire cities outside Abidjan
  if (normCountry !== 'CI' || normCity === 'abidjan' || normCity === 'all' || !normCity) {
    return {
      countryCode: normCountry,
      cityId: normCity,
      bookable: true,
      badgeLabel: 'Réservable',
      counts,
      missingCategories: [],
      reasonText: '',
    };
  }

  const missingCategories = REQUIRED_CITY_BOOKABLE_CATEGORIES.filter(
    (req) => counts[req.key] < 1
  );
  const bookable = missingCategories.length === 0;
  const missingLabels = missingCategories.map((m) => m.label).join(', ');
  return {
    countryCode: normCountry,
    cityId: normCity,
    bookable,
    badgeLabel: bookable ? 'Réservable' : 'Bientôt disponible',
    counts,
    missingCategories,
    reasonText: bookable
      ? ''
      : `Bientôt disponible : cette ville hors Abidjan doit compter au moins 1 hôtel, 1 restaurant, 1 site touristique et 1 transport pour devenir réservable (manquant : ${missingLabels}).`,
  };
}

export function evaluateCountryCitiesBookability(
  countryCode: string,
  cityIds: ReadonlyArray<string>,
  catalogue: ReadonlyArray<
    Pick<CatalogueItem, 'countryCode' | 'cityId' | 'category' | 'status' | 'dataOrigin'>
  >
): Record<string, CityBookabilityStatus> {
  const map: Record<string, CityBookabilityStatus> = {};
  for (const cid of cityIds) {
    map[cid] = evaluateCityBookability(countryCode, cid, catalogue);
  }
  return map;
}

export function isCategoryCoveredInCityCounts(
  counts: Record<RequiredBookableCategoryKey, number>,
  cat: ServiceCategory
): boolean {
  if (cat === 'accommodation' || cat === 'restaurant' || cat === 'site' || cat === 'transport') {
    return counts[cat] >= 1;
  }
  return true;
}
