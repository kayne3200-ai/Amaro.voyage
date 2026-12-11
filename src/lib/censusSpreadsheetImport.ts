import { COUNTRIES_REGISTRY } from '../data/amaroRegistry';
import { inferCountryCodeFromCityId } from './cityReadinessHelper';
import type { CatalogueItem, ServiceCategory } from '../types/amaro';

export interface RawSpreadsheetInputRow {
  rowIndex: number;
  nom?: string;
  categorie?: string;
  ville?: string;
  adresse?: string;
  telephone?: string;
  prixIndicatif?: string;
  description?: string;
  source?: string;
  dateVerification?: string;
}

export type SpreadsheetRowStatus = 'ready' | 'incomplete' | 'duplicate' | 'invalid';

export interface AnalyzedSpreadsheetRow {
  rowIndex: number;
  status: SpreadsheetRowStatus;
  selected: boolean;
  nom: string;
  rawCategorie: string;
  category: ServiceCategory | null;
  rawVille: string;
  cityId: string | null;
  cityName: string;
  countryCode: string;
  adresse: string;
  telephone: string;
  rawPrix: string;
  priceAmount: number;
  priceKnown: boolean;
  description: string;
  sourceName: string;
  sourceUrl: string;
  verifiedAt: string;
  incompleteFields: string[];
  blockingReasons: string[];
  duplicateReason?: string;
  matchedDuplicateTitle?: string;
}

export interface SpreadsheetImportPreviewSummary {
  totalRows: number;
  readyCount: number;
  incompleteCount: number;
  duplicateCount: number;
  invalidCount: number;
  rows: AnalyzedSpreadsheetRow[];
}

