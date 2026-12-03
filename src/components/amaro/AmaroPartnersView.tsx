import React, { useEffect, useState } from 'react';
import { Award, Copy, Check, Download, RefreshCw, ShieldAlert, TrendingUp, Users, Wallet } from 'lucide-react';
import type {
  PartnerCommissionStatus,
  PartnerProfileDoc,
  PartnerReferralDoc,
  SystemSettingDoc,
} from '../../types/amaro';
import { NumericField } from './NumericField';

export interface PartnerRegistrationInput {
  displayName: string;
  channelUrl: string;
  desiredCode: string;
  payoutChannel: 'wave' | 'orange_money' | 'mtn_money' | 'bank_transfer';
  payoutNumber: string;
  payoutHolderName: string;
}

const PAYOUT_CHANNEL_LABELS: Record<'wave' | 'orange_money' | 'mtn_money' | 'bank_transfer', string> = {
  wave: 'Wave Mobile Money',
  orange_money: 'Orange Money',
  mtn_money: 'MTN Mobile Money',
  bank_transfer: 'Virement bancaire (IBAN / RIB)',
};

interface AmaroPartnersViewProps {
  isSignedIn: boolean;
  isAdmin: boolean;
  onRequireSignIn: () => void;
  myPartner: PartnerProfileDoc | null;
  myReferrals: PartnerReferralDoc[];
  allPartners: PartnerProfileDoc[];
  allReferrals: PartnerReferralDoc[];
  countrySetting: SystemSettingDoc | null;
  onRegisterPartner: (payload: PartnerRegistrationInput) => Promise<void>;
  onAdminUpdatePartnerStatus: (
    partnerId: string,
    status: 'active' | 'suspended' | 'pending',
    customCommissionRate: number
  ) => Promise<void>;
  onAdminUpdateReferral: (
    referral: PartnerReferralDoc,
    nextStatus: PartnerCommissionStatus,
    clientPaid: boolean,
    providerSettled: boolean
  ) => Promise<void>;
  onAdminMarkReferralPaid?: (referralId: string) => Promise<void>;
  onAdminSavePartnerSettings: (
    partnerCommissionPercent: number,
    attributionWindowDays: number,
    attributionModel: 'first_touch' | 'last_touch'
  ) => Promise<void>;
  onNotify: (msg: string) => void;
}

const COMMISSION_STATUS_LABELS: Record<PartnerCommissionStatus, string> = {
  pending: '1. En attente (demande envoyée)',
  reservation_confirmed: '2. Réservation confirmée par prestataire',
  awaiting_client_payment: '3. En attente paiement client',
  awaiting_provider_settlement: '4. En attente règlement prestataire',
  validated: '5. Validée (règlements vérifiés)',
  payable: '6. Payable au partenaire',
  paid: '7. Payée',
  cancelled_or_rejected: 'Annulée ou refusée (0 XOF)',
};

