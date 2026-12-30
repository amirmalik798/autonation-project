"use client";

import "./record-pagination.css";

type PaginationItem = number | "ellipsis-left" | "ellipsis-right";

type RecordPaginationProps = {
  currentPage: number;
  totalPages: number;
  totalRecords: number;
  pageSize?: number;
  itemLabel?: string;
  isLoading?: boolean;
  ariaLabel?: string;
  onPageChange: (page: number) => void;
};

function visiblePages(currentPage: number, totalPages: number): PaginationItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (currentPage <= 4) return [1, 2, 3, 4, 5, "ellipsis-right", totalPages];
  if (currentPage >= totalPages - 3) {
    return [1, "ellipsis-left", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, "ellipsis-left", currentPage - 1, currentPage, currentPage + 1, "ellipsis-right", totalPages];
}

export function RecordPagination({
  currentPage,
  totalPages,
  totalRecords,
  pageSize = 25,
  itemLabel = "records",
  isLoading = false,
  ariaLabel = "Records pagination",
  onPageChange,
}: RecordPaginationProps) {
  const pageCount = Math.max(1, totalPages);
  const page = Math.min(Math.max(1, currentPage), pageCount);
  const firstRecord = totalRecords === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastRecord = Math.min(totalRecords, page * pageSize);
  const pages = visiblePages(page, pageCount);
  const noun = totalRecords === 1
    ? itemLabel === "enquiries" ? "enquiry" : itemLabel.replace(/s$/, "")
    : itemLabel;

  return (
    <nav className="app-pagination" aria-label={ariaLabel}>
      <p className="app-pagination-summary" aria-live="polite">
        Showing <strong>{firstRecord.toLocaleString("en-RW")}–{lastRecord.toLocaleString("en-RW")}</strong> of{" "}
        <strong>{totalRecords.toLocaleString("en-RW")}</strong> {noun}
      </p>
      <div className="app-pagination-controls">
        <button className="app-pagination-edge" type="button" aria-label="First page" title="First page" onClick={() => onPageChange(1)} disabled={page <= 1 || isLoading}>«</button>
        <button type="button" aria-label="Previous page" title="Previous page" onClick={() => onPageChange(page - 1)} disabled={page <= 1 || isLoading}>‹</button>
        <div className="app-pagination-pages">
          {pages.map((item) => typeof item === "number" ? (
            <button
              key={item}
              type="button"
              className={item === page ? "is-current" : ""}
              aria-label={"Page " + item}
              aria-current={item === page ? "page" : undefined}
              onClick={() => onPageChange(item)}
              disabled={isLoading || item === page}
            >
              {item}
            </button>
          ) : (
            <span key={item} className="app-pagination-ellipsis" aria-hidden="true">…</span>
          ))}
        </div>
        <button type="button" aria-label="Next page" title="Next page" onClick={() => onPageChange(page + 1)} disabled={page >= pageCount || isLoading}>›</button>
        <button className="app-pagination-edge" type="button" aria-label="Last page" title="Last page" onClick={() => onPageChange(pageCount)} disabled={page >= pageCount || isLoading}>»</button>
      </div>
      <span className="app-pagination-page-label">Page {page.toLocaleString("en-RW")} of {pageCount.toLocaleString("en-RW")}</span>
    </nav>
  );
}
