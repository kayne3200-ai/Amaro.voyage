import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { authorizedFetch } from '../../lib/apiClient';

interface ReferralCodeFieldProps {
  referralCode: string;
  onReferralCodeChange: (nextCode: string) => void;
  compact?: boolean;
  label?: string;
}

export const ReferralCodeField: React.FC<ReferralCodeFieldProps> = ({
  referralCode,
  onReferralCodeChange,
  compact = false,
  label = 'Code d’affiliation ou de parrainage (optionnel)',
}) => {
  const [draftCode, setDraftCode] = useState<string>(referralCode || '');
  const [checking, setChecking] = useState<boolean>(false);
  const [status, setStatus] = useState<{
    state: 'idle' | 'valid' | 'invalid';
    message?: string;
  }>({ state: 'idle' });

  useEffect(() => {
    setDraftCode(referralCode || '');
    if (!referralCode) {
      setStatus({ state: 'idle' });
    }
  }, [referralCode]);

  const validateCode = async (raw: string) => {
    const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    setDraftCode(clean);
    if (!clean) {
      onReferralCodeChange('');
      setStatus({ state: 'idle' });
      return;
    }
    if (clean.length < 3) {
      setStatus({
        state: 'invalid',
        message: 'Le code doit contenir au moins 3 caractères.',
      });
      return;
    }

    setChecking(true);
    try {
      const res = await authorizedFetch(
        `/api/amaro/partners/validate-code?code=${encodeURIComponent(clean)}`
      );
      const body = await res.json();
      if (body.valid) {
        onReferralCodeChange(body.referralCode || clean);
        setStatus({
          state: 'valid',
          message:
            body.reason ||
            `Code valide (${body.partnerDisplayName || clean})`,
        });
      } else {
        onReferralCodeChange('');
        setStatus({
          state: 'invalid',
          message: body.reason || `Code « ${clean} » introuvable ou inactif.`,
        });
      }
    } catch {
      onReferralCodeChange(clean);
      setStatus({
        state: 'invalid',
        message: 'Vérification temporairement indisponible ; le code sera contrôlé côté serveur.',
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className={`${
        compact ? 'p-3' : 'p-3.5'
      } rounded-xl bg-amber-50/60 dark:bg-slate-950 border border-amber-200 dark:border-slate-800 space-y-2`}
    >
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
          <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>{label}</span>
        </label>
        {referralCode && (
          <button
            type="button"
            onClick={() => {
              setDraftCode('');
              onReferralCodeChange('');
              setStatus({ state: 'idle' });
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-600"
          >
            <X className="w-3 h-3" />
            <span>Retirer</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={draftCode}
          onChange={(e) => {
            const next = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
            setDraftCode(next);
            if (!next) {
              onReferralCodeChange('');
              setStatus({ state: 'idle' });
            }
          }}
          placeholder="Ex : AMARO-A1B2C3"
          maxLength={40}
          className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-mono uppercase bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:border-[#0B192C] dark:focus:border-amber-400"
        />
        <button
          type="button"
          disabled={checking || draftCode.trim().length < 3}
          onClick={() => void validateCode(draftCode)}
          className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0B192C] dark:bg-amber-400 text-white dark:text-slate-950 disabled:opacity-45 whitespace-nowrap"
        >
          {checking ? 'Vérif...' : 'Appliquer'}
        </button>
      </div>

      {status.state === 'valid' && (
        <p className="flex items-start gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{status.message}</span>
        </p>
      )}
      {status.state === 'invalid' && (
        <p className="flex items-start gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{status.message}</span>
        </p>
      )}
      {status.state === 'idle' && referralCode && (
        <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
          Code actif mémorisé : <strong className="font-mono">{referralCode}</strong> (cliquez sur Appliquer pour confirmer son éligibilité).
        </p>
      )}
    </div>
  );
};
