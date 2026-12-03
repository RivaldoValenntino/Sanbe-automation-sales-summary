import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Search, X, Check } from 'lucide-react';

/**
 * Komponen Select2-style dengan pencarian real-time, paginasi per halaman,
 * navigasi keyboard, dan portal agar tidak terpotong oleh container overflow.
 */
export default function SearchableSelect({
  value = '',
  onChange,
  options = [],
  placeholder = '-- Pilih --',
  searchPlaceholder = 'Cari data...',
  emptyOptionLabel = '',
  pageSize = 15,
  disabled = false,
  allowClear = false,
  compact = false,
  minDropdownWidth = 280,
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 280, openUp: false });

  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)) || null,
    [options, value]
  );

  const normalizedOptions = useMemo(() => {
    const base = emptyOptionLabel
      ? [{ value: '', label: emptyOptionLabel, isEmptyOption: true }, ...options]
      : options;
    return base;
  }, [options, emptyOptionLabel]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((opt) => {
      const text = `${opt.label || ''} ${opt.sublabel || ''} ${opt.badge || ''}`.toLowerCase();
      return text.includes(q);
    });
  }, [normalizedOptions, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedPanelHeight = 320;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedPanelHeight && rect.top > spaceBelow;
    const width = Math.max(rect.width, minDropdownWidth);
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const left = Math.min(rect.left, maxLeft);

    setCoords({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left,
      width,
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleDocClick = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        panelRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleScrollOrResize = () => updatePosition();

    document.addEventListener('mousedown', handleDocClick);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleDocClick);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open]);

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      setQuery('');
      setPage(1);
      setHighlightIdx(0);
    }
    setOpen((prev) => !prev);
  };

  const handleSelect = (opt) => {
    onChange(opt.value);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((prev) => Math.min(prev + 1, Math.max(0, paginatedItems.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && paginatedItems[highlightIdx]) {
      e.preventDefault();
      handleSelect(paginatedItems[highlightIdx]);
    }
  };

  const startNum = filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endNum = Math.min(safePage * pageSize, filtered.length);

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white text-left transition focus:border-blue-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 ${
          compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-2 text-xs'
        } ${open ? 'border-blue-500 ring-2 ring-blue-100' : 'hover:border-slate-400'}`}
      >
        <span
          className={`truncate ${
            selectedOption ? 'font-medium text-slate-900' : 'text-slate-400'
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {allowClear && value !== '' && value !== null && value !== undefined && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              title="Hapus pilihan"
            >
              <X className="h-3 w-3" />
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            onKeyDown={handleKeyDown}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUp ? 'translateY(-100%)' : 'none',
              zIndex: 9999,
            }}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            {/* Kotak Pencarian */}
            <div className="border-b border-slate-100 bg-slate-50/80 p-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                    setHighlightIdx(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setPage(1);
                    }}
                    className="absolute right-2 top-1.5 rounded p-0.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Daftar Item (Dibatasi Pagination) */}
            <div className="max-h-60 overflow-y-auto py-1">
              {paginatedItems.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-slate-400">
                  Tidak ada hasil cocok dengan &ldquo;{query}&rdquo;
                </div>
              ) : (
                paginatedItems.map((opt, idx) => {
                  const isSelected = String(opt.value) === String(value);
                  const isHighlighted = idx === highlightIdx;
                  return (
                    <button
                      key={`${String(opt.value)}-${idx}`}
                      type="button"
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onClick={() => handleSelect(opt)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition ${
                        isSelected
                          ? 'bg-blue-50 font-semibold text-blue-800'
                          : isHighlighted
                          ? 'bg-slate-100 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{opt.label}</div>
                        {opt.sublabel && (
                          <div className="truncate text-[10.5px] text-slate-400">
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {opt.badge && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && <Check className="h-3.5 w-3.5 text-blue-600" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Pagination Select2 */}
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
              <span>
                {startNum}–{endNum} dari {filtered.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    setHighlightIdx(0);
                  }}
                  className="inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 font-medium hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1 font-semibold">
                  {safePage}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    setHighlightIdx(0);
                  }}
                  className="inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 font-medium hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
