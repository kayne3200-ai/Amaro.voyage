import { useEffect, useState } from 'react';
import type { CountryDefinition } from '../types/amaro';
import { COTE_DIVOIRE_COUNTRY_DEF } from './coteDivoireCountryDef';

let currentRegistry: CountryDefinition[] = [COTE_DIVOIRE_COUNTRY_DEF];
let fullRegistryPromise: Promise<CountryDefinition[]> | null = null;
const listeners = new Set<() => void>();

export function getCountriesRegistrySnapshot(): CountryDefinition[] {
  return currentRegistry;
}

export function setLoadedCountriesRegistry(list: CountryDefinition[]): void {
  if (!Array.isArray(list) || list.length === 0) return;
  if (currentRegistry === list) return;
  currentRegistry = list;
  listeners.forEach((fn) => fn());
}

export function ensureFullCountriesRegistryLoaded(): Promise<CountryDefinition[]> {
  if (currentRegistry.length > 1) {
    return Promise.resolve(currentRegistry);
  }
  if (!fullRegistryPromise) {
    fullRegistryPromise = import('./amaroRegistry')
      .then((mod) => {
        setLoadedCountriesRegistry(mod.COUNTRIES_REGISTRY);
        return mod.COUNTRIES_REGISTRY;
      })
      .catch((err) => {
        fullRegistryPromise = null;
        throw err;
      });
  }
  return fullRegistryPromise;
}

export function useCountriesRegistry(
  selectedCountryCode?: string,
  includeAllCountries: boolean = false
): CountryDefinition[] {
  const [registry, setRegistry] = useState<CountryDefinition[]>(currentRegistry);

  useEffect(() => {
    const sync = () => setRegistry(currentRegistry);
    listeners.add(sync);
    if (currentRegistry !== registry) {
      setRegistry(currentRegistry);
    }

    const normCode = (selectedCountryCode || 'CI').toUpperCase().trim();
    const needsFull = includeAllCountries || (Boolean(normCode) && normCode !== 'CI');
    if (needsFull && currentRegistry.length <= 1) {
      void ensureFullCountriesRegistryLoaded().catch(() => {
        // Keep lightweight CI fallback if offline
      });
    }

    return () => {
      listeners.delete(sync);
    };
  }, [includeAllCountries, registry, selectedCountryCode]);

  return registry;
}
