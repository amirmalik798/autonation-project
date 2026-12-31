import "./async-states.css";

type PageSkeletonProps = {
  title?: string;
  description?: string;
  variant?: "dashboard" | "records" | "detail" | "public";
};

/** Route fallback used while App Router segments and server data are loading. */
export function PageSkeleton({
  title = "Loading workspace",
  description = "Preparing the latest information…",
  variant = "dashboard",
}: PageSkeletonProps) {
  return (
    <main className={"page-skeleton page-skeleton-" + variant} aria-busy="true" aria-live="polite">
      <div className="page-skeleton-inner">
        <div className="page-skeleton-heading">
          <span className="skeleton-line skeleton-kicker" />
          <span className="skeleton-line skeleton-title" />
          <p>{description}</p>
        </div>
        {variant !== "detail" && (
          <div className="page-skeleton-stats">
            {Array.from({ length: variant === "public" ? 2 : 4 }, (_, index) => (
              <span className="skeleton-block" key={index} />
            ))}
          </div>
        )}
        <div className="page-skeleton-content">
          {Array.from({ length: variant === "public" ? 6 : 5 }, (_, index) => (
            <div className="skeleton-record" key={index}>
              <span className="skeleton-block skeleton-avatar" />
              <span className="skeleton-record-lines">
                <i className="skeleton-line" />
                <i className="skeleton-line" />
                <i className="skeleton-line short" />
              </span>
              <span className="skeleton-block skeleton-side" />
            </div>
          ))}
        </div>
        <span className="page-skeleton-caption"><span className="skeleton-pulse-dot" />{title}</span>
      </div>
    </main>
  );
}