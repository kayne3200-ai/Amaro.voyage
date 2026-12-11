import { useEffect, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { LocaleCode, ReservationDoc } from '../../types/amaro';
import {
  buildTripIcsContent,
  buildVoucherQrPayload,
  downloadIcsFile,
  generateQrDataUrl,
} from '../../lib/travelExports';

interface TravelerVoucherModalProps {
  reservation: ReservationDoc | null;
  locale?: LocaleCode;
  travelerName?: string;
  cityName?: string;
  onClose: () => void;
}

export function TravelerVoucherModal({
  reservation,
  locale = 'fr',
  travelerName,
  cityName,
  onClose,
}: TravelerVoucherModalProps) {
  const isFr = locale !== 'en';
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrLoading, setQrLoading] = useState<boolean>(false);
  const [qrError, setQrError] = useState<string>('');

  const isConfirmedPaid = Boolean(
    reservation &&
      reservation.status === 'confirmed' &&
      reservation.paymentStatus === 'succeeded'
  );

  useEffect(() => {
    if (!reservation || !isConfirmedPaid) {
      setQrDataUrl('');
      setQrError('');
      return;
    }
    let cancelled = false;
    setQrLoading(true);
    setQrError('');
    const payload = buildVoucherQrPayload(
      reservation,
      reservation.onlinePaymentRef || reservation.clientTxRef || undefined
    );
    generateQrDataUrl(payload)
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrError(
            isFr
              ? 'Impossible de générer le QR code sur ce navigateur.'
              : 'Unable to generate QR code in this browser.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reservation, isConfirmedPaid, isFr]);

  if (!reservation) return null;

  const displayCity = cityName || reservation.cityId;

  const handleDownloadIcs = () => {
    const ics = buildTripIcsContent({
      folderTitle: `AMARO - ${reservation.serviceTitle}`,
      reservations: [reservation],
      items: [],
    });
    downloadIcsFile(`amaro-pass-${reservation.id.slice(0, 14)}.ics`, ics);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isFr ? 'Pass Voyageur AMARO' : 'AMARO Travel Pass'}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-br from-[#071826] via-[#0B2235] to-[#0E2F2C] text-white p-5 sm:p-6 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5" />
              <span>AMARO.VOYAGE · {isFr ? 'Pass Voyageur Officiel' : 'Official Travel Pass'}</span>
            </p>
            <h2 className="font-display text-xl font-bold leading-tight">
              {reservation.serviceTitle}
            </h2>
            <p className="text-xs font-mono text-slate-300 tabular-nums">
              Réf. {reservation.id}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isFr ? 'Fermer le Pass' : 'Close pass'}
            className="min-w-[40px] min-h-[40px] rounded-full bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {!isConfirmedPaid ? (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-bold">
                {isFr
                  ? 'Pass QR disponible après confirmation et règlement validé'
                  : 'QR Pass unlocked once booking is confirmed and paid'}
              </p>
              <p>
                {isFr
                  ? 'Votre justificatif définitif avec QR code apparaîtra automatiquement dès la confirmation finale.'
                  : 'Your official voucher with scannable QR code will appear automatically once confirmed.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800">
              <div className="w-40 h-40 rounded-xl bg-white p-2 border border-stone-200 flex items-center justify-center shrink-0">
                {qrLoading ? (
                  <span className="text-xs text-slate-500">Génération...</span>
                ) : qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code AMARO ${reservation.id}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-rose-600 text-center px-2">
                    {qrError || 'QR indisponible'}
                  </span>
                )}
              </div>

              <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300 flex-1">
                <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{isFr ? 'Confirmé & réglé' : 'Confirmed & paid'}</span>
                </div>
                <p className="leading-relaxed">
                  {isFr
                    ? 'Présentez ce Pass à votre arrivée auprès du prestataire ou de votre accompagnateur AMARO.'
                    : 'Present this Pass on arrival to the partner or your AMARO host.'}
                </p>
                {travelerName && (
                  <p className="text-slate-500 dark:text-slate-400">
                    {isFr ? 'Titulaire :' : 'Guest:'}{' '}
                    <strong className="text-slate-900 dark:text-white">{travelerName}</strong>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Core Reservation Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 space-y-1">
              <span className="text-slate-500 block">{isFr ? 'Destination' : 'City'}</span>
              <strong className="text-slate-900 dark:text-white capitalize flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-teal-600" />
                <span>{displayCity}</span>
              </strong>
            </div>

            <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 space-y-1 tabular-nums">
              <span className="text-slate-500 block">{isFr ? 'Dates & heure' : 'Dates & time'}</span>
              <strong className="text-slate-900 dark:text-white font-mono">
                {reservation.scheduledDate}
                {reservation.checkOutDate ? ` → ${reservation.checkOutDate}` : ''}
                {reservation.scheduledTime ? ` · ${reservation.scheduledTime}` : ''}
              </strong>
            </div>

            <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 space-y-1 tabular-nums">
              <span className="text-slate-500 block">{isFr ? 'Voyageurs' : 'Travelers'}</span>
              <strong className="text-slate-900 dark:text-white flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-teal-600" />
                <span>{reservation.participants}</span>
              </strong>
            </div>

            <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 space-y-1 tabular-nums">
              <span className="text-slate-500 block">{isFr ? 'Règlement sur place' : 'Due on site'}</span>
              <strong className="text-slate-900 dark:text-white font-mono">
                {Number(reservation.payOnSiteAmount || 0) > 0
                  ? `${Math.round(Number(reservation.payOnSiteAmount)).toLocaleString('fr-FR')} ${
                      reservation.currency === 'XOF' ? 'FCFA' : reservation.currency
                    }`
                  : isFr
                  ? 'Aucun reste à payer'
                  : 'Nothing due on site'}
              </strong>
            </div>
          </div>

          {(reservation.pickupLocation || reservation.dropoffLocation) && (
            <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-xs text-teal-950 dark:text-teal-100 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>{isFr ? 'Prise en charge & trajet' : 'Pickup & route'}</span>
              </p>
              {reservation.pickupLocation && (
                <p>
                  {isFr ? 'Départ :' : 'Pickup:'} <strong>{reservation.pickupLocation}</strong>
                </p>
              )}
              {reservation.dropoffLocation && (
                <p>
                  {isFr ? 'Destination :' : 'Drop-off:'}{' '}
                  <strong>{reservation.dropoffLocation}</strong>
                </p>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-600 transition-colors"
            >
              <CalendarPlus className="w-4 h-4 text-teal-600" />
              <span>{isFr ? 'Ajouter à mon agenda (.ics)' : 'Add to calendar (.ics)'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 text-white text-xs font-bold transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>{isFr ? 'Imprimer / PDF' : 'Print / PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
