import React, { useEffect, useRef, useState } from 'react';

export type PageSizeOption = number | 'ALL';

const PAGE_SIZE_OPTIONS: Array<{ value: PageSizeOption; label: string }> = [
  { value: 50, label: '50 dòng' },
  { value: 100, label: '100 dòng' },
  { value: 200, label: '200 dòng' },
  { value: 500, label: '500 dòng' },
  { value: 'ALL', label: 'All (Tất cả)' },
];

export function useTablePagination<T>(items: T[], resetDeps: unknown[] = []) {
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);
  const [currentPage, setCurrentPage] = useState(1);

  const totalItems = items.length;
  const totalPages = pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems =
    pageSize === 'ALL'
      ? items
      : items.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setCurrentPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageSize, ...resetDeps]);

  return {
    pageSize,
    setPageSize,
    currentPage: safePage,
    setCurrentPage,
    totalItems,
    totalPages,
    paginatedItems,
  };
}

export const TablePaginationHeader: React.FC<{
  totalItems: number;
  pageSize: PageSizeOption;
  onPageSizeChange: (size: PageSizeOption) => void;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  unitLabel?: string;
}> = ({
  totalItems,
  pageSize,
  onPageSizeChange,
  currentPage,
  totalPages,
  onPageChange,
  unitLabel = 'dòng',
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <>
      <div className="page-size-dropdown" ref={menuRef}>
        <button
          type="button"
          className="badge badge-slate page-size-trigger"
          onClick={() => setOpen((prev) => !prev)}
          title="Chọn số dòng hiển thị mỗi trang"
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span>
            {totalItems} {unitLabel}
          </span>
          <span style={{ color: '#94a3b8', fontSize: 11 }}>
            ({pageSize === 'ALL' ? 'All' : pageSize})
          </span>
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 0.15s' }}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
        {open && (
          <div className="page-size-menu" role="listbox">
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={pageSize === opt.value}
                className={`page-size-option${pageSize === opt.value ? ' active' : ''}`}
                onClick={() => {
                  onPageSizeChange(opt.value);
                  onPageChange(1);
                  setOpen(false);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="table-pager" aria-label="Phân trang danh sách">
        <button
          type="button"
          className="pager-btn"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          title="Trang trước"
        >
          ‹
        </button>
        <span className="pager-info tabular">
          Trang {currentPage}/{totalPages}
        </span>
        <button
          type="button"
          className="pager-btn"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          title="Trang sau"
        >
          ›
        </button>
      </div>
    </>
  );
};

export const TablePaginationFooter: React.FC<{
  totalItems: number;
  pageSize: PageSizeOption;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  unitLabel?: string;
}> = ({
  totalItems,
  pageSize,
  currentPage,
  totalPages,
  onPageChange,
  unitLabel = 'dòng',
}) => {
  if (totalPages <= 1 || pageSize === 'ALL') return null;
  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);
  return (
    <div className="table-footer-pager">
      <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
        Hiển thị {start}–{end} / {totalItems} {unitLabel}
      </span>
      <div className="table-pager">
        <button
          type="button"
          className="pager-btn"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          title="Trang trước"
        >
          ‹
        </button>
        <span className="pager-info tabular">
          Trang {currentPage}/{totalPages}
        </span>
        <button
          type="button"
          className="pager-btn"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          title="Trang sau"
        >
          ›
        </button>
      </div>
    </div>
  );
};
