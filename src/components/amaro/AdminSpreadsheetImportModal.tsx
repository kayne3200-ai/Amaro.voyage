import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { CatalogueItem } from '../../types/amaro';
import { authorizedFetch } from '../../lib/apiClient';
import {
  analyzeSpreadsheetRows,
  buildCensusCsvTemplate,
  parseSpreadsheetFile,
  type AnalyzedSpreadsheetRow,
  type RawSpreadsheetInputRow,
} from '../../lib/censusSpreadsheetImport';

interface AdminSpreadsheetImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCatalogue: CatalogueItem[];
  onImported: (info: { importedCount: number; publishValidated: boolean }) => void;
  onNotify?: (message: string) => void;
}

export const AdminSpreadsheetImportModal: React.FC<AdminSpreadsheetImportModalProps> = ({
  isOpen,
  onClose,
  existingCatalogue,
  onImported,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [rawRows, setRawRows] = useState<RawSpreadsheetInputRow[]>([]);
  const [deselectedRowIndexes, setDeselectedRowIndexes] = useState<number[]>([]);
  const [parseError, setParseError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitResultMessage, setSubmitResultMessage] = useState<string>('');

  const analysis = useMemo(() => {
    return analyzeSpreadsheetRows(rawRows, existingCatalogue);
  }, [rawRows, existingCatalogue]);

  const effectiveRows = useMemo(() => {
    const deselected = new Set(deselectedRowIndexes);
    return analysis.rows.map((r) => ({
      ...r,
      checked: (r.status === 'ready' || r.status === 'incomplete') && !deselected.has(r.rowIndex),
    }));
  }, [analysis.rows, deselectedRowIndexes]);

  const selectedCount = useMemo(
    () => effectiveRows.filter((r) => r.checked).length,
    [effectiveRows]
  );

  if (!isOpen) return null;

  const handleDownloadTemplate = () => {
    const csv = buildCensusCsvTemplate();
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'amaro-modele-import-fiches.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setParseError('');
    setSubmitResultMessage('');
    if (!file) return;
    setFileName(file.name);
    setDeselectedRowIndexes([]);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.length === 0) {
        setRawRows([]);
        setParseError(
          'Aucune ligne de données détectée. Vérifiez les 9 colonnes attendues (nom, catégorie, ville, adresse, téléphone, prix indicatif, description, source, date de vérification).'
        );
        return;
      }
      setRawRows(parsed);
    } catch (err) {
      setRawRows([]);
      setParseError(
        err instanceof Error ? err.message : 'Impossible de lire ce fichier Excel ou CSV.'
      );
    }
  };

  const toggleRowSelection = (row: AnalyzedSpreadsheetRow) => {
    if (row.status !== 'ready' && row.status !== 'incomplete') return;
    setDeselectedRowIndexes((prev) =>
      prev.includes(row.rowIndex)
        ? prev.filter((x) => x !== row.rowIndex)
        : [...prev, row.rowIndex]
    );
  };

  const handleConfirmImport = async (publishValidated: boolean) => {
    const rowsToSend = effectiveRows
      .filter((r) => r.checked)
      .map((r) => ({
        rowIndex: r.rowIndex,
        nom: r.nom,
        categorie: r.category || r.rawCategorie,
        ville: r.cityId || r.rawVille,
        adresse: r.adresse,
        telephone: r.telephone,
        prixIndicatif: r.priceKnown ? String(r.priceAmount) : 'À confirmer',
        description: r.description,
        source: r.sourceUrl ? `${r.sourceName} ${r.sourceUrl}` : r.sourceName,
        dateVerification: r.verifiedAt,
      }));

    if (rowsToSend.length === 0) {
      setParseError('Sélectionnez au moins une ligne valide à importer.');
      return;
    }

    setSubmitting(true);
    setParseError('');
    setSubmitResultMessage('');
    try {
      const resp = await authorizedFetch('/api/amaro/admin/services/import-spreadsheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: rowsToSend,
          publishValidated,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setParseError(data?.error || `Échec de l’import (${resp.status}).`);
        return;
      }
      const importedCount = Number(data?.importedCount ?? rowsToSend.length);
      const dupCount = Number(data?.rejectedDuplicateCount ?? 0);
      const msg = `${importedCount} fiche(s) importée(s) ${
        publishValidated
          ? 'et publiée(s) en « Recensé, non vérifié »'
          : 'en attente de publication (non publiées)'
      }${dupCount > 0 ? ` · ${dupCount} doublon(s) refusé(s)` : ''}.`;
      setSubmitResultMessage(msg);
      onNotify?.(msg);
      onImported({ importedCount, publishValidated });
      setRawRows([]);
      setFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setParseError('Erreur réseau lors de l’envoi vers le serveur.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-import-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-teal-700 dark:text-teal-400" />
            <div>
              <h3
                id="admin-import-modal-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                Importer des fiches (Excel ou CSV)
              </h3>
              <p className="text-xs text-slate-500">
                Aperçu obligatoire avec détection des doublons et champs manquants (« À confirmer »). Rien n’est publié sans validation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d'import"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  Colonnes attendues : nom, catégorie, ville, adresse, téléphone, prix indicatif, description, source, date de vérification
                </p>
                <p className="text-slate-500 mt-0.5">
                  Les doublons (même nom dans la même ville) sont refusés. Les champs optionnels absents restent « À confirmer ».
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-800 dark:text-slate-200"
              >
                <Download className="w-4 h-4" />
                <span>Modèle CSV</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B192C] text-white font-bold cursor-pointer hover:opacity-95">
                <Upload className="w-4 h-4" />
                <span>{fileName ? `Changer de fichier (${fileName})` : 'Choisir un fichier (.xlsx ou .csv)'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv"
                  onChange={(e) => void handleFileChange(e)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {parseError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 font-semibold flex items-start gap-2">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {submitResultMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 font-semibold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitResultMessage}</span>
            </div>
          )}

          {rawRows.length > 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                  <div className="text-emerald-800 dark:text-emerald-300 font-semibold">Fiches prêtes</div>
                  <div className="text-lg font-bold text-emerald-950 dark:text-emerald-100">{analysis.readyCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                  <div className="text-amber-800 dark:text-amber-300 font-semibold">Lignes incomplètes</div>
                  <div className="text-lg font-bold text-amber-950 dark:text-amber-100">{analysis.incompleteCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                  <div className="text-rose-800 dark:text-rose-300 font-semibold">Doublons refusés</div>
                  <div className="text-lg font-bold text-rose-950 dark:text-rose-100">{analysis.duplicateCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-700 dark:text-slate-300 font-semibold">Erreurs bloquantes</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100">{analysis.invalidCount}</div>
                </div>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="max-h-[340px] overflow-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 sticky top-0">
                      <tr>
                        <th className="p-2.5">Import</th>
                        <th className="p-2.5">Ligne</th>
                        <th className="p-2.5">Établissement</th>
                        <th className="p-2.5">Catégorie / Ville</th>
                        <th className="p-2.5">Prix / Infos</th>
                        <th className="p-2.5">Source & Vérif.</th>
                        <th className="p-2.5">Contrôle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {effectiveRows.map((row) => {
                        const isBlocked = row.status === 'duplicate' || row.status === 'invalid';
                        return (
                          <tr
                            key={`${row.rowIndex}-${row.nom}`}
                            className={
                              row.status === 'duplicate' || row.status === 'invalid'
                                ? 'bg-rose-50/60 dark:bg-rose-950/20'
                                : row.status === 'incomplete'
                                ? 'bg-amber-50/50 dark:bg-amber-950/15'
                                : 'bg-white dark:bg-slate-900'
                            }
                          >
                            <td className="p-2.5 align-top">
                              <input
                                type="checkbox"
                                disabled={isBlocked}
                                checked={row.checked}
                                onChange={() => toggleRowSelection(row)}
                                aria-label={`Importer ligne ${row.rowIndex}`}
                                className="w-4 h-4"
                              />
                            </td>
                            <td className="p-2.5 align-top font-mono">#{row.rowIndex}</td>
                            <td className="p-2.5 align-top">
                              <div className="font-bold text-slate-900 dark:text-slate-100">
                                {row.nom || '—'}
                              </div>
                              <div className="text-slate-500">{row.adresse}</div>
                              <div className="text-slate-500">Tél. : {row.telephone}</div>
                            </td>
                            <td className="p-2.5 align-top">
                              <div className="font-semibold">{row.category || row.rawCategorie || '—'}</div>
                              <div className="text-slate-500">{row.cityName || row.rawVille || '—'}</div>
                            </td>
                            <td className="p-2.5 align-top tabular-nums">
                              <div className="font-semibold">
                                {row.priceKnown
                                  ? `${row.priceAmount.toLocaleString('fr-FR')} FCFA`
                                  : 'À confirmer'}
                              </div>
                              <div className="text-slate-500 max-w-[200px] truncate" title={row.description}>
                                {row.description}
                              </div>
                            </td>
                            <td className="p-2.5 align-top">
                              <div className="font-semibold">{row.sourceName || '—'}</div>
                              <div className="text-slate-500">{row.verifiedAt || '—'}</div>
                            </td>
                            <td className="p-2.5 align-top space-y-1">
                              {row.status === 'ready' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Prête
                                </span>
                              )}
                              {row.status === 'incomplete' && (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-semibold">
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    Incomplète (« À confirmer »)
                                  </span>
                                  <p className="text-[11px] text-amber-800 dark:text-amber-300">
                                    Manque : {row.incompleteFields.join(', ')}
                                  </p>
                                </div>
                              )}
                              {row.status === 'duplicate' && (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-semibold">
                                    <XCircle className="w-3.5 h-3.5" />
                                    Doublon refusé
                                  </span>
                                  <p className="text-[11px] text-rose-700 dark:text-rose-300">
                                    {row.duplicateReason}
                                  </p>
                                </div>
                              )}
                              {row.status === 'invalid' && (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-semibold">
                                    <XCircle className="w-3.5 h-3.5" />
                                    Invalide
                                  </span>
                                  <p className="text-[11px] text-rose-700 dark:text-rose-300">
                                    {row.blockingReasons.join(' · ')}
                                  </p>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            Fermer
          </button>

          {rawRows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={submitting || selectedCount === 0}
                onClick={() => void handleConfirmImport(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs font-bold disabled:opacity-50"
              >
                {submitting
                  ? 'Import en cours...'
                  : `Enregistrer en attente (${selectedCount} non publiées)`}
              </button>
              <button
                type="button"
                disabled={submitting || selectedCount === 0}
                onClick={() => void handleConfirmImport(true)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold disabled:opacity-50"
              >
                {submitting
                  ? 'Validation...'
                  : `Valider & publier (${selectedCount} en « Recensé, non vérifié »)`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
