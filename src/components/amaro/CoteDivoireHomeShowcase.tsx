import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Flag,
  Globe2,
  Heart,
  MapPin,
  MessageCircle,
  Pause,
  Play,
  Send,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  CatalogueItem,
  CommunityCommentDoc,
  CommunityPostDoc,
  CulturalStoryDoc,
  LocaleCode,
  ServiceCategory,
  TravelerReviewDoc,
} from '../../types/amaro';
import { COTE_DIVOIRE_COUNTRY_DEF } from '../../data/coteDivoireCountryDef';
import { COTE_DIVOIRE_PUBLIC_DIRECTORY } from '../../data/coteDivoireRegistry';
import {
  CI_CITY_EDITORIAL_MEDIA,
  CI_CULTURE_CAROUSEL_CHAPTERS,
  CI_HERO_CAROUSEL_SLIDES,
} from '../../data/coteDivoireEditorialMedia';
import { DiscoveriesFeedSection } from './DiscoveriesFeedSection';
import { DestinationMapExplorer } from './DestinationMapExplorer';
import { loadFavoriteIds, subscribeFavorites } from '../../lib/favoritesVault';

interface CoteDivoireHomeShowcaseProps {
  locale: LocaleCode;
  isSignedIn: boolean;
  isAdmin: boolean;
  currentUserId?: string;
  catalogue?: CatalogueItem[];
  approvedReviews: TravelerReviewDoc[];
  approvedStories: CulturalStoryDoc[];
  communityPosts: CommunityPostDoc[];
  likedPostIds: Record<string, boolean>;
  commentsByPostId: Record<string, CommunityCommentDoc[]>;
  onStartStay: () => void;
  onOpenCatalogue: () => void;
  onOpenCityCatalogue?: (cityId?: string, category?: ServiceCategory) => void;
  onOpenWaitlist: () => void;
  onRequireSignIn: () => void;
  onCreatePost: (payload: {
    cityId: string;
    siteOrPlace: string;
    title: string;
    content: string;
    photoDataUrl: string;
  }) => Promise<boolean>;
  onToggleLike: (postId: string, currentlyLiked: boolean) => Promise<void>;
  onLoadComments: (postId: string) => void;
  onAddComment: (postId: string, text: string) => Promise<boolean>;
  onReportPost?: (postId: string, reason: string) => Promise<boolean>;
  onDeletePost: (postId: string) => Promise<void>;
  onOpenServiceFromDiscovery?: (
    serviceId: string,
    cityId: string,
    category: ServiceCategory
  ) => void;
  onNotify?: (msg: string) => void;
}

type DestinationRegionFilter = 'all' | 'littoral' | 'centre_ouest' | 'nord';

