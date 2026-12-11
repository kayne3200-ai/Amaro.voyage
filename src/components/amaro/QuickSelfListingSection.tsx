import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import type { CatalogueItem, ServiceCategory } from '../../types/amaro';
import { authorizedFetch } from '../../lib/apiClient';
import { sanitizePlainText, toSafeExternalUrl, validatePhoneCiOrIntl } from '../../lib/formValidation';

const SELF_LISTING_CATEGORY_OPTIONS: Array<{ value: ServiceCategory; label: string }> = [
  { value: 'accommodation', label: 'Hébergement (hôtel, résidence, maison d’hôtes)' },
  { value: 'restaurant', label: 'Restauration (restaurant, maquis, table locale)' },
  { value: 'transport', label: 'Transport (véhicule avec chauffeur, taxi, navette)' },
  { value: 'site', label: 'Site touristique ou loisir' },
  { value: 'translation', label: 'Guide / accompagnement' },
  { value: 'shopping', label: 'Artisanat / boutique locale' },
  { value: 'wellness', label: 'Bien-être / spa' },
];

interface QuickSelfListingSectionProps {
  isSignedIn: boolean;
  cities: Array<{ id: string; name: string }>;
  onRequireSignIn: () => void;
  onNotify?: (message: string) => void;
}

export const QuickSelfListingSection: React.FC<QuickSelfListingSectionProps> = ({
  isSignedIn,
  cities,
  onRequireSignIn,
  onNotify,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [nom, setNom] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('restaurant');
  const [cityId, setCityId] = useState<string>(() => {
    const nonAbidjan = cities.find((c) => c.id !== 'abidjan');
    return nonAbidjan?.id || cities[0]?.id || 'yamoussoukro';
  });
  const [address, setAddress] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [priceAmount, setPriceAmount] = useState<string>('');
  const [priceToConfirm, setPriceToConfirm] = useState<boolean>(false);
  const [description, setDescription] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>(['']);
  const [photoSource, setPhotoSource] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [mySubmissions, setMySubmissions] = useState<CatalogueItem[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  const abidjanCities = cities.filter((c) => c.id === 'abidjan');
  const outsideAbidjanCities = cities.filter((c) => c.id !== 'abidjan');

  useEffect(() => {
    if (!isSignedIn) {
      setMySubmissions([]);
      return;
    }
    let active = true;
    setLoadingSubmissions(true);
    authorizedFetch('/api/amaro/provider/my-submissions')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.submissions) return;
        const list = (data.submissions as CatalogueItem[]).filter((s) =>
          s.providerId?.startsWith('prv-ref-') || s.dataOrigin === 'pending_verification'
        );
        setMySubmissions(list);
      })
      .catch(() => {
        // Non-blocking
      })
      .finally(() => {
        if (active) setLoadingSubmissions(false);
      });
    return () => {
      active = false;
    };
  }, [isSignedIn]);

  const handleOpenClick = () => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setIsOpen((v) => !v);
  };

  const handleAddPhotoRow = () => {
    if (photoUrls.length >= 5) return;
    setPhotoUrls((prev) => [...prev, '']);
  };

  const handleRemovePhotoRow = (idx: number) => {
    setPhotoUrls((prev) => (prev.length <= 1 ? [''] : prev.filter((_, i) => i !== idx)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }

    const nameRes = sanitizePlainText(nom.trim(), {
      fieldLabel: 'Nom de l’établissement',
      minLength: 2,
      maxLength: 150,
      required: true,
    });
    if (!nameRes.valid || !nameRes.value) {
      setErrorMsg(nameRes.error || 'Indiquez le nom de votre établissement.');
      return;
    }

    const phoneRes = validatePhoneCiOrIntl(whatsapp.trim(), true);
    if (!phoneRes.valid || !phoneRes.value) {
      setErrorMsg(phoneRes.error || 'Numéro WhatsApp invalide (exemple : +2250700000000).');
      return;
    }

    if (!priceToConfirm && (!priceAmount.trim() || Number(priceAmount) <= 0)) {
      setErrorMsg('Indiquez un prix indicatif en FCFA ou cochez « Prix à confirmer ».');
      return;
    }

    const descRes = sanitizePlainText(description.trim(), {
      fieldLabel: 'Description',
      minLength: 10,
      maxLength: 1600,
      required: true,
    });
    if (!descRes.valid || !descRes.value) {
      setErrorMsg(descRes.error || 'Rédigez une description d’au moins 10 caractères.');
      return;
    }

    const addrRes = sanitizePlainText(address.trim(), {
      fieldLabel: 'Adresse',
      maxLength: 220,
      required: false,
    });
    if (!addrRes.valid) {
      setErrorMsg(addrRes.error || 'Adresse invalide.');
      return;
    }

    const photoSourceRes = sanitizePlainText(photoSource.trim(), {
      fieldLabel: 'Source des photos',
      maxLength: 300,
      required: false,
    });
    if (!photoSourceRes.valid) {
      setErrorMsg(photoSourceRes.error || 'Source des photos invalide.');
      return;
    }

    const nonEmptyPhotos = photoUrls.map((u) => u.trim()).filter(Boolean);
    const validPhotos = nonEmptyPhotos.filter((u) => Boolean(toSafeExternalUrl(u)));
    if (nonEmptyPhotos.length > 0 && validPhotos.length !== nonEmptyPhotos.length) {
      setErrorMsg('Chaque lien photo doit commencer par https:// ou http://.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await authorizedFetch('/api/amaro/provider/submit-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: nameRes.value,
          category,
          cityId,
          address: addrRes.value || 'À confirmer',
          whatsapp: phoneRes.value,
          priceAmount: priceToConfirm ? 0 : Math.round(Number(priceAmount || 0)),
          priceToConfirm,
          description: descRes.value,
          photoUrls: validPhotos,
          photoSource: photoSourceRes.value || '',
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(data?.error || `Échec d’enregistrement (${resp.status}).`);
        return;
      }

      if (data?.service) {
        setMySubmissions((prev) => [data.service as CatalogueItem, ...prev]);
      }
      const msg =
        data?.message ||
        'Établissement enregistré « En attente ». Il sera visible par les voyageurs après validation par l’admin.';
      setSuccessMsg(msg);
      onNotify?.(msg);
      setNom('');
      setAddress('');
      setPriceAmount('');
      setPriceToConfirm(false);
      setDescription('');
      setPhotoUrls(['']);
      setPhotoSource('');
    } catch {
      setErrorMsg('Erreur réseau lors de l’envoi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="referencer-etablissement"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-900 p-6 sm:p-8 space-y-5 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
            <Building2 className="w-4 h-4" />
            <span>Inscription prestataire · Hors Abidjan &amp; Abidjan</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Référencer mon établissement
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Ajoutez directement votre hôtel, restaurant, transport ou site touristique (à Abidjan ou hors Abidjan). Votre fiche arrive en statut <strong>« En attente »</strong> et n’est visible aux voyageurs qu’après validation de l’administrateur.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenClick}
          className="min-h-[48px] px-5 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shrink-0 shadow-xs inline-flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>{isOpen ? 'Masquer le formulaire' : 'Référencer mon établissement'}</span>
        </button>
      </div>

      {isOpen && isSignedIn && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 text-xs sm:text-sm"
        >
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 font-semibold text-xs">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 font-semibold text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nom de l&apos;établissement *
              </label>
              <input
                type="text"
                required
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                placeholder="Ex. : Restaurant La Lagune d’Assinie"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Catégorie *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ServiceCategory)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {SELF_LISTING_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ville (hors Abidjan ou Abidjan) *
              </label>
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {outsideAbidjanCities.length > 0 && (
                  <optgroup label="Villes hors Abidjan">
                    {outsideAbidjanCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (hors Abidjan)
                      </option>
                    ))}
                  </optgroup>
                )}
                {abidjanCities.length > 0 && (
                  <optgroup label="Abidjan">
                    {abidjanCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Téléphone WhatsApp *
              </label>
              <input
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+225 07 00 00 00 00"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Prix indicatif (FCFA) {!priceToConfirm ? '*' : ''}
              </label>
              <div className="space-y-2">
                <input
                  type="number"
                  min={0}
                  disabled={priceToConfirm}
                  value={priceToConfirm ? '' : priceAmount}
                  onChange={(e) => setPriceAmount(e.target.value)}
                  placeholder={priceToConfirm ? 'À confirmer' : 'Ex. : 15000'}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                />
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={priceToConfirm}
                    onChange={(e) => setPriceToConfirm(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span>Tarif variable / À confirmer</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Adresse ou quartier (optionnel)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ex. : Route du Canal, PK 12 (sinon : À confirmer)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Description de l&apos;établissement *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez votre cadre, vos spécialités, véhicules ou prestations proposées..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <ImageIcon className="w-4 h-4 text-teal-700" />
                <span>Photos réelles (liens HTTPS)</span>
              </div>
              {photoUrls.length < 5 && (
                <button
                  type="button"
                  onClick={handleAddPhotoRow}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter une photo</span>
                </button>
              )}
            </div>

            <div className="space-y-2">
              {photoUrls.map((url, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="url"
                    value={url}
                    onChange={(e) =>
                      setPhotoUrls((prev) =>
                        prev.map((item, i) => (i === idx ? e.target.value : item))
                      )
                    }
                    placeholder={`Lien HTTPS photo ${idx + 1} (ex. : https://...)`}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  {photoUrls.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePhotoRow(idx)}
                      aria-label={`Retirer la photo ${idx + 1}`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-rose-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Page source / crédit des photos (optionnel)
              </label>
              <input
                type="text"
                value={photoSource}
                onChange={(e) => setPhotoSource(e.target.value)}
                placeholder="Ex. : Site officiel ou page Instagram de l'établissement"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-slate-500">
              Statut initial : <strong className="text-amber-700 dark:text-amber-300">En attente</strong> (visible uniquement après validation Admin).
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Envoi en cours...' : 'Envoyer pour validation'}</span>
            </button>
          </div>
        </form>
      )}

      {isSignedIn && (loadingSubmissions || mySubmissions.length > 0) && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Mes demandes de référencement ({mySubmissions.length})
          </h3>
          {loadingSubmissions ? (
            <p className="text-xs text-slate-500">Chargement de vos demandes...</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {mySubmissions.map((sub) => (
                <div
                  key={sub.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {sub.title}
                    </div>
                    <div className="text-slate-500">
                      <span className="capitalize font-semibold">{sub.cityId}</span> ·{' '}
                      {sub.priceKnown !== false && sub.priceAmount > 0
                        ? `${sub.priceAmount.toLocaleString('fr-FR')} FCFA`
                        : 'À confirmer'}
                    </div>
                    {sub.contactWhatsapp && (
                      <div className="text-slate-500">WhatsApp : {sub.contactWhatsapp}</div>
                    )}
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold ${
                      sub.status === 'published'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {sub.status === 'published' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Validé &amp; publié</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>En attente</span>
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
