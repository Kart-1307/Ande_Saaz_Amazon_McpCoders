export function RecipeCardSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-[26px] border border-clay bg-[#FFFDF8] p-5 shadow-warm"
        >
          <div className="h-32 w-full animate-pulse rounded-2xl bg-parchment-deep" />
          <div className="mt-4 flex items-center justify-between">
            <div className="h-5 w-24 animate-pulse rounded-full bg-parchment-deep" />
            <div className="h-5 w-14 animate-pulse rounded-full bg-parchment-deep" />
          </div>
          <div className="mt-4 h-7 w-3/4 animate-pulse rounded-lg bg-parchment-deep" />
          <div className="mt-2 h-4 w-1/2 animate-pulse rounded-lg bg-parchment-deep" />
          <div className="mt-5 h-10 w-full animate-pulse rounded-xl bg-parchment" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-[1240px] space-y-8 px-5 py-10 lg:px-8">
      <div className="h-44 w-full animate-pulse rounded-[30px] bg-parchment-deep" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 animate-pulse rounded-3xl border border-clay bg-[#FFFDF8]"
          />
        ))}
      </div>
      <RecipeCardSkeletonGrid count={3} />
    </div>
  );
}