async function compressImageForPost(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire cette image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format d’image non pris en charge.'));
      img.onload = () => {
        const maxWidth = 880;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Traitement image indisponible sur ce navigateur.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let quality = 0.75;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 260_000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 275_000) {
          reject(
            new Error(
              'Cette photo reste trop volumineuse après compression. Choisissez une image plus légère.'
            )
          );
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function CoteDivoireHomeShowcase({
  locale,
  isSignedIn,
  isAdmin,
  currentUserId,
  catalogue,
  approvedReviews,
  approvedStories,
  communityPosts,
  likedPostIds,
  commentsByPostId,
  onStartStay,
  onOpenCatalogue,
  onOpenCityCatalogue,
  onOpenWaitlist,
  onRequireSignIn,
  onCreatePost,
  onToggleLike,
  onLoadComments,
  onAddComment,
  onReportPost,
  onDeletePost,
  onOpenServiceFromDiscovery,
  onNotify,
}: CoteDivoireHomeShowcaseProps) {
  const ciCountry = COTE_DIVOIRE_COUNTRY_DEF;
  const isFr = locale !== 'en';
  const effectiveCatalogue = useMemo(
    () =>
      (catalogue && catalogue.length > 0 ? catalogue : COTE_DIVOIRE_PUBLIC_DIRECTORY).filter(
        (item) => item.status === 'published' && item.dataOrigin !== 'demo_test'
      ),
    [catalogue]
  );

  const cityCountsByCityId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of effectiveCatalogue) {
      if ((item.countryCode || 'CI') !== 'CI') continue;
      counts[item.cityId] = (counts[item.cityId] || 0) + 1;
    }
    return counts;
  }, [effectiveCatalogue]);

  // Hero carousel state (auto-rotates gently, pauses on hover or manual pause)
  const [heroSlideIdx, setHeroSlideIdx] = useState<number>(0);
  const [heroAutoPlay, setHeroAutoPlay] = useState<boolean>(true);
  const [heroPausedByHover, setHeroPausedByHover] = useState<boolean>(false);

  // Destination display mode & horizontal carousel state
  const [destinationView, setDestinationView] = useState<'map' | 'carousel'>('map');
  const [regionFilter, setRegionFilter] = useState<DestinationRegionFilter>('all');
  const destinationTrackRef = useRef<HTMLDivElement | null>(null);
  const [favoriteCount, setFavoriteCount] = useState<number>(() =>
    loadFavoriteIds(currentUserId).length
  );

  useEffect(() => {
    setFavoriteCount(loadFavoriteIds(currentUserId).length);
    return subscribeFavorites(currentUserId, (ids) => setFavoriteCount(ids.length));
  }, [currentUserId]);

  // Culture & Gastronomy visual carousel state
  const [cultureIdx, setCultureIdx] = useState<number>(0);

  // Resilient image error tracker
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});

  // Post composer state
  const [composerOpen, setComposerOpen] = useState<boolean>(false);
  const [postCityId, setPostCityId] = useState<string>('abidjan');
  const [postSiteOrPlace, setPostSiteOrPlace] = useState<string>('');
  const [postTitle, setPostTitle] = useState<string>('');
  const [postContent, setPostContent] = useState<string>('');
  const [postPhotoDataUrl, setPostPhotoDataUrl] = useState<string>('');
  const [photoError, setPhotoError] = useState<string>('');
  const [submittingPost, setSubmittingPost] = useState<boolean>(false);

  // Per-post comment drawers & drafts
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [submittingCommentPostId, setSubmittingCommentPostId] = useState<string | null>(null);
  const [likingPostId, setLikingPostId] = useState<string | null>(null);
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReasonDraft, setReportReasonDraft] = useState<string>('');
  const [submittingReport, setSubmittingReport] = useState<boolean>(false);

  useEffect(() => {
    if (!heroAutoPlay || heroPausedByHover) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % CI_HERO_CAROUSEL_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroAutoPlay, heroPausedByHover]);

  const activeHeroSlide =
    CI_HERO_CAROUSEL_SLIDES[heroSlideIdx] || CI_HERO_CAROUSEL_SLIDES[0];

  const activeCultureChapter =
    CI_CULTURE_CAROUSEL_CHAPTERS[cultureIdx] || CI_CULTURE_CAROUSEL_CHAPTERS[0];

  const openCityOrCategory = (cityId?: string, category?: ServiceCategory) => {
    if (onOpenCityCatalogue) {
      onOpenCityCatalogue(cityId, category);
      return;
    }
    onOpenCatalogue();
  };

  const scrollDestinations = (direction: -1 | 1) => {
    const track = destinationTrackRef.current;
    if (!track) return;
    const step = Math.max(280, Math.round(track.clientWidth * 0.72));
    track.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const filteredCities = useMemo(() => {
    return ciCountry.cities.filter((city) => {
      if (regionFilter === 'all') return true;
      const meta = CI_CITY_EDITORIAL_MEDIA[city.id];
      return meta?.group === regionFilter;
    });
  }, [ciCountry.cities, regionFilter]);

  const cityNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of ciCountry.cities) {
      map[c.id] = c.name;
    }
    return map;
  }, [ciCountry]);

  const visibleApprovedReviews = useMemo(
    () =>
      approvedReviews
        .filter((r) => r.moderationStatus === 'approved')
        .slice(0, 6),
    [approvedReviews]
  );

  const visibleApprovedStories = useMemo(
    () =>
      approvedStories
        .filter((s) => s.moderationStatus === 'approved' && s.countryCode === 'CI')
        .slice(0, 4),
    [approvedStories]
  );

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageForPost(file);
      setPostPhotoDataUrl(compressed);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Erreur lors du chargement de la photo.'
      );
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setSubmittingPost(true);
    try {
      const ok = await onCreatePost({
        cityId: postCityId,
        siteOrPlace: postSiteOrPlace.trim(),
        title: postTitle.trim(),
        content: postContent.trim(),
        photoDataUrl: postPhotoDataUrl,
      });
      if (ok) {
        setPostSiteOrPlace('');
        setPostTitle('');
        setPostContent('');
        setPostPhotoDataUrl('');
        setPhotoError('');
        setComposerOpen(false);
      }
    } finally {
      setSubmittingPost(false);
    }
  };

  const toggleComments = (postId: string) => {
    setExpandedComments((prev) => {
      const next = !prev[postId];
      if (next) {
        onLoadComments(postId);
      }
      return { ...prev, [postId]: next };
    });
  };

  return (
    <div className="pb-24 bg-[#FAF7F2] dark:bg-[#050D17] text-slate-900 dark:text-slate-100">
      {/* =================================================================
          1. HERO CINÉMATIQUE — CARROUSEL CÔTE D'IVOIRE VIVANTE
         ================================================================= */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#061523] via-[#0B253A] to-[#0A342E] text-white border-b border-teal-900/50">
        {/* Atmospheric golden & lagoon light blooms */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 w-[560px] h-[560px] rounded-full bg-amber-500/14 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-0 w-[460px] h-[460px] rounded-full bg-teal-400/14 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/3 w-[340px] h-[340px] rounded-full bg-orange-500/10 blur-3xl"
        />

        <div className="relative max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Narrative Column */}
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <div className="amaro-fade-up flex flex-wrap items-center gap-2 text-xs font-semibold text-teal-300">
              <Globe2 className="w-4 h-4 shrink-0 text-amber-300" />
              <span className="tracking-wide">AMARO.VOYAGE</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-amber-200/95">République de Côte d’Ivoire (« Akwaba »)</span>
            </div>

            <h1
              className="amaro-stagger-1 font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.08] text-white"
              style={{ textWrap: 'balance' }}
            >
              {isFr
                ? 'Découvrez la Côte d’Ivoire et organisez votre séjour étape par étape.'
                : 'Explore Ivory Coast and plan your stay step by step.'}
            </h1>

            <p className="amaro-stagger-2 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-xl">
              {isFr
                ? 'De la lagune Ébrié à Abidjan aux plages dorées de Grand-Bassam et d’Assinie, des cascades de Man aux palais de Yamoussoukro et aux arts sénoufo de Korhogo : préparez gratuitement votre arrivée, vos visites, vos déplacements et votre départ.'
                : 'From Abidjan’s Ébrié Lagoon to Grand-Bassam and Assinie beaches, Man waterfalls, Yamoussoukro, and Korhogo traditions: prepare your arrival, visits, transport, and departure for free.'}
            </p>

            <div className="amaro-stagger-3 pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartStay}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-sm sm:text-base font-bold shadow-lg shadow-amber-500/20 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95"
              >
                <span>{isFr ? 'Commencer mon séjour' : 'Start my trip'}</span>
                <ArrowRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={onOpenCatalogue}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-teal-300/30 hover:border-amber-300/60 text-sm font-semibold transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95"
              >
                <Compass className="w-4 h-4 text-amber-300" />
                <span>{isFr ? 'Voir tout le catalogue' : 'Browse full catalog'}</span>
              </button>
            </div>

            <div className="amaro-stagger-4 pt-1 flex flex-wrap items-center gap-3 text-xs text-slate-300 tabular-nums">
              <span className="text-teal-200 font-medium">10 pôles régionaux</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>{effectiveCatalogue.length} adresses recensées</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Guide &amp; urgences gratuits</span>
              {favoriteCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <button
                    type="button"
                    onClick={onOpenCatalogue}
                    className="inline-flex items-center gap-1 text-rose-200 hover:text-white transition-colors tabular-nums"
                  >
                    <Heart className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
                    <span>
                      {favoriteCount} {isFr ? 'favori' : 'favorite'}
                      {favoriteCount > 1 ? 's' : ''}
                    </span>
                  </button>
                </>
              )}
              <span aria-hidden="true" className="text-slate-500">·</span>
              <button
                type="button"
                onClick={onOpenWaitlist}
                className="text-amber-300 hover:text-amber-200 underline underline-offset-4 transition-colors"
              >
                {isFr
                  ? 'Autres pays : bientôt (être prévenu)'
                  : 'Other countries: notify me'}
              </button>
            </div>
          </div>

          {/* Right Interactive Hero Carousel */}
          <div
            className="amaro-stagger-2 lg:col-span-6 flex flex-col justify-between rounded-2xl overflow-hidden border border-teal-400/20 bg-slate-900/90 shadow-2xl"
            onMouseEnter={() => setHeroPausedByHover(true)}
            onMouseLeave={() => setHeroPausedByHover(false)}
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
              {CI_HERO_CAROUSEL_SLIDES.map((slide, idx) => {
                const isActive = idx === heroSlideIdx;
                const imgFailed = Boolean(failedSrcs[slide.src]);
                return (
                  <div
                    key={slide.id}
                    aria-hidden={!isActive}
                    className={`absolute inset-0 transition-opacity duration-500 ease-out ${
                      isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                    }`}
                  >
                    {!imgFailed ? (
                      <img
                        src={slide.src}
                        alt={slide.alt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedSrcs((prev) => ({ ...prev, [slide.src]: true }))
                        }
                        className={`w-full h-full object-cover transition-transform duration-700 ease-out ${
                          isActive ? 'scale-100' : 'scale-105'
                        }`}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#0B2235] via-[#0F3D36] to-[#262015] flex flex-col items-center justify-center p-6 text-center">
                        <Compass className="w-8 h-8 text-amber-300 mb-2" />
                        <p className="font-display text-lg font-bold text-white">
                          {slide.title}
                        </p>
                      </div>
                    )}
                    {/* Measured contrast scrim */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10" />
                  </div>
                );
              })}

              {/* Top Controls Bar over Carousel */}
              <div className="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-white/90 bg-black/45 backdrop-blur-xs px-2.5 py-1 rounded-lg">
                  {activeHeroSlide.regionLabel}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHeroAutoPlay((v) => !v)}
                    aria-label={heroAutoPlay ? 'Mettre le carrousel en pause' : 'Lire le carrousel'}
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg bg-black/50 hover:bg-black/75 text-white border border-white/15 transition-colors"
                  >
                    {heroAutoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHeroSlideIdx(
                        (prev) =>
                          (prev - 1 + CI_HERO_CAROUSEL_SLIDES.length) %
                          CI_HERO_CAROUSEL_SLIDES.length
                      )
                    }
                    aria-label="Image précédente"
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg bg-black/50 hover:bg-black/75 text-white border border-white/15 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHeroSlideIdx((prev) => (prev + 1) % CI_HERO_CAROUSEL_SLIDES.length)
                    }
                    aria-label="Image suivante"
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg bg-black/50 hover:bg-black/75 text-white border border-white/15 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Bottom Caption & Direct Destination Jump */}
              <div className="absolute bottom-0 inset-x-0 z-20 p-4 sm:p-5 flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1 max-w-md">
                  <p className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                    {activeHeroSlide.title}
                  </p>
                  <p className="text-xs text-slate-200 leading-snug">
                    {activeHeroSlide.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    openCityOrCategory(activeHeroSlide.cityId, activeHeroSlide.category)
                  }
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Découvrir</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Interactive Slide Selector Bar */}
            <div className="px-3 py-2.5 bg-[#071522] border-t border-white/10 flex items-center justify-between gap-2 overflow-x-auto">
              <div className="flex items-center gap-1.5">
                {CI_HERO_CAROUSEL_SLIDES.map((slide, idx) => {
                  const selected = idx === heroSlideIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setHeroSlideIdx(idx)}
                      aria-label={`Afficher ${slide.title}`}
                      className={`min-h-[36px] px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-teal-600 text-white font-semibold'
                          : 'text-slate-300 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span className="font-mono tabular-nums mr-1.5 text-[11px] opacity-80">
                        0{idx + 1}
                      </span>
                      <span>{slide.title.split(',')[0].split('&')[0].trim()}</span>
                    </button>
                  );
                })}
              </div>
              <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
                0{heroSlideIdx + 1} / 0{CI_HERO_CAROUSEL_SLIDES.length}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          1A. PROMESSE ÉDITORIALE EN 3 TEMPS (Lisible, colorée, sans jargon)
         ================================================================= */}
      <section className="bg-white dark:bg-[#071826] border-b border-stone-200/80 dark:border-teal-950/60">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              step: '01',
              accentBar: 'from-amber-400 to-orange-500',
              stepText: 'text-amber-600 dark:text-amber-400',
              titleFr: 'Explorez librement la Côte d’Ivoire',
              titleEn: 'Explore Ivory Coast freely',
              bodyFr:
                'Parcourez les adresses recensées, les fiches culturelles et la carte des 10 escales sans inscription obligatoire.',
              bodyEn:
                'Browse verified venues, cultural sheets, and our 10-city map before creating an account.',
            },
            {
              step: '02',
              accentBar: 'from-teal-500 to-emerald-500',
              stepText: 'text-teal-700 dark:text-teal-400',
              titleFr: 'Composez un séjour cohérent',
              titleEn: 'Build a seamless itinerary',
              bodyFr:
                '1 hébergement, 1 transport pour tout le séjour et des activités alignées sur vos horaires d’arrivée et vos trajets.',
              bodyEn:
                'One stay, one full-trip transport, and activities aligned with your flight times and daily distances.',
            },
            {
              step: '03',
              accentBar: 'from-orange-500 to-rose-500',
              stepText: 'text-orange-600 dark:text-orange-400',
              titleFr: 'Suivez dossier, Pass QR & agenda',
              titleEn: 'Track dossier, QR Pass & calendar',
              bodyFr:
                'Échangez avec votre conseiller AMARO, exportez votre planning dans votre calendrier (.ics) et présentez votre Pass QR.',
              bodyEn:
                'Chat with your AMARO advisor, export your itinerary to your phone calendar (.ics), and show your QR Pass.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="relative overflow-hidden rounded-2xl p-5 bg-[#FAF7F2] dark:bg-slate-900/70 border border-stone-200/80 dark:border-slate-800 amaro-card-lift flex items-start gap-3.5"
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r ${item.accentBar}`}
              />
              <span className={`font-mono text-base font-bold tabular-nums pt-0.5 shrink-0 ${item.stepText}`}>
                {item.step}
              </span>
              <div className="space-y-1">
                <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {isFr ? item.titleFr : item.titleEn}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {isFr ? item.bodyFr : item.bodyEn}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* =================================================================
          1B. FIL PUBLIC OFFICIEL « DÉCOUVERTES » (CÔTE D'IVOIRE)
         ================================================================= */}
      <DiscoveriesFeedSection
        locale={locale}
        isSignedIn={isSignedIn}
        isAdmin={isAdmin}
        currentUserId={currentUserId}
        onRequireSignIn={onRequireSignIn}
        onOpenService={(serviceId, cityId, category) => {
          if (onOpenServiceFromDiscovery) {
            onOpenServiceFromDiscovery(serviceId, cityId, category);
          } else {
            openCityOrCategory(cityId, category);
          }
        }}
        onNotify={onNotify}
      />

      {/* =================================================================
          2. CARTE INTERACTIVE & ESCALES DE CÔTE D'IVOIRE (10 PÔLES)
         ================================================================= */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-12 md:py-16 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-semibold text-emerald-800 dark:text-teal-400">
              Escales &amp; Territoires · {ciCountry.cities.length} pôles de Côte d’Ivoire
            </p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Une mosaïque entre lagunes atlantiques, forêts sacrées et montagnes
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-1 bg-stone-200/80 dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setDestinationView('map')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  destinationView === 'map'
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {isFr ? 'Carte interactive' : 'Interactive map'}
              </button>
              <button
                type="button"
                onClick={() => setDestinationView('carousel')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  destinationView === 'carousel'
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {isFr ? 'Fiches des villes' : 'City cards'}
              </button>
            </div>
            {destinationView === 'carousel' && (
              <>
                <button
                  type="button"
                  onClick={() => scrollDestinations(-1)}
                  aria-label="Destinations précédentes"
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollDestinations(1)}
                  aria-label="Destinations suivantes"
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onOpenCatalogue}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Tout explorer</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {destinationView === 'map' ? (
          <DestinationMapExplorer
            locale={locale}
            catalogue={effectiveCatalogue}
            onSelectCity={(cityId, cat) => openCityOrCategory(cityId, cat)}
            onStartStayInCity={() => onStartStay()}
          />
        ) : (
          <>
            {/* Functional Region Filter Segmented Control */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-stone-200/75 dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl w-fit max-w-full overflow-x-auto">
              {(
                [
                  { id: 'all', label: 'Toutes les régions (10)' },
                  { id: 'littoral', label: 'Lagunes & Littoral' },
                  { id: 'centre_ouest', label: 'Centre & 18 Montagnes' },
                  { id: 'nord', label: 'Grand Nord & Savanes' },
                ] as const
              ).map((tab) => {
                const active = regionFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setRegionFilter(tab.id);
                      if (destinationTrackRef.current) {
                        destinationTrackRef.current.scrollTo({ left: 0, behavior: 'smooth' });
                      }
                    }}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Horizontal Snap Carousel Track */}
            <div
              ref={destinationTrackRef}
              className="flex gap-5 overflow-x-auto snap-x snap-mandatory pb-3 scroll-smooth amaro-fade-up"
            >
              {filteredCities.map((city) => {
                const media = CI_CITY_EDITORIAL_MEDIA[city.id];
                const src = media?.src || '';
                const hasFailed = !src || Boolean(failedSrcs[src]);
                const cityCount = cityCountsByCityId[city.id] || 0;

                return (
                  <article
                    key={city.id}
                    className="snap-start shrink-0 w-[85%] sm:w-[46%] lg:w-[31.5%] bg-white dark:bg-slate-900 border border-stone-200/90 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between amaro-card-lift"
                  >
                    <div>
                      <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden group">
                        {!hasFailed ? (
                          <img
                            src={src}
                            alt={media?.alt || city.name}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            onError={() =>
                              setFailedSrcs((prev) => ({ ...prev, [src]: true }))
                            }
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#0B2235] to-[#0F3D36] flex items-center justify-center p-4 text-center">
                            <span className="font-display text-lg font-bold text-amber-300">
                              {city.name}
                            </span>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                        <div className="absolute bottom-3 inset-x-4 text-white space-y-0.5">
                          <p className="text-xs font-medium text-amber-300 tabular-nums">
                            {city.region}
                            {cityCount > 0 ? ` · ${cityCount} fiches` : ''}
                          </p>
                          <h3 className="font-display text-lg font-bold leading-snug">
                            {city.name}
                          </h3>
                        </div>
                      </div>

                      <div className="p-5 space-y-2">
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {isFr ? city.summaryFr : city.summaryEn || city.summaryFr}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-2">
                      <button
                        type="button"
                        onClick={() => openCityOrCategory(city.id)}
                        className="w-full min-h-[44px] inline-flex items-center justify-between px-4 py-2 rounded-xl text-xs font-bold transition-all duration-150 bg-stone-100 hover:bg-gradient-to-r hover:from-amber-400 hover:to-orange-400 dark:bg-slate-800 dark:hover:bg-gradient-to-r dark:hover:from-amber-400 dark:hover:to-orange-400 text-slate-900 dark:text-slate-100 hover:text-slate-950 dark:hover:text-slate-950 active:scale-95"
                      >
                        <span>
                          {`Explorer ${city.name.split('(')[0].trim()}`}
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* =================================================================
          3. CARROUSEL CULTURES, TRADITIONS & GASTRONOMIE IVOIRIENNE
         ================================================================= */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#071B2A] via-[#0B2336] to-[#133229] text-white border-y border-teal-900/50 py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 md:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-xs font-semibold text-amber-300">
                Cultures vivantes · Savoir-faire &amp; Table ivoirienne
              </p>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold text-white"
                style={{ textWrap: 'balance' }}
              >
                Traditions, fêtes royales et saveurs du terroir
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setCultureIdx(
                    (prev) =>
                      (prev - 1 + CI_CULTURE_CAROUSEL_CHAPTERS.length) %
                      CI_CULTURE_CAROUSEL_CHAPTERS.length
                  )
                }
                aria-label="Chapitre culturel précédent"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setCultureIdx(
                    (prev) => (prev + 1) % CI_CULTURE_CAROUSEL_CHAPTERS.length
                  )
                }
                aria-label="Chapitre culturel suivant"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Chapter Selector */}
          <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
            {CI_CULTURE_CAROUSEL_CHAPTERS.map((ch, idx) => {
              const active = idx === cultureIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setCultureIdx(idx)}
                  className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'bg-white/5 text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <span className="font-mono tabular-nums mr-1.5 opacity-75">0{idx + 1}.</span>
                  <span>{ch.kicker}</span>
                </button>
              );
            })}
          </div>

          {/* Featured Visual + Editorial Pairing */}
          <div
            key={activeCultureChapter.id}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch amaro-fade-up"
          >
            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-teal-400/20 bg-slate-900 aspect-[4/3] lg:aspect-auto lg:min-h-[340px] group">
              {!failedSrcs[activeCultureChapter.src] ? (
                <img
                  src={activeCultureChapter.src}
                  alt={activeCultureChapter.alt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedSrcs((prev) => ({
                      ...prev,
                      [activeCultureChapter.src]: true,
                    }))
                  }
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0F2A3A] to-[#173A32] flex items-center justify-center p-6 text-center">
                  <span className="font-display text-xl font-bold text-amber-300">
                    {activeCultureChapter.title}
                  </span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-xs text-slate-200">
                {activeCultureChapter.alt}
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between space-y-6 py-2">
              <div className="space-y-4">
                <p className="text-xs font-semibold text-teal-300">
                  {activeCultureChapter.kicker}
                </p>
                <h3
                  className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  {activeCultureChapter.title}
                </h3>
                <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed">
                  {activeCultureChapter.summary}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-amber-300 font-medium">
                  {activeCultureChapter.highlights.map((item, idx) => (
                    <React.Fragment key={item}>
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-slate-500">
                          ·
                        </span>
                      )}
                      <span>{item}</span>
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-300">
                  <span>Ensembles culturels : Akan · Gour / Sénoufo · Mandé · Krou</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openCityOrCategory(
                      activeCultureChapter.targetCityId,
                      activeCultureChapter.targetCategory
                    )
                  }
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 active:scale-95"
                >
                  <span>{activeCultureChapter.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          4. INSTITUTIONS, GOUVERNANCE & REPÈRES PRATIQUES
         ================================================================= */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-12 md:py-16 space-y-6">
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs font-semibold text-emerald-800 dark:text-teal-400">
            Repères Nationaux &amp; Vie du Pays
          </p>
          <h2
            className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white"
            style={{ textWrap: 'balance' }}
          >
            Institutions, organisation et informations essentielles
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              kicker: 'Présidence & État',
              title: 'S.E.M. Alassane Ouattara',
              body: 'Président de la République de Côte d’Ivoire · Devise nationale : « Union – Discipline – Travail ».',
              bar: 'from-orange-500 to-amber-500',
              kickerColor: 'text-orange-700 dark:text-orange-400',
            },
            {
              kicker: 'Capitales',
              title: 'Yamoussoukro & Abidjan',
              body: 'Yamoussoukro est la capitale politique et administrative ; Abidjan est la capitale économique et la porte d’entrée aérienne (Aéroport ABJ).',
              bar: 'from-teal-500 to-emerald-500',
              kickerColor: 'text-teal-700 dark:text-teal-400',
            },
            {
              kicker: 'Monnaie & Langues',
              title: 'Franc CFA (XOF) · Français',
              body: 'Parité fixe BCEAO : 1 EUR = 655,957 FCFA. Paiements courants par Wave, Orange Money, MTN MoMo, espèces ou carte bancaire.',
              bar: 'from-amber-400 to-yellow-500',
              kickerColor: 'text-amber-700 dark:text-amber-400',
            },
            {
              kicker: 'Formalités & Santé',
              title: 'Accueil, Visa & Vaccin',
              body: 'Passeport valide 6 mois, e-visa SNEDAI selon nationalité (libre circulation CEDEAO) et certificat de vaccination fièvre jaune exigé à l’arrivée.',
              bar: 'from-sky-500 to-teal-500',
              kickerColor: 'text-sky-700 dark:text-sky-400',
            },
          ].map((card) => (
            <div
              key={card.kicker}
              className="relative overflow-hidden p-5 bg-white dark:bg-slate-900 border border-stone-200/90 dark:border-slate-800 rounded-2xl space-y-1.5 amaro-card-lift"
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r ${card.bar}`}
              />
              <span className={`text-xs font-semibold block ${card.kickerColor}`}>
                {card.kicker}
              </span>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {card.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed tabular-nums">
                {card.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* =================================================================
          5. AVIS & TÉMOIGNAGES SUR LES SITES ET VISITES (Données réelles)
         ================================================================= */}
      <section className="bg-stone-100/80 dark:bg-slate-900/60 border-y border-stone-200 dark:border-slate-800 py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 md:px-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <p className="text-xs font-semibold text-emerald-800 dark:text-teal-400">
                Retours Vérifiés · Sites &amp; Prestations
              </p>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                Avis et témoignages des voyageurs sur les visites
              </h2>
            </div>
            <button
              type="button"
              onClick={onStartStay}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#0B192C] text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Commencer mon séjour</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {visibleApprovedReviews.length === 0 && visibleApprovedStories.length === 0 ? (
            <div className="p-6 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl text-center space-y-2">
              <ShieldCheck className="w-7 h-7 text-teal-700 dark:text-teal-400 mx-auto" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Aucun avis vérifié de fin de séjour publié pour l’instant
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
                AMARO n’affiche que des témoignages authentiques liés à de vrais séjours confirmés. Dès que des voyageurs notent leurs visites, leurs avis vérifiés apparaissent ici automatiquement.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleApprovedReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="p-5 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {rev.serviceTitle}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>{rev.rating}/5</span>
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    « {rev.comment} »
                  </p>
                  {rev.providerReply && (
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">
                        Réponse ({rev.providerReplyAuthorName || 'Prestataire'}) :
                      </strong>{' '}
                      {rev.providerReply}
                    </div>
                  )}
                  <p className="text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span>
                      {rev.authorDisplayName} ·{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        Séjour vérifié
                      </strong>
                    </span>
                    <span className="font-mono tabular-nums">{rev.createdAtIso.slice(0, 10)}</span>
                  </p>
                </article>
              ))}

              {visibleApprovedStories.map((st) => (
                <article
                  key={st.id}
                  className="p-5 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-teal-700 dark:text-teal-400">
                      Récit · {cityNameById[st.cityId] || st.cityId}
                    </span>
                    <span className="text-slate-500">{st.authorName}</span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {st.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {st.story}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* =================================================================
          6. FIL DES VOYAGEURS — PUBLICATIONS, PHOTOS, J'AIME & COMMENTAIRES
         ================================================================= */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-12 md:py-16 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              Communauté &amp; Partages en Côte d’Ivoire
            </p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Publications, photos, J’aime et commentaires
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isSignedIn) {
                onRequireSignIn();
                return;
              }
              setComposerOpen((v) => !v);
            }}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>
              {composerOpen ? 'Fermer le formulaire' : 'Publier une photo ou un témoignage'}
            </span>
          </button>
        </div>

        {composerOpen && (
          <form
            onSubmit={handlePublishPost}
            className="p-5 sm:p-6 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl space-y-4 shadow-sm"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Partager une expérience ou une photo de Côte d’Ivoire
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Ville / Région
                </label>
                <select
                  value={postCityId}
                  onChange={(e) => setPostCityId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-stone-50 dark:bg-slate-950 border border-stone-300 dark:border-slate-700 rounded-xl"
                >
                  {ciCountry.cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Site, plage, musée ou lieu visité (facultatif)
                </label>
                <input
                  type="text"
                  maxLength={135}
                  value={postSiteOrPlace}
                  onChange={(e) => setPostSiteOrPlace(e.target.value)}
                  placeholder="ex. Basilique de Yamoussoukro, Parc du Banco..."
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-stone-50 dark:bg-slate-950 border border-stone-300 dark:border-slate-700 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Titre de votre publication *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={150}
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="ex. Balade inoubliable au Parc National du Banco"
                className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-stone-50 dark:bg-slate-950 border border-stone-300 dark:border-slate-700 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Votre récit ou conseil aux voyageurs *
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={1900}
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="Racontez votre visite, l’accueil sur place, le meilleur moment de la journée..."
                className="w-full px-3 py-2.5 text-xs sm:text-sm bg-stone-50 dark:bg-slate-950 border border-stone-300 dark:border-slate-700 rounded-xl"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Ajouter une photo depuis votre téléphone (facultatif)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 cursor-pointer hover:border-amber-400">
                  <Camera className="w-4 h-4 text-teal-600" />
                  <span>{postPhotoDataUrl ? 'Changer la photo' : 'Choisir une photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="sr-only"
                  />
                </label>
                {postPhotoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPostPhotoDataUrl('')}
                    className="min-h-[44px] px-3 py-2 text-xs font-semibold text-rose-700 hover:underline"
                  >
                    Retirer la photo
                  </button>
                )}
              </div>
              {photoError && (
                <p className="text-xs text-rose-600 font-medium">{photoError}</p>
              )}
              {postPhotoDataUrl && (
                <img
                  src={postPhotoDataUrl}
                  alt="Aperçu de la photo sélectionnée"
                  referrerPolicy="no-referrer"
                  className="w-full max-w-sm rounded-xl border border-stone-200 dark:border-slate-800 object-cover max-h-56"
                />
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submittingPost}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-bold text-white bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 rounded-xl disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{submittingPost ? 'Publication...' : 'Publier sur l’Accueil'}</span>
              </button>
            </div>
          </form>
        )}

        {communityPosts.length === 0 ? (
          <div className="p-8 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl text-center space-y-3">
            <MessageCircle className="w-8 h-8 text-amber-500 mx-auto" />
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Soyez le premier voyageur à publier un souvenir ou une photo
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
              Partagez vos coups de cœur en Côte d’Ivoire : les voyageurs connectés peuvent publier une photo, aimer les publications et échanger en commentaires.
            </p>
            <button
              type="button"
              onClick={() => {
                if (!isSignedIn) {
                  onRequireSignIn();
                  return;
                }
                setComposerOpen(true);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl"
            >
              <Camera className="w-4 h-4" />
              <span>Créer la première publication</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {communityPosts.map((post) => {
              const liked = Boolean(likedPostIds[post.id]);
              const commentsOpen = Boolean(expandedComments[post.id]);
              const postComments = commentsByPostId[post.id] || [];
              const canDelete = Boolean(
                isAdmin || (currentUserId && post.authorId === currentUserId)
              );

              return (
                <article
                  key={post.id}
                  className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col"
                >
                  {post.photoDataUrl && (
                    <img
                      src={post.photoDataUrl}
                      alt={post.title}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-[16/10] object-cover border-b border-stone-100 dark:border-slate-800"
                    />
                  )}

                  <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2 text-xs text-slate-500">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-slate-900 dark:text-white">
                            {post.authorName}
                          </strong>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-semibold">
                            <MapPin className="w-3 h-3" />
                            <span>
                              {cityNameById[post.cityId] || post.cityId}
                              {post.siteOrPlace ? ` — ${post.siteOrPlace}` : ''}
                            </span>
                          </span>
                        </div>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void onDeletePost(post.id)}
                            aria-label="Supprimer cette publication"
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {post.title}
                      </h3>

                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {post.content}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-stone-100 dark:border-slate-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={likingPostId === post.id}
                            onClick={async () => {
                              if (!isSignedIn) {
                                onRequireSignIn();
                                return;
                              }
                              setLikingPostId(post.id);
                              try {
                                await onToggleLike(post.id, liked);
                              } finally {
                                setLikingPostId(null);
                              }
                            }}
                            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                              liked
                                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                                : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-rose-300'
                            }`}
                          >
                            <Heart
                              className={`w-4 h-4 ${liked ? 'fill-current' : ''}`}
                            />
                            <span className="tabular-nums">J’aime ({post.likesCount})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleComments(post.id)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 transition-colors"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span className="tabular-nums">Commentaires ({post.commentsCount})</span>
                            {commentsOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {onReportPost && !canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!isSignedIn) {
                                  onRequireSignIn();
                                  return;
                                }
                                setReportingPostId((prev) =>
                                  prev === post.id ? null : post.id
                                );
                                setReportReasonDraft('');
                              }}
                              aria-label="Signaler cette publication"
                              title="Signaler un contenu inapproprié"
                              className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-slate-500 hover:text-amber-700 dark:hover:text-amber-300 border border-transparent hover:border-amber-200 dark:hover:border-amber-800 transition-colors"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              <span>Signaler</span>
                            </button>
                          )}
                        </div>

                        <span className="font-mono tabular-nums text-xs text-slate-400">
                          {post.createdAtIso.slice(0, 10)}
                        </span>
                      </div>

                      {onReportPost && reportingPostId === post.id && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (submittingReport) return;
                            setSubmittingReport(true);
                            try {
                              const ok = await onReportPost(post.id, reportReasonDraft);
                              if (ok) {
                                setReportingPostId(null);
                                setReportReasonDraft('');
                              }
                            } finally {
                              setSubmittingReport(false);
                            }
                          }}
                          className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2"
                        >
                          <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                            Signaler cette publication à la modération AMARO
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              required
                              minLength={3}
                              maxLength={400}
                              value={reportReasonDraft}
                              onChange={(e) => setReportReasonDraft(e.target.value)}
                              placeholder="Motif (contenu hors sujet, publicité, information inexacte...)"
                              className="flex-1 min-w-[200px] min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs"
                            />
                            <button
                              type="submit"
                              disabled={submittingReport}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              {submittingReport ? 'Envoi...' : 'Envoyer'}
                            </button>
                          </div>
                        </form>
                      )}

                      {commentsOpen && (
                        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 space-y-3">
                          {postComments.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              Aucun commentaire pour le moment.
                            </p>
                          ) : (
                            <div className="space-y-2 max-h-56 overflow-y-auto">
                              {postComments.map((c) => (
                                <div
                                  key={c.id}
                                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 text-xs space-y-0.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <strong className="text-slate-900 dark:text-white">
                                      {c.authorName}
                                    </strong>
                                    <span className="font-mono tabular-nums text-slate-400">
                                      {c.createdAtIso.slice(0, 10)}
                                    </span>
                                  </div>
                                  <p className="text-slate-700 dark:text-slate-300">
                                    {c.text}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}

                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (!isSignedIn) {
                                onRequireSignIn();
                                return;
                              }
                              const text = (commentDrafts[post.id] || '').trim();
                              if (!text) return;
                              setSubmittingCommentPostId(post.id);
                              try {
                                const ok = await onAddComment(post.id, text);
                                if (ok) {
                                  setCommentDrafts((prev) => ({
                                    ...prev,
                                    [post.id]: '',
                                  }));
                                }
                              } finally {
                                setSubmittingCommentPostId(null);
                              }
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="text"
                              maxLength={780}
                              value={commentDrafts[post.id] || ''}
                              onChange={(e) =>
                                setCommentDrafts((prev) => ({
                                  ...prev,
                                  [post.id]: e.target.value,
                                }))
                              }
                              placeholder={
                                isSignedIn
                                  ? 'Écrire un commentaire...'
                                  : 'Connectez-vous pour commenter...'
                              }
                              className="flex-1 min-h-[44px] px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 rounded-xl"
                            />
                            <button
                              type="submit"
                              disabled={submittingCommentPostId === post.id}
                              className="min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl whitespace-nowrap shrink-0"
                            >
                              {submittingCommentPostId === post.id ? '...' : 'Envoyer'}
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