export function stripAccentsAndNormalize(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`"-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeListingDuplicateKey(name: string, cityId: string): string {
  return `${stripAccentsAndNormalize(name)}::${stripAccentsAndNormalize(cityId)}`;
}

const CITY_LOOKUP_MAP: Map<string, { cityId: string; cityName: string; countryCode: string }> = (() => {
  const map = new Map<string, { cityId: string; cityName: string; countryCode: string }>();
  for (const country of COUNTRIES_REGISTRY) {
    for (const city of country.cities) {
      const entry = { cityId: city.id, cityName: city.name, countryCode: country.code };
      map.set(stripAccentsAndNormalize(city.id), entry);
      map.set(stripAccentsAndNormalize(city.name), entry);
    }
  }
  const ciFallback = (id: string, name: string) => ({ cityId: id, cityName: name, countryCode: 'CI' });
  map.set('assinie mafia', ciFallback('assinie', 'Assinie-Mafia'));
  map.set('assinie', ciFallback('assinie', 'Assinie-Mafia'));
  map.set('grand bassam', ciFallback('grand-bassam', 'Grand-Bassam'));
  map.set('san pedro', ciFallback('san-pedro', 'San-Pédro'));
  map.set('grand bereby', ciFallback('grand-bereby', 'Grand-Béréby'));
  map.set('yakro', ciFallback('yamoussoukro', 'Yamoussoukro'));
  map.set('abidjan', ciFallback('abidjan', 'Abidjan'));
  map.set('yamoussoukro', ciFallback('yamoussoukro', 'Yamoussoukro'));
  map.set('bouake', ciFallback('bouake', 'Bouaké'));
  map.set('korhogo', ciFallback('korhogo', 'Korhogo'));
  map.set('man', ciFallback('man', 'Man'));
  map.set('sassandra', ciFallback('sassandra', 'Sassandra'));
  return map;
})();

export function resolveSpreadsheetCity(rawVille: string): {
  cityId: string | null;
  cityName: string;
  countryCode: string;
} {
  const norm = stripAccentsAndNormalize(rawVille);
  if (!norm) {
    return { cityId: null, cityName: '', countryCode: 'CI' };
  }
  const exact = CITY_LOOKUP_MAP.get(norm);
  if (exact) return exact;
  for (const [key, val] of CITY_LOOKUP_MAP.entries()) {
    if (norm.includes(key) || key.includes(norm)) {
      return val;
    }
  }
  return { cityId: null, cityName: rawVille.trim(), countryCode: 'CI' };
}

export function resolveSpreadsheetCategory(rawCategorie: string): ServiceCategory | null {
  const norm = stripAccentsAndNormalize(rawCategorie);
  if (!norm) return null;
  if (
    norm === 'accommodation' ||
    norm.includes('heberg') ||
    norm.includes('hotel') ||
    norm.includes('residenc') ||
    norm.includes('auberge') ||
    norm.includes('lodge')
  ) {
    return 'accommodation';
  }
  if (
    norm === 'restaurant' ||
    norm.includes('restaur') ||
    norm.includes('maquis') ||
    norm.includes('table') ||
    norm.includes('cafe') ||
    norm.includes('bistro')
  ) {
    return 'restaurant';
  }
  if (
    norm === 'transport' ||
    norm.includes('voiture') ||
    norm.includes('chauffeur') ||
    norm.includes('taxi') ||
    norm.includes('navette') ||
    norm.includes('transfert') ||
    norm.includes('vehicule') ||
    norm.includes('location')
  ) {
    return 'transport';
  }
  if (
    norm === 'site' ||
    norm.includes('touristiq') ||
    norm.includes('excursion') ||
    norm.includes('monument') ||
    norm.includes('musee') ||
    norm.includes('parc') ||
    norm.includes('loisir') ||
    norm.includes('plage') ||
    norm.includes('visite')
  ) {
    return 'site';
  }
  if (norm === 'translation' || norm.includes('guide') || norm.includes('traduc')) {
    return 'translation';
  }
  if (
    norm === 'shopping' ||
    norm.includes('artisan') ||
    norm.includes('boutique') ||
    norm.includes('marche')
  ) {
    return 'shopping';
  }
  if (norm === 'wellness' || norm.includes('bien etre') || norm.includes('spa') || norm.includes('soin')) {
    return 'wellness';
  }
  return null;
}

export function normalizeVerificationDateCell(rawValue: unknown): string {
  if (rawValue instanceof Date && !Number.isNaN(rawValue.getTime())) {
    return rawValue.toISOString().slice(0, 10);
  }
  const s = String(rawValue ?? '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const frMatch = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (frMatch) {
    const [, dd, mm, yyyy] = frMatch;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  return '';
}

export function normalizePriceCell(rawValue: unknown): {
  priceAmount: number;
  priceKnown: boolean;
  isToConfirm: boolean;
} {
  if (typeof rawValue === 'number' && Number.isFinite(rawValue) && rawValue > 0) {
    return { priceAmount: Math.round(rawValue), priceKnown: true, isToConfirm: false };
  }
  const s = String(rawValue ?? '').trim();
  const norm = stripAccentsAndNormalize(s);
  if (!norm || norm.includes('a confirmer') || norm.includes('sur demande') || norm === 'nc') {
    return { priceAmount: 0, priceKnown: false, isToConfirm: true };
  }
  const digits = s.replace(/[^\d]/g, '');
  if (!digits) {
    return { priceAmount: 0, priceKnown: false, isToConfirm: true };
  }
  const num = Number(digits);
  if (!Number.isFinite(num) || num <= 0) {
    return { priceAmount: 0, priceKnown: false, isToConfirm: true };
  }
  return { priceAmount: Math.round(num), priceKnown: true, isToConfirm: false };
}

function splitSourceCell(rawSource: string): { sourceName: string; sourceUrl: string } {
  const s = String(rawSource || '').trim();
  if (!s) return { sourceName: '', sourceUrl: '' };
  const urlMatch = s.match(/https?:\/\/[^\s,;)]+/i);
  if (urlMatch) {
    const url = urlMatch[0];
    const remaining = s
      .replace(url, '')
      .replace(/[()\-–|]+$/g, '')
      .replace(/^[()\-–|]+/g, '')
      .trim();
    return {
      sourceName: remaining || url.replace(/^https?:\/\//i, '').split('/')[0] || 'Source vérifiée',
      sourceUrl: url,
    };
  }
  return { sourceName: s, sourceUrl: '' };
}

function isMissingOptionalText(val: string): boolean {
  const norm = stripAccentsAndNormalize(val);
  return !norm || norm === 'a confirmer' || norm === 'nc' || norm === 'non precise';
}

export function analyzeSpreadsheetRows(
  rawRows: RawSpreadsheetInputRow[],
  existingCatalogue: Array<Pick<CatalogueItem, 'id' | 'title' | 'cityId' | 'status'>>
): SpreadsheetImportPreviewSummary {
  const existingMap = new Map<string, string>();
  for (const item of existingCatalogue) {
    if (item.status === 'archived') continue;
    const key = normalizeListingDuplicateKey(item.title, item.cityId);
    if (key && !existingMap.has(key)) {
      existingMap.set(key, item.title);
    }
  }

  const seenInBatch = new Map<string, number>();
  const analyzed: AnalyzedSpreadsheetRow[] = [];

  for (const raw of rawRows) {
    const nom = String(raw.nom || '').trim();
    const rawCategorie = String(raw.categorie || '').trim();
    const rawVille = String(raw.ville || '').trim();
    const category = resolveSpreadsheetCategory(rawCategorie);
    const cityResolved = resolveSpreadsheetCity(rawVille);
    const cityId = cityResolved.cityId;
    const verifiedAt = normalizeVerificationDateCell(raw.dateVerification);
    const { sourceName, sourceUrl } = splitSourceCell(String(raw.source || ''));
    const priceInfo = normalizePriceCell(raw.prixIndicatif);

    const rawAddr = String(raw.adresse || '').trim();
    const rawPhone = String(raw.telephone || '').trim();
    const rawDesc = String(raw.description || '').trim();

    const incompleteFields: string[] = [];
    const adresse = isMissingOptionalText(rawAddr) ? 'À confirmer' : rawAddr;
    if (adresse === 'À confirmer') incompleteFields.push('adresse');

    const telephone = isMissingOptionalText(rawPhone) ? 'À confirmer' : rawPhone;
    if (telephone === 'À confirmer') incompleteFields.push('téléphone');

    if (!priceInfo.priceKnown) incompleteFields.push('prix indicatif');

    const description = isMissingOptionalText(rawDesc) ? 'À confirmer' : rawDesc;
    if (description === 'À confirmer') incompleteFields.push('description');

    const blockingReasons: string[] = [];
    if (nom.length < 2) blockingReasons.push('Nom manquant');
    if (!category) blockingReasons.push(`Catégorie invalide (${rawCategorie || 'vide'})`);
    if (!cityId) blockingReasons.push(`Ville non reconnue (${rawVille || 'vide'})`);
    if (!sourceName || sourceName.length < 2) blockingReasons.push('Source écrite manquante');
    if (!verifiedAt) blockingReasons.push('Date de vérification manquante ou invalide (AAAA-MM-JJ)');

    let status: SpreadsheetRowStatus = 'ready';
    let duplicateReason: string | undefined;
    let matchedDuplicateTitle: string | undefined;

    if (nom && cityId) {
      const dupKey = normalizeListingDuplicateKey(nom, cityId);
      const existingTitle = existingMap.get(dupKey);
      const batchRowIdx = seenInBatch.get(dupKey);
      if (existingTitle) {
        status = 'duplicate';
        duplicateReason = `Doublon refusé : « ${existingTitle} » existe déjà à ${cityResolved.cityName}.`;
        matchedDuplicateTitle = existingTitle;
      } else if (batchRowIdx !== undefined) {
        status = 'duplicate';
        duplicateReason = `Doublon refusé dans le fichier : déjà présent à la ligne ${batchRowIdx}.`;
        matchedDuplicateTitle = nom;
      } else {
        seenInBatch.set(dupKey, raw.rowIndex);
      }
    }

    if (status !== 'duplicate' && blockingReasons.length > 0) {
      status = 'invalid';
    } else if (status !== 'duplicate' && incompleteFields.length > 0) {
      status = 'incomplete';
    }

    analyzed.push({
      rowIndex: raw.rowIndex,
      status,
      selected: status === 'ready' || status === 'incomplete',
      nom,
      rawCategorie,
      category,
      rawVille,
      cityId,
      cityName: cityResolved.cityName || rawVille,
      countryCode: cityId ? inferCountryCodeFromCityId(cityId) : 'CI',
      adresse,
      telephone,
      rawPrix: String(raw.prixIndicatif || '').trim(),
      priceAmount: priceInfo.priceAmount,
      priceKnown: priceInfo.priceKnown,
      description,
      sourceName,
      sourceUrl,
      verifiedAt,
      incompleteFields,
      blockingReasons,
      duplicateReason,
      matchedDuplicateTitle,
    });
  }

  return {
    totalRows: analyzed.length,
    readyCount: analyzed.filter((r) => r.status === 'ready').length,
    incompleteCount: analyzed.filter((r) => r.status === 'incomplete').length,
    duplicateCount: analyzed.filter((r) => r.status === 'duplicate').length,
    invalidCount: analyzed.filter((r) => r.status === 'invalid').length,
    rows: analyzed,
  };
}

function detectCsvDelimiter(headerLine: string): string {
  const candidates = [';', ',', '\t'];
  let best = ';';
  let bestCount = -1;
  for (const delim of candidates) {
    const count = headerLine.split(delim).length;
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvTextToMatrix(csvText: string): string[][] {
  const cleaned = String(csvText || '').replace(/^\uFEFF/, '');
  const lines: string[] = [];
  let currentLine = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      currentLine += ch;
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && cleaned[i + 1] === '\n') i += 1;
      if (currentLine.trim().length > 0) lines.push(currentLine);
      currentLine = '';
    } else {
      currentLine += ch;
    }
  }
  if (currentLine.trim().length > 0) lines.push(currentLine);
  if (lines.length === 0) return [];

  const delimiter = detectCsvDelimiter(lines[0]);
  return lines.map((line) => splitDelimitedLine(line, delimiter));
}

type CanonicalColumnKey =
  | 'nom'
  | 'categorie'
  | 'ville'
  | 'adresse'
  | 'telephone'
  | 'prixIndicatif'
  | 'description'
  | 'source'
  | 'dateVerification';

function mapHeaderToCanonical(headerCell: unknown): CanonicalColumnKey | null {
  const norm = stripAccentsAndNormalize(String(headerCell ?? ''));
  if (!norm) return null;
  if (['nom', 'name', 'titre', 'title', 'etablissement'].includes(norm)) return 'nom';
  if (['categorie', 'category', 'type', 'activite'].includes(norm)) return 'categorie';
  if (['ville', 'city', 'cityid', 'localite', 'commune'].includes(norm)) return 'ville';
  if (['adresse', 'address', 'quartier', 'localisation'].includes(norm)) return 'adresse';
  if (['telephone', 'phone', 'tel', 'whatsapp', 'contact'].includes(norm)) return 'telephone';
  if (['prix indicatif', 'prix', 'tarif', 'tarif indicatif', 'price', 'priceamount'].includes(norm)) {
    return 'prixIndicatif';
  }
  if (['description', 'desc', 'resume'].includes(norm)) return 'description';
  if (['source', 'sourcename', 'source name', 'reference', 'url', 'lien'].includes(norm)) return 'source';
  if (
    [
      'date de verification',
      'date verification',
      'date',
      'verifiedat',
      'verified at',
      'date de verif',
    ].includes(norm)
  ) {
    return 'dateVerification';
  }
  return null;
}

export function matrixToRawSpreadsheetRows(matrix: unknown[][]): RawSpreadsheetInputRow[] {
  if (!Array.isArray(matrix) || matrix.length < 2) return [];
  const headerRow = matrix[0] || [];
  const colIndexToKey = new Map<number, CanonicalColumnKey>();

  headerRow.forEach((cell, idx) => {
    const key = mapHeaderToCanonical(cell);
    if (key && !Array.from(colIndexToKey.values()).includes(key)) {
      colIndexToKey.set(idx, key);
    }
  });

  // Fallback positional order matching the prompt when headers are missing or strict 9 columns
  if (colIndexToKey.size < 3 && headerRow.length >= 9) {
    const fallbackKeys: CanonicalColumnKey[] = [
      'nom',
      'categorie',
      'ville',
      'adresse',
      'telephone',
      'prixIndicatif',
      'description',
      'source',
      'dateVerification',
    ];
    fallbackKeys.forEach((k, idx) => colIndexToKey.set(idx, k));
  }

  const out: RawSpreadsheetInputRow[] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r] || [];
    const hasAnyValue = cells.some((c) => String(c ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const rowObj: RawSpreadsheetInputRow = { rowIndex: r + 1 };
    colIndexToKey.forEach((key, colIdx) => {
      const val = cells[colIdx];
      if (key === 'dateVerification') {
        rowObj.dateVerification = normalizeVerificationDateCell(val) || String(val ?? '').trim();
      } else {
        rowObj[key] = String(val ?? '').trim();
      }
    });
    out.push(rowObj);
  }
  return out;
}

export async function parseSpreadsheetFile(file: File): Promise<RawSpreadsheetInputRow[]> {
  const lower = (file.name || '').toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await file.text();
    const matrix = parseCsvTextToMatrix(text);
    return matrixToRawSpreadsheetRows(matrix);
  }
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const { readSheet } = await import('read-excel-file/browser');
    const matrix = await readSheet(file);
    return matrixToRawSpreadsheetRows(matrix as unknown[][]);
  }
  throw new Error('Format non pris en charge. Utilisez un fichier Excel (.xlsx) ou CSV (.csv).');
}

export function buildCensusCsvTemplate(): string {
  const headers = [
    'nom',
    'catégorie',
    'ville',
    'adresse',
    'téléphone',
    'prix indicatif',
    'description',
    'source',
    'date de vérification',
  ];
  const sampleRow = [
    'Restaurant Exemple Lagune',
    'restaurant',
    'Yamoussoukro',
    'Quartier Habitat, Yamoussoukro',
    'À confirmer',
    'À confirmer',
    'Table locale recensée sur source écrite.',
    'Côte d’Ivoire Tourisme (https://www.cotedivoiretourisme.ci/)',
    '2026-12-07',
  ];
  return `${headers.join(';')}\n${sampleRow.map((c) => `"${c}"`).join(';')}\n`;
}
