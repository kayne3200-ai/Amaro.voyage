import React from 'react';

interface ExplorerServiceCardSkeletonGridProps {
  count?: number;
}

export function ExplorerServiceCardSkeletonGrid({
  count = 6,
}: ExplorerServiceCardSkeletonGridProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Chargement des prestations du catalogue"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
    >
      <span className="sr-only">
        Récupération des hébergements, visites, transports et prestations…
      </span>
      {Array.from({ length: count }).map((_, index) => (
        <article
          key={`explorer-card-skeleton-${index}`}
          aria-hidden="true"
          className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between"
        >
          <div>
            <div className="h-44 bg-slate-200 dark:bg-slate-800 relative overflow-hidden animate-pulse">
              <div className="absolute top-3 left-3 h-5 w-32 rounded-md bg-slate-300/80 dark:bg-slate-700/80" />
              <div className="absolute bottom-3 right-3 h-9 w-24 rounded-lg bg-slate-300/90 dark:bg-slate-700/90" />
            </div>

            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-4 w-24 rounded bg-slate-100 dark:bg-slate-800/80 animate-pulse" />
              </div>

              <div className="space-y-1.5 pt-0.5">
                <div className="h-5 w-11/12 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              </div>

              <div className="h-3.5 w-4/5 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />

              <div className="space-y-1.5 pt-1">
                <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
                <div className="h-3.5 w-11/12 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
                <div className="h-3.5 w-3/4 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
              </div>

              <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
            </div>
          </div>

          <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div className="space-y-1.5">
                <div className="h-5 w-28 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-3 w-36 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
              </div>
              <div className="h-3.5 w-16 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
            </div>

            <div className="h-11 w-full rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
        </article>
      ))}
    </div>
  );
}

export function ExplorerStockSelectorSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Chargement des stocks disponibles"
      className="space-y-1.5"
    >
      <span className="sr-only">Vérification des stocks confirmés…</span>
      <div
        aria-hidden="true"
        className="h-3.5 w-52 rounded bg-slate-200 dark:bg-slate-800 animate-pulse"
      />
      <div
        aria-hidden="true"
        className="h-11 w-full rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 animate-pulse"
      />
    </div>
  );
}

export function ExplorerPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Chargement de l’espace d’exploration"
      className="pb-24 md:pb-12"
    >
      <span className="sr-only">Chargement de l’espace et du catalogue…</span>

      {/* Top Currency / Locale Strip Skeleton */}
      <div className="bg-slate-900 border-b border-slate-800 px-4 md:px-8 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="h-4 w-72 max-w-full rounded bg-slate-800 animate-pulse" />
          <div className="flex items-center gap-2">
            <div className="h-10 w-24 rounded-md bg-slate-800 animate-pulse" />
            <div className="h-10 w-44 rounded-md bg-slate-800 animate-pulse" />
          </div>
        </div>
      </div>

      {/* Sub-Space Tabs Skeleton */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 md:px-8 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-hidden">
          {[148, 136, 132, 112, 108, 168].map((w, idx) => (
            <div
              key={`tab-skel-${idx}`}
              style={{ width: `${w}px` }}
              className="h-11 shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse"
            />
          ))}
        </div>
      </div>

      {/* Hero Split Skeleton */}
      <section className="bg-[#0B192C] border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-4">
            <div className="h-4 w-64 max-w-full rounded bg-slate-800 animate-pulse" />
            <div className="space-y-2">
              <div className="h-9 w-11/12 rounded bg-slate-800 animate-pulse" />
              <div className="h-9 w-3/4 rounded bg-slate-800 animate-pulse" />
            </div>
            <div className="space-y-2 pt-1">
              <div className="h-4 w-full rounded bg-slate-800/80 animate-pulse" />
              <div className="h-4 w-5/6 rounded bg-slate-800/80 animate-pulse" />
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <div className="h-11 w-48 rounded-xl bg-slate-800 animate-pulse" />
              <div className="h-11 w-44 rounded-xl bg-slate-800/80 animate-pulse" />
            </div>
          </div>
          <div className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 min-h-[240px] animate-pulse" />
        </div>
      </section>

      {/* City Chips + Filter Bar + Card Grid Skeleton */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-5">
        <div className="space-y-2">
          <div className="h-3.5 w-52 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-7 w-80 max-w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>

        <div className="flex items-center gap-2 overflow-hidden">
          {[132, 92, 118, 96, 108, 88].map((w, idx) => (
            <div
              key={`city-skel-${idx}`}
              style={{ width: `${w}px` }}
              className="h-11 shrink-0 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse"
            />
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={`filter-skel-${idx}`}
              className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse"
            />
          ))}
        </div>

        <div className="h-4 w-48 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />

        <ExplorerServiceCardSkeletonGrid count={6} />
      </section>
    </div>
  );
}