export function AmaroPartnersView({
  isSignedIn,
  isAdmin,
  onRequireSignIn,
  myPartner,
  myReferrals,
  allPartners,
  allReferrals,
  countrySetting,
  onRegisterPartner,
  onAdminUpdatePartnerStatus,
  onAdminUpdateReferral,
  onAdminMarkReferralPaid,
  onAdminSavePartnerSettings,
  onNotify,
}: AmaroPartnersViewProps) {
  const [partnerName, setPartnerName] = useState<string>('');
  const [channelUrl, setChannelUrl] = useState<string>('');
  const [desiredCode, setDesiredCode] = useState<string>('');
  const [payoutChannel, setPayoutChannel] = useState<'wave' | 'orange_money' | 'mtn_money' | 'bank_transfer'>('wave');
  const [payoutNumber, setPayoutNumber] = useState<string>('');
  const [payoutHolderName, setPayoutHolderName] = useState<string>('');
  const [editingPayout, setEditingPayout] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (myPartner) {
      setPartnerName(myPartner.displayName || '');
      setChannelUrl(myPartner.channelUrl || '');
      setPayoutChannel(myPartner.payoutChannel || 'wave');
      setPayoutNumber(myPartner.payoutNumber || '');
      setPayoutHolderName(myPartner.payoutHolderName || '');
    }
  }, [myPartner]);

  const generateClientCode = () => {
    const cleanPrefix = partnerName
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5);
    const suffix = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || '2026A';
    setDesiredCode(`${cleanPrefix || 'AMARO'}-${suffix}`);
  };

  // Admin affiliate settings state
  const [defaultRate, setDefaultRate] = useState<number>(
    countrySetting?.partnerCommissionPercent ?? 5
  );
  const [windowDays, setWindowDays] = useState<number>(
    countrySetting?.attributionWindowDays ?? 30
  );
  const [attrModel, setAttrModel] = useState<'first_touch' | 'last_touch'>(
    countrySetting?.attributionModel || 'last_touch'
  );
  const [customRateByPartner, setCustomRateByPartner] = useState<Record<string, number>>({});

  const shareUrl =
    myPartner && typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${encodeURIComponent(myPartner.referralCode)}`
      : '';

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onNotify('Lien affilié copié dans le presse-papiers.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onNotify(`Lien partenaire : ${shareUrl}`);
    }
  };

  return (
    <div className="space-y-8">
      {/* Mandatory Harmonized Rule 5.2 Commission Integrity Box */}
      <section className="p-6 bg-[#0B192C] text-white border border-slate-800 rounded-2xl space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
          <Award className="w-4 h-4" />
          <span>Programme Officiel AMARO PARTNERS — Règle Unique Harmonisée</span>
        </div>
        <h2 className="font-display text-xl sm:text-2xl font-bold">
          5 % des frais de dossier réglés à l’inscription (1 000 FCFA sur 20 000 FCFA)
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
          Conformément à la règle unique AMARO.VOYAGE, votre filleul saisit votre code <strong>une seule fois à l’inscription</strong> (ou clique sur votre lien). Dès qu’il règle ses frais de dossier (20 000 FCFA), votre commission de <strong>5 % (1 000 FCFA)</strong> devient <strong>À verser</strong> — aucune ressaisie n’est demandée au moment de réserver, aucune commission récurrente, zéro multi-niveaux.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-1">
          {[
            '1. Code parrain unique utilisé à l’inscription du nouveau client',
            '2. 5 % calculés sur les frais de dossier réglés (1 000 FCFA sur 20 000 FCFA)',
            '3. Auto-parrainage bloqué & commission annulée (0 FCFA) si dossier non réglé',
            '4. Suivi transparent : À verser → Versée sur votre Mobile Money / compte',
          ].map((rule) => (
            <div
              key={rule}
              className="p-3 bg-slate-900/90 border border-slate-700 rounded-xl font-medium text-slate-200"
            >
              {rule}
            </div>
          ))}
        </div>
      </section>

      {!isSignedIn ? (
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
          <h3 className="font-display text-lg font-bold">
            Rejoindre AMARO PARTNERS
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Connectez-vous avec Google pour demander votre code parrain unique et suivre vos réservations apportées en toute transparence.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="min-h-[44px] px-5 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl"
          >
            Se connecter avec Google
          </button>
        </div>
      ) : !myPartner ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmitting(true);
            try {
              await onRegisterPartner({
                displayName: partnerName.trim(),
                channelUrl: channelUrl.trim(),
                desiredCode: desiredCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                payoutChannel,
                payoutNumber: payoutNumber.trim(),
                payoutHolderName: payoutHolderName.trim(),
              });
            } finally {
              setSubmitting(false);
            }
          }}
          className="max-w-2xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4"
        >
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Créer mon compte &amp; code AMARO PARTNERS
          </h3>
          <p className="text-xs text-slate-500">
            Votre code parrain unique est activé immédiatement. Lorsque vos filleuls inscrits avec votre code règlent leurs frais de dossier (20 000 FCFA), votre commission (5 %, soit 1 000 FCFA) passe au statut « À verser » (fenêtre de {countrySetting?.attributionWindowDays ?? 30} jours).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">
                Nom du média / créateur / parrain *
              </label>
              <input
                type="text"
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                required
                minLength={2}
                maxLength={110}
                placeholder="Ex : Ivoire Découverte Média"
                className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Code parrain souhaité (optionnel — généré sinon)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={desiredCode}
                  onChange={(e) =>
                    setDesiredCode(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                    )
                  }
                  placeholder="Laissez vide ou saisissez"
                  maxLength={32}
                  className="flex-1 min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                />
                <button
                  type="button"
                  onClick={generateClientCode}
                  title="Générer un code automatiquement"
                  className="min-h-[44px] px-3 py-2 inline-flex items-center gap-1 text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:border-teal-600 shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Générer</span>
                </button>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">
                Lien chaîne YouTube, Instagram, TikTok, Blog ou Réseau social (optionnel)
              </label>
              <input
                type="url"
                value={channelUrl}
                onChange={(e) => setChannelUrl(e.target.value)}
                placeholder="https://..."
                className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Canal de versement automatique *
              </label>
              <select
                value={payoutChannel}
                onChange={(e) =>
                  setPayoutChannel(
                    e.target.value as 'wave' | 'orange_money' | 'mtn_money' | 'bank_transfer'
                  )
                }
                className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              >
                <option value="wave">Wave Mobile Money</option>
                <option value="orange_money">Orange Money</option>
                <option value="mtn_money">MTN Mobile Money</option>
                <option value="bank_transfer">Virement bancaire (IBAN / RIB)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Numéro Mobile Money / Compte *
              </label>
              <input
                type="text"
                value={payoutNumber}
                onChange={(e) => setPayoutNumber(e.target.value)}
                required
                minLength={6}
                maxLength={60}
                placeholder="Ex : +225 07 00 00 00 00"
                className="w-full min-h-[44px] px-3.5 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">
                Nom du titulaire du compte de versement *
              </label>
              <input
                type="text"
                value={payoutHolderName}
                onChange={(e) => setPayoutHolderName(e.target.value)}
                required
                minLength={2}
                maxLength={100}
                placeholder="Nom complet figurant sur Wave / Orange / MTN / Banque"
                className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-6 py-2.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl"
          >
            {submitting ? 'Activation...' : 'Activer mon code partenaire maintenant'}
          </button>
        </form>
      ) : (
        <div className="space-y-6">
          {/* Partner Dashboard */}
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs text-slate-500 block">
                  Compte Partenaire : <strong>{myPartner.displayName}</strong>
                </span>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Code Parrain : <span className="font-mono text-teal-700 dark:text-teal-400">{myPartner.referralCode}</span>
                </h3>
              </div>
              <div className="text-xs font-semibold">
                Statut :{' '}
                <span
                  className={
                    myPartner.status === 'active'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : myPartner.status === 'suspended'
                      ? 'text-red-600'
                      : 'text-amber-600'
                  }
                >
                  {myPartner.status === 'active'
                    ? 'Actif & Autorisé'
                    : myPartner.status === 'suspended'
                    ? 'Suspendu'
                    : 'En attente de validation Admin'}
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <code className="text-xs font-mono break-all text-slate-800 dark:text-slate-200">
                {shareUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copié' : 'Copier mon lien'}</span>
              </button>
            </div>

            {/* Partner Auto-Payout Coordinates */}
            <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-300">
                  <Wallet className="w-4 h-4 shrink-0" />
                  <span>
                    Versement automatique configuré :{' '}
                    {myPartner.payoutChannel
                      ? PAYOUT_CHANNEL_LABELS[myPartner.payoutChannel]
                      : 'Non configuré'}{' '}
                    {myPartner.payoutNumber ? `· ${myPartner.payoutNumber}` : ''}{' '}
                    {myPartner.payoutHolderName ? `(${myPartner.payoutHolderName})` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingPayout((prev) => !prev)}
                  className="text-xs font-bold text-teal-700 dark:text-teal-400 underline"
                >
                  {editingPayout ? 'Fermer' : 'Modifier mes coordonnées de versement'}
                </button>
              </div>
              {editingPayout && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSubmitting(true);
                    try {
                      await onRegisterPartner({
                        displayName: myPartner.displayName,
                        channelUrl: myPartner.channelUrl || '',
                        desiredCode: myPartner.referralCode,
                        payoutChannel,
                        payoutNumber: payoutNumber.trim(),
                        payoutHolderName: payoutHolderName.trim(),
                      });
                      setEditingPayout(false);
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1"
                >
                  <select
                    value={payoutChannel}
                    onChange={(e) =>
                      setPayoutChannel(
                        e.target.value as 'wave' | 'orange_money' | 'mtn_money' | 'bank_transfer'
                      )
                    }
                    className="min-h-[40px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="wave">Wave Mobile Money</option>
                    <option value="orange_money">Orange Money</option>
                    <option value="mtn_money">MTN Mobile Money</option>
                    <option value="bank_transfer">Virement bancaire</option>
                  </select>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={payoutNumber}
                    onChange={(e) => setPayoutNumber(e.target.value)}
                    placeholder="Numéro / Compte"
                    className="min-h-[40px] px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={payoutHolderName}
                      onChange={(e) => setPayoutHolderName(e.target.value)}
                      placeholder="Nom titulaire"
                      className="flex-1 min-h-[40px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg"
                    >
                      {submitting ? '...' : 'Sauver'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl">
                <span className="text-xs text-slate-500 block">Demandes rattachées</span>
                <strong className="font-mono text-lg font-bold">
                  {myReferrals.length}
                </strong>
              </div>
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl">
                <span className="text-xs text-slate-500 block">Règle unique (1re transaction)</span>
                <strong className="font-mono text-lg font-bold">
                  {countrySetting?.partnerCommissionPercent ?? 5}% revenu AMARO
                </strong>
              </div>
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl">
                <span className="text-xs text-slate-500 block">Commissions payables</span>
                <strong className="font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  {myReferrals
                    .filter((r) => r.status === 'payable')
                    .reduce((s, r) => s + r.commissionAmount, 0)
                    .toLocaleString('fr-FR')}{' '}
                  XOF
                </strong>
              </div>
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl">
                <span className="text-xs text-slate-500 block">Commissions déjà versées</span>
                <strong className="font-mono text-lg font-bold">
                  {myReferrals
                    .filter((r) => r.status === 'paid')
                    .reduce((s, r) => s + r.commissionAmount, 0)
                    .toLocaleString('fr-FR')}{' '}
                  XOF
                </strong>
              </div>
            </div>

            {/* Partner's Referral History */}
            <div className="space-y-2 pt-2">
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Suivi de mes réservations apportées ({myReferrals.length})
              </h4>
              {myReferrals.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Aucune réservation attribuée à votre code pour le moment.
                </p>
              ) : (
                <div className="space-y-2">
                  {myReferrals.map((ref) => (
                    <div
                      key={ref.id}
                      className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                    >
                      <div>
                        <strong className="block text-slate-900 dark:text-slate-100">
                          {ref.serviceTitle}
                        </strong>
                        <span className="text-slate-500 block">
                          Montant réservation : {ref.reservationAmount.toLocaleString('fr-FR')}{' '}
                          {ref.currency} · Commission ({ref.commissionRatePercent}%) :{' '}
                          <strong className="font-mono">
                            {ref.commissionAmount.toLocaleString('fr-FR')} {ref.currency}
                          </strong>
                        </span>
                        {ref.payoutStatus === 'auto_disbursed' && ref.autoPayoutRef && (
                          <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 block mt-0.5">
                            Versé automatiquement · Réf. {ref.autoPayoutRef}
                            {ref.paidAtIso ? ` (${ref.paidAtIso.slice(0, 10)})` : ''}
                          </span>
                        )}
                      </div>
                      <span
                        className={`font-semibold ${
                          ref.status === 'paid'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : ref.status === 'cancelled_or_rejected'
                            ? 'text-red-600'
                            : 'text-teal-700 dark:text-teal-400'
                        }`}
                      >
                        {ref.status === 'paid'
                          ? 'Versée'
                          : ref.status === 'cancelled_or_rejected'
                          ? 'Annulée'
                          : ref.status === 'payable' || ref.status === 'validated'
                          ? 'À verser'
                          : COMMISSION_STATUS_LABELS[ref.status]}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          ADMIN GOVERNANCE FOR AMARO PARTNERS
         ===================================================================== */}
      {isAdmin && (
        <section className="p-6 bg-white dark:bg-slate-900 border-2 border-teal-700/40 rounded-2xl space-y-6">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            <TrendingUp className="w-4 h-4" />
            <span>Gouvernance Administrateur — AMARO PARTNERS &amp; Validation des Commissions</span>
          </div>

          {/* Global Attribution & Default Commission Settings */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onAdminSavePartnerSettings(defaultRate, windowDays, attrModel);
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">
                Commission affilié par défaut (%)
              </label>
              <NumericField
                min={0}
                max={50}
                step={0.1}
                value={defaultRate}
                onValueChange={(v) => setDefaultRate(v)}
                className="w-full min-h-[44px] px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Fenêtre d’attribution (jours)
              </label>
              <NumericField
                min={1}
                max={365}
                value={windowDays}
                onValueChange={(v) => setWindowDays(v)}
                className="w-full min-h-[44px] px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Modèle d’attribution
              </label>
              <select
                value={attrModel}
                onChange={(e) =>
                  setAttrModel(e.target.value as 'first_touch' | 'last_touch')
                }
                className="w-full min-h-[44px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                <option value="last_touch">Dernier clic valide (last_touch)</option>
                <option value="first_touch">Premier clic valide (first_touch)</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] rounded-lg"
            >
              Enregistrer règles Partners
            </button>
          </form>

          {/* Partner Accounts Approval */}
          <div className="space-y-3">
            <h4 className="font-display text-base font-bold flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-600" />
              <span>Comptes Partenaires inscrits ({allPartners.length})</span>
            </h4>
            {allPartners.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun partenaire inscrit.</p>
            ) : (
              <div className="space-y-2.5">
                {allPartners.map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <strong className="text-sm">{p.displayName}</strong> · Code{' '}
                      <code className="font-mono font-bold">{p.referralCode}</code> · Statut :{' '}
                      <strong>{p.status}</strong>
                      <div className="text-slate-500">{p.channelUrl}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <NumericField
                        min={0}
                        max={50}
                        step={0.1}
                        value={customRateByPartner[p.id] ?? p.customCommissionRate ?? 0}
                        onValueChange={(v) =>
                          setCustomRateByPartner((prev) => ({
                            ...prev,
                            [p.id]: v,
                          }))
                        }
                        placeholder="Taux %"
                        aria-label="Taux personnalisé"
                        className="w-20 min-h-[44px] px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void onAdminUpdatePartnerStatus(
                            p.id,
                            'active',
                            customRateByPartner[p.id] ?? p.customCommissionRate
                          )
                        }
                        className="min-h-[44px] px-3 py-1 font-semibold text-white bg-emerald-700 rounded-lg"
                      >
                        Activer
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onAdminUpdatePartnerStatus(
                            p.id,
                            'suspended',
                            customRateByPartner[p.id] ?? p.customCommissionRate
                          )
                        }
                        className="min-h-[44px] px-3 py-1 font-semibold text-red-700 bg-red-100 rounded-lg"
                      >
                        Suspendre
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Referrals Validation Queue + Weekly CSV Payout Export */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-base font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>Contrôle des Commissions sur Réservations Réelles ({allReferrals.length})</span>
              </h4>
              {allReferrals.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {(() => {
                    const sevenDaysAgo = Date.now() - 7 * 24 * 3600 * 1000;
                    const weeklyRows = allReferrals.filter((r) => {
                      const ts = Date.parse(r.paidAtIso || '') || 0;
                      return ts === 0 || ts >= sevenDaysAgo;
                    });
                    const payableSum = weeklyRows
                      .filter((r) => r.status === 'payable' || r.status === 'validated')
                      .reduce((sum, r) => sum + Number(r.commissionAmount || 0), 0);
                    const exportCsv = (scope: 'week' | 'all') => {
                      const rows = scope === 'week' ? weeklyRows : allReferrals;
                      const esc = (raw: unknown) => {
                        let s = String(raw ?? '').replace(/\r?\n/g, ' ');
                        if (/^[=+\-@]/.test(s)) s = "'" + s;
                        if (/[";,]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
                        return s;
                      };
                      const partnerMap = new Map(allPartners.map((p) => [p.id, p]));
                      const header = [
                        'Référence',
                        'Réservation',
                        'Date versement',
                        'Code',
                        'Bénéficiaire',
                        'Prestation',
                        'Canal versement',
                        'Numéro versement',
                        'Montant réservation',
                        'Commission',
                        'Devise',
                        'Statut',
                        'Payé',
                      ].join(';');
                      const lines = rows.map((r) => {
                        const partner = partnerMap.get(r.partnerId);
                        return [
                          esc(r.autoPayoutRef || r.id),
                          esc(r.reservationId),
                          esc(r.paidAtIso || ''),
                          esc(r.referralCode),
                          esc(partner?.payoutHolderName || partner?.displayName || ''),
                          esc(r.serviceTitle),
                          esc(partner?.payoutChannel || ''),
                          esc(partner?.payoutNumber || ''),
                          esc(r.reservationAmount),
                          esc(r.commissionAmount),
                          esc(r.currency),
                          esc(
                            r.status === 'payable' || r.status === 'validated'
                              ? 'À verser'
                              : r.status === 'paid'
                              ? 'Versée'
                              : r.status === 'cancelled_or_rejected'
                              ? 'Annulée'
                              : 'En attente'
                          ),
                          esc(r.status === 'paid' ? 'OUI' : 'NON'),
                        ].join(';');
                      });
                      const csvContent = '\uFEFF' + [header, ...lines].join('\r\n');
                      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      const stamp = new Date().toISOString().slice(0, 10);
                      a.href = url;
                      a.download = `amaro-commissions-${scope === 'week' ? '7j' : 'tout'}-${stamp}.csv`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      onNotify(`Export CSV (${rows.length} ligne(s)) téléchargé.`);
                    };
                    return (
                      <>
                        <span className="text-xs font-mono text-teal-800 dark:text-teal-300 font-semibold">
                          À reverser : {payableSum.toLocaleString('fr-FR')} XOF
                        </span>
                        <button
                          type="button"
                          onClick={() => exportCsv('week')}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0B192C] text-white dark:bg-teal-500 dark:text-slate-950 rounded-xl"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Exporter CSV hebdomadaire</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => exportCsv('all')}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>CSV complet</span>
                        </button>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
            {allReferrals.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aucune commission partenaire en attente.
              </p>
            ) : (
              <div className="space-y-2.5">
                {allReferrals.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <strong>
                        Code {r.referralCode} — {r.serviceTitle}
                      </strong>
                      <span className="font-mono font-bold">
                        Commission : {r.commissionAmount.toLocaleString('fr-FR')} {r.currency} ({r.commissionRatePercent}%)
                      </span>
                    </div>
                    <div className="text-slate-500">
                      Statut actuel : <strong>{COMMISSION_STATUS_LABELS[r.status]}</strong> · Paiement client :{' '}
                      <strong>{r.clientPaid ? 'Oui' : 'Non'}</strong> · Règlement prestataire :{' '}
                      <strong>{r.providerSettled ? 'Oui' : 'Non'}</strong>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void onAdminUpdateReferral(
                            r,
                            'awaiting_provider_settlement',
                            true,
                            r.providerSettled
                          )
                        }
                        className="min-h-[44px] px-2.5 py-1 font-semibold bg-slate-200 dark:bg-slate-800 rounded-lg"
                      >
                        1. Confirmer paiement client
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onAdminUpdateReferral(r, 'payable', true, true)
                        }
                        className="min-h-[44px] px-2.5 py-1 font-semibold text-white bg-teal-700 rounded-lg"
                      >
                        2. Confirmer règlement prestataire → Payable
                      </button>
                      {r.status !== 'paid' && r.status !== 'cancelled_or_rejected' && (
                        <button
                          type="button"
                          onClick={() =>
                            onAdminMarkReferralPaid
                              ? void onAdminMarkReferralPaid(r.id)
                              : void onAdminUpdateReferral(r, 'paid', true, true)
                          }
                          className="min-h-[44px] px-2.5 py-1 font-semibold text-white bg-emerald-700 rounded-lg"
                        >
                          Marquer versée
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void onAdminUpdateReferral(
                            r,
                            'cancelled_or_rejected',
                            false,
                            false
                          )
                        }
                        className="min-h-[44px] px-2.5 py-1 font-semibold text-red-700 bg-red-100 rounded-lg"
                      >
                        Annuler (0 XOF)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
