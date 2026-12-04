import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HotTable } from '@handsontable/react';
import { registerAllModules } from 'handsontable/registry';
import {
  Sparkles,
  Save,
  EyeOff,
  Trash2,
  ClipboardPaste,
  Plus,
  CheckCircle2,
  AlertTriangle,
  UserPlus,
  FileSpreadsheet,
  Upload,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Search,
  Stethoscope,
  ChevronsDown,
  ChevronsUp,
  ListChecks,
  RotateCcw,
  Loader2,
  X,
} from 'lucide-react';
import {
  buildNioString,
  formatIdNumber,
  normalizeDoctorKey,
  normalizeName,
  parseExcelNumber,
  parsePastedMatrix,
  stripVariantTags,
  suggestSanbeProduct,
} from '../lib/pasteParser.js';
import { generateInputGridExcel, parseInputExcelFile } from '../lib/excelGenerator.js';
import { resolveDoctorForHospital } from '../lib/recapEngine.js';
import CrudModal from './CrudModal.jsx';

registerAllModules();

const MIN_ROWS_PER_DOCTOR = 8;
const CARDS_PER_PAGE = 6;

function waitForAnimationFrame() {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => window.setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function rowBelongsToCard(row, res, card) {
  if (!row) return false;
  if (card.doctorId) {
    if (row.doctor_id && row.doctor_id === card.doctorId) return true;
    if (res?.doctor_id && res.doctor_id === card.doctorId) return true;
  }
  if (!card.doctorId && (row.doctor_id || res?.doctor_id)) {
    return false;
  }
  const resKey = res?.doctor_canonical_key || normalizeDoctorKey(row.doctor_name) || normalizeName(row.doctor_name);
  return Boolean(resKey && card.canonicalKey && resKey === card.canonicalKey);
}

function DoctorHandsontableCard({
  card,
  expanded,
  onToggleExpand,
  productLabels,
  labelToProductId,
  idToLabel,
  onReplaceDoctorRows,
  onRegisterSingleDoctor,
  onAutoSuggestDoctor,
  onRemoveIndices,
  onRemoveAllUnmappedDoctor,
  onRemoveAllIgnoredDoctor,
  onOpenElimModal,
  onProgressivePaste,
  pasteProgress,
  onCancelPaste,
  onNotify,
}) {
  const hotRef = useRef(null);
  const [minRows, setMinRows] = useState(MIN_ROWS_PER_DOCTOR);
  const [selectedRange, setSelectedRange] = useState(null);

  useEffect(() => {
    setSelectedRange(null);
  }, [card.entries.length]);

  const tableData = useMemo(() => {
    const rows = card.entries.map(({ row, res }) => {
      const pid = res?.sanbe_product_id || row.sanbe_product_id || null;
      let statusLabel = '';
      if (res?.status === 'mapped') {
        if (res.match_source === 'fuzzy') statusLabel = 'Cocok Otomatis';
        else if (res.is_saved_mapping) statusLabel = 'SANBE';
        else statusLabel = 'Dipilih Manual';
      } else if (res?.status === 'excluded_tag') statusLabel = 'Terfilter';
      else if (res?.status === 'ignored') statusLabel = 'Diabaikan';
      else if (res?.status === 'non_sanbe') statusLabel = 'Non-SANBE';
      else if (res?.status === 'unmapped') statusLabel = 'Belum Cocok';

      const hasUnitVal =
        row.unit !== '' &&
        row.unit !== null &&
        row.unit !== undefined &&
        (String(row.hospital_item_name || '').trim() !== '' || Number(row.unit) !== 0);

      return [
        row.hospital_item_name || '',
        hasUnitVal ? row.unit : '',
        statusLabel,
        pid ? idToLabel.get(pid) || '' : '',
        res?.hna ? res.hna : '',
        res?.status === 'mapped' ? res.subtotal : '',
      ];
    });

    const targetRows = Math.max(minRows, rows.length);
    while (rows.length < targetRows) {
      rows.push(['', '', '', '', '', '']);
    }
    return rows;
  }, [card.entries, idToLabel, minRows]);

  const handleBeforePaste = (data, coords) => {
    if (!data || data.length === 0) return;
    const maxCols = Math.max(...data.map((r) => r.length));
    const startCol = coords?.[0]?.startCol ?? 0;
    const startRow = coords?.[0]?.startRow ?? 0;

    if (startCol === 0 && (maxCols >= 2 || data.length >= 20)) {
      let parsed = [];
      let detectedFormat = 'single_col';
      if (maxCols >= 2) {
        const res = parsePastedMatrix(data, card.doctorName);
        parsed = res.rows;
        detectedFormat = res.detectedFormat;
      } else {
        parsed = data
          .map((r) => String(r?.[0] ?? '').trim())
          .filter(Boolean)
          .map((item) => ({
            hospital_item_name: item,
            satuan_rs: '',
            unit: '',
            doctor_name: card.doctorName,
            supplier: '',
          }));
      }

      if (parsed.length > 0) {
        onProgressivePaste({
          card,
          parsed,
          detectedFormat,
          startRow,
        });
        return false;
      }
    }
  };

  const handleAfterChange = (changes, source) => {
    if (!changes || source === 'loadData') return;
    const updated = card.entries.map((e) => ({ ...e.row }));

    for (const [rowIdx, colIdx, oldVal, newVal] of changes) {
      if (oldVal === newVal) continue;
      while (updated.length <= rowIdx) {
        updated.push({
          hospital_item_name: '',
          unit: '',
          doctor_name: card.doctorName,
          doctor_id: card.doctorId || null,
          supplier: '',
          sanbe_product_id: null,
        });
      }
      const target = {
        ...updated[rowIdx],
        doctor_name: card.doctorName,
        doctor_id: card.doctorId || null,
      };

      if (colIdx === 0) {
        target.hospital_item_name = String(newVal ?? '').trim();
        target.sanbe_product_id = null;
        target.match_source = undefined;
        target.fuzzy_score = undefined;
        target.is_ignored = false;
        target.disable_fuzzy = false;
        target._fuzzy_checked = false;
      } else if (colIdx === 1) {
        target.unit =
          newVal === '' || newVal === null || newVal === undefined
            ? ''
            : parseExcelNumber(newVal);
      } else if (colIdx === 3) {
        const str = String(newVal ?? '').trim();
        if (!str) {
          target.sanbe_product_id = null;
          target.match_source = undefined;
          target.fuzzy_score = undefined;
          target.disable_fuzzy = true;
          target._fuzzy_checked = true;
        } else {
          const foundId = labelToProductId.get(str) || labelToProductId.get(normalizeName(str));
          target.sanbe_product_id = foundId || null;
          target.match_source = 'manual';
          target.fuzzy_score = foundId ? 100 : 0;
          target.is_ignored = false;
          target.disable_fuzzy = false;
          target._fuzzy_checked = true;
        }
      } else if (colIdx === 4) {
        target.custom_hna = newVal === '' || newVal === null ? null : parseExcelNumber(newVal);
      }

      updated[rowIdx] = target;
    }

    while (
      updated.length > 0 &&
      !updated[updated.length - 1].hospital_item_name &&
      !Number(updated[updated.length - 1].unit || 0) &&
      !updated[updated.length - 1].sanbe_product_id
    ) {
      updated.pop();
    }

    onReplaceDoctorRows(card, updated);
  };

  const handleAddRow = () => {
    const nextCount = Math.max(minRows, card.entries.length) + 1;
    setMinRows(nextCount);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        const hot = hotRef.current?.hotInstance;
        if (hot && typeof hot.selectCell === 'function' && hot.countRows() >= nextCount) {
          hot.selectCell(nextCount - 1, 0);
        }
      });
    }
  };

  const handleClearDoctor = () => {
    setMinRows(MIN_ROWS_PER_DOCTOR);
    onReplaceDoctorRows(card, []);
    if (onNotify) onNotify(`Tabel input untuk ${card.doctorName} dibersihkan.`);
  };

  const selectedBlockIndices = useMemo(() => {
    if (!selectedRange || card.entries.length === 0) return [];
    const start = Math.max(0, selectedRange.minR);
    const end = Math.min(card.entries.length - 1, selectedRange.maxR);
    if (start > end) return [];
    return card.entries.slice(start, end + 1).map((e) => e.idx);
  }, [selectedRange, card.entries]);

  const handleDeleteSelectedBlock = () => {
    if (selectedBlockIndices.length === 0) return;
    onRemoveIndices(
      new Set(selectedBlockIndices),
      `${selectedBlockIndices.length} baris terpilih dihapus dari ${card.doctorName}.`
    );
    setSelectedRange(null);
  };

  const gridHeight = Math.min(520, Math.max(235, tableData.length * 24 + 44));

  return (
    <div
      className={`overflow-hidden rounded-xl border bg-white shadow-sm transition ${
        card.mappedCount > 0
          ? 'border-emerald-300 ring-1 ring-emerald-100'
          : expanded
          ? 'border-blue-300'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* Header Kartu Dokter */}
      <div
        role="button"
        tabIndex={0}
        onClick={onToggleExpand}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand();
          }
        }}
        className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 select-none ${
          expanded ? 'border-b border-slate-200 bg-slate-50/90' : 'hover:bg-slate-50/70'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white text-slate-600 shadow-xs ring-1 ring-slate-200">
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </span>

          <span className="shrink-0 rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-700 ring-1 ring-blue-200">
            {card.seqCode || '001'}
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                {card.doctorName}
              </span>
              {card.specialty && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600">
                  {card.specialty}
                </span>
              )}
              {!card.isRegistered && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-800">
                  Belum Terdaftar di RS Ini
                </span>
              )}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500">
              NIO: {card.nioPreview || '-'}
            </div>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-2 text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          {!card.isRegistered && (
            <button
              type="button"
              onClick={() => onRegisterSingleDoctor(card)}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
            >
              <UserPlus className="h-3 w-3" />
              Daftarkan ke RS
            </button>
          )}

          {card.unmappedCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
              <AlertTriangle className="h-3 w-3" />
              {card.unmappedCount} Belum Cocok
            </span>
          )}

          {card.ignoredCount > 0 && (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
              {card.ignoredCount} Non-SANBE
            </span>
          )}

          {card.mappedCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {card.mappedCount} Obat · Rp {formatIdNumber(card.subtotal)}
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
              Kosong
            </span>
          )}

          <button
            type="button"
            onClick={onToggleExpand}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
              expanded
                ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
            }`}
          >
            {expanded ? 'Tutup Tabel' : 'Isi Data'}
          </button>
        </div>
      </div>

      {/* Isi Handsontable Khusus Dokter Ini */}
      {expanded && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-2 text-[11px]">
            <span className="text-slate-500">
              Salin kolom <strong>Nama Obat &amp; Unit</strong> dari Excel lalu tekan{' '}
              <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-semibold text-slate-700">
                Ctrl+V
              </kbd>{' '}
              langsung di baris pertama tabel dokter ini.
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {selectedBlockIndices.length > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteSelectedBlock}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3 w-3" />
                  Hapus Baris Terblok ({selectedBlockIndices.length})
                </button>
              )}
              {card.unmappedCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onAutoSuggestDoctor(card)}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700"
                  >
                    <Sparkles className="h-3 w-3" />
                    Cocokkan Otomatis ({card.unmappedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveAllUnmappedDoctor(card)}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700"
                  >
                    <Trash2 className="h-3 w-3" />
                    Hilangkan Belum Cocok ({card.unmappedCount})
                  </button>
                </>
              )}
              {card.ignoredCount > 0 && (
                <button
                  type="button"
                  onClick={() => onRemoveAllIgnoredDoctor(card)}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3 w-3" />
                  Hapus Non-SANBE ({card.ignoredCount})
                </button>
              )}
              {(card.unmappedCount > 0 || card.ignoredCount > 0) && (
                <button
                  type="button"
                  onClick={() => onOpenElimModal(card)}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <ListChecks className="h-3 w-3" />
                  Pilih Eliminasi ({card.unmappedCount + card.ignoredCount})
                </button>
              )}
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3 w-3" />
                Tambah Baris
              </button>
              {card.entries.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearDoctor}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" />
                  Kosongkan
                </button>
              )}
            </div>
          </div>

          <div className="relative ht-wrapper">
            {pasteProgress?.active && pasteProgress.cardKey === card.cardKey && (
              <div className="border-b border-blue-200 bg-gradient-to-r from-blue-50 via-sky-50 to-blue-50 px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-blue-900">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    <span>{pasteProgress.phase || 'Memasukkan data bertahap...'}</span>
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 ring-1 ring-blue-200">
                      {pasteProgress.processed} / {pasteProgress.total} baris ({pasteProgress.percent}%)
                    </span>
                    {pasteProgress.matched > 0 && (
                      <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        {pasteProgress.matched} cocok SANBE
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onCancelPaste}
                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <X className="h-3 w-3" />
                    Batalkan
                  </button>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-blue-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 via-sky-500 to-emerald-500 transition-all duration-150"
                    style={{ width: `${Math.max(4, pasteProgress.percent || 0)}%` }}
                  />
                </div>
              </div>
            )}
            <HotTable
              ref={hotRef}
              data={tableData}
              colHeaders={[
                'Nama Obat RS (Tempel di sini)',
                'Unit',
                'Status',
                'Produk SANBE',
                'HNA (Rp)',
                'Value (Rp)',
              ]}
              columns={[
                { type: 'text', width: 275 },
                { type: 'numeric', numericFormat: { pattern: '0,0.##' }, width: 85 },
                {
                  type: 'text',
                  readOnly: true,
                  width: 120,
                  renderer: (instance, td, row, col, prop, value) => {
                    td.innerText = value || '';
                    td.style.fontWeight = '600';
                    td.style.textAlign = 'center';
                    if (value === 'SANBE' || value === 'Dipilih Manual') {
                      td.style.backgroundColor = '#ecfdf5';
                      td.style.color = '#047857';
                    } else if (value === 'Cocok Otomatis') {
                      td.style.backgroundColor = '#ecfeff';
                      td.style.color = '#0369a1';
                    } else if (value === 'Belum Cocok') {
                      td.style.backgroundColor = '#fffbeb';
                      td.style.color = '#b45309';
                    } else if (value === 'Non-SANBE' || value === 'Diabaikan') {
                      td.style.backgroundColor = '#f1f5f9';
                      td.style.color = '#64748b';
                    } else {
                      td.style.backgroundColor = '';
                      td.style.color = '#64748b';
                    }
                    return td;
                  },
                },
                {
                  type: 'autocomplete',
                  source: productLabels,
                  strict: false,
                  filter: true,
                  visibleRows: 10,
                  width: 310,
                },
                {
                  type: 'numeric',
                  numericFormat: { pattern: '0,0' },
                  width: 110,
                },
                {
                  type: 'numeric',
                  readOnly: true,
                  numericFormat: { pattern: '0,0' },
                  width: 125,
                },
              ]}
              rowHeaders={true}
              width="100%"
              height={gridHeight}
              stretchH="all"
              manualColumnResize={true}
              contextMenu={true}
              beforePaste={handleBeforePaste}
              afterChange={handleAfterChange}
              beforeRemoveRow={(index, amount) => {
                const slice = card.entries.slice(index, index + amount).map((e) => e.idx);
                if (slice.length > 0) {
                  onRemoveIndices(
                    new Set(slice),
                    `${slice.length} baris dihapus dari ${card.doctorName}.`
                  );
                }
                return false;
              }}
              afterSelectionEnd={(r1, _c1, r2) => {
                setSelectedRange({
                  minR: Math.min(r1, r2),
                  maxR: Math.max(r1, r2),
                });
              }}
              afterDeselect={() => setSelectedRange(null)}
              licenseKey="non-commercial-and-evaluation"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function HandsontableInputGrid({
  rawRows,
  onRawRowsChange,
  resolvedRows,
  mappings = [],
  products,
  hospital,
  periodLabel,
  nioParams,
  doctors,
  hospitalDoctors,
  onSaveMappings,
  onRegisterDoctorsToHospital,
  onQuickAddDoctorToHospital,
  onNotify,
  savingMappings,
}) {
  const fileInputRef = useRef(null);
  const cancelIngestRef = useRef(false);
  const [excelBusy, setExcelBusy] = useState(false);
  const [pasteProgress, setPasteProgress] = useState(null);
  const [doctorSearch, setDoctorSearch] = useState('');
  const [viewFilter, setViewFilter] = useState('all'); // all | filled
  const [page, setPage] = useState(1);
  const [expandedKeys, setExpandedKeys] = useState({});

  const [addDocOpen, setAddDocOpen] = useState(false);
  const [addDocForm, setAddDocForm] = useState({
    full_name: '',
    specialty: '',
    doctor_seq_code: '',
  });
  const [addingDoc, setAddingDoc] = useState(false);

  const [undoRows, setUndoRows] = useState(null);
  const [elimState, setElimState] = useState(null);
  const [elimSearch, setElimSearch] = useState('');
  const [elimFilter, setElimFilter] = useState('unmapped');
  const [elimChecked, setElimChecked] = useState(() => new Set());

  const { productLabels, labelToProductId, idToLabel } = useMemo(() => {
    const labels = [];
    const l2id = new Map();
    const id2l = new Map();
    for (const p of products) {
      const label = `${p.no_urut}. ${p.nama_obat} (${p.kemasan}) - Rp ${formatIdNumber(p.hna)}`;
      labels.push(label);
      l2id.set(label, p.id);
      l2id.set(normalizeName(p.nama_obat), p.id);
      id2l.set(p.id, label);
    }
    return { productLabels: labels, labelToProductId: l2id, idToLabel: id2l };
  }, [products]);

  const docById = useMemo(() => new Map((doctors || []).map((d) => [d.id, d])), [doctors]);

  // Bangun daftar kartu dokter: semua dokter RS terpilih + dokter tambahan jika ada dari Import Excel
  const doctorCards = useMemo(() => {
    if (!hospital?.id) return [];

    const cards = [];
    const seenCardKeys = new Set();

    const links = (hospitalDoctors || [])
      .filter((hd) => hd.hospital_id === hospital.id && hd.is_active !== false)
      .sort((a, b) => {
        const seqCmp = String(a.doctor_seq_code || '999').localeCompare(
          String(b.doctor_seq_code || '999')
        );
        if (seqCmp !== 0) return seqCmp;
        return String(a.hospital_doctor_name || '').localeCompare(
          String(b.hospital_doctor_name || ''),
          'id'
        );
      });

    for (const hd of links) {
      const doc = docById.get(hd.doctor_id);
      const canonicalKey =
        doc?.normalized_key || normalizeDoctorKey(hd.hospital_doctor_name) || normalizeName(hd.hospital_doctor_name);
      const cardKey = hd.doctor_id ? `id:${hd.doctor_id}` : `key:${canonicalKey}`;
      if (seenCardKeys.has(cardKey)) continue;
      seenCardKeys.add(cardKey);

      const seqCode = hd.doctor_seq_code || '001';
      cards.push({
        cardKey,
        doctorId: hd.doctor_id || null,
        doctorName: hd.hospital_doctor_name || doc?.full_name || 'Dokter',
        specialty: doc?.specialty || '',
        seqCode,
        canonicalKey,
        isRegistered: true,
        doctorStatus: 'mapped_to_hospital',
        doctor: doc || null,
        nioPreview: buildNioString({
          hospitalCode: nioParams?.hospitalCode || hospital?.nio_hospital_code || '003R',
          doctorSeqCode: seqCode,
          teamCode: nioParams?.teamCode || hospital?.default_team_code || 'BF1',
          staticCode: nioParams?.staticCode || 'A/10',
          periodMonth: nioParams?.periodMonth,
          periodYear: nioParams?.periodYear,
        }),
        entries: [],
        mappedCount: 0,
        unmappedCount: 0,
        ignoredCount: 0,
        subtotal: 0,
      });
    }

    const resolvedByIdx = new Map(resolvedRows.map((r) => [r.idx, r]));
    const extraCardsMap = new Map();

    rawRows.forEach((row, idx) => {
      const res = resolvedByIdx.get(idx);
      const matchedRegistered = cards.find((c) => rowBelongsToCard(row, res, c));
      if (matchedRegistered) {
        matchedRegistered.entries.push({ idx, row, res });
        return;
      }

      const rawDocName = String(row.doctor_name || '').trim() || 'Dokter Tanpa Nama';
      const docRes = resolveDoctorForHospital(rawDocName, hospital.id, doctors, hospitalDoctors);
      const canKey = docRes.canonicalKey || normalizeDoctorKey(rawDocName) || normalizeName(rawDocName);
      const extraKey = docRes.doctor?.id ? `id:${docRes.doctor.id}` : `key:${canKey}`;

      if (!extraCardsMap.has(extraKey)) {
        extraCardsMap.set(extraKey, {
          cardKey: extraKey,
          doctorId: docRes.doctor?.id || null,
          doctorName: rawDocName,
          specialty: docRes.doctor?.specialty || '',
          seqCode: 'BARU',
          canonicalKey: canKey,
          isRegistered: false,
          doctorStatus: docRes.doctorStatus,
          doctor: docRes.doctor || null,
          nioPreview: buildNioString({
            hospitalCode: nioParams?.hospitalCode || hospital?.nio_hospital_code || '003R',
            doctorSeqCode: '[Urut]',
            teamCode: nioParams?.teamCode || hospital?.default_team_code || 'BF1',
            staticCode: nioParams?.staticCode || 'A/10',
            periodMonth: nioParams?.periodMonth,
            periodYear: nioParams?.periodYear,
          }),
          entries: [],
          mappedCount: 0,
          unmappedCount: 0,
          ignoredCount: 0,
          subtotal: 0,
        });
      }
      extraCardsMap.get(extraKey).entries.push({ idx, row, res });
    });

    const combined = [...Array.from(extraCardsMap.values()), ...cards];

    for (const c of combined) {
      let mappedCount = 0;
      let unmappedCount = 0;
      let ignoredCount = 0;
      let subtotal = 0;
      for (const { res } of c.entries) {
        if (!res || res.status === 'empty') continue;
        if (res.status === 'mapped') {
          mappedCount += 1;
          subtotal += Number(res.subtotal || 0);
        } else if (res.status === 'unmapped') {
          unmappedCount += 1;
        } else if (res.status === 'ignored' || res.status === 'non_sanbe') {
          ignoredCount += 1;
        }
      }
      c.mappedCount = mappedCount;
      c.unmappedCount = unmappedCount;
      c.ignoredCount = ignoredCount;
      c.subtotal = subtotal;
    }

    return combined;
  }, [
    hospital?.id,
    hospital?.nio_hospital_code,
    hospital?.default_team_code,
    hospitalDoctors,
    docById,
    rawRows,
    resolvedRows,
    doctors,
    nioParams,
  ]);

  const filledCount = useMemo(
    () => doctorCards.filter((c) => c.entries.length > 0).length,
    [doctorCards]
  );

  // Reset filter, page, dan default buka kartu saat rumah sakit berganti
  useEffect(() => {
    cancelIngestRef.current = true;
    setPasteProgress(null);
    setDoctorSearch('');
    setUndoRows(null);
    setElimState(null);
    const filled = doctorCards.filter((c) => c.entries.length > 0);
    setViewFilter(doctorCards.length > 5 && filled.length > 0 ? 'filled' : 'all');
    setPage(1);
    setExpandedKeys((prev) => {
      const next = {};
      if (doctorCards.length <= 5) {
        for (const c of doctorCards) next[c.cardKey] = true;
      } else if (filled.length > 0) {
        for (const c of filled) next[c.cardKey] = true;
      } else if (doctorCards[0]) {
        next[doctorCards[0].cardKey] = true;
      }
      return Object.keys(next).length > 0 ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hospital?.id]);

  // Pastikan setiap dokter yang tiba-tiba terisi otomatis terbuka
  useEffect(() => {
    const filled = doctorCards.filter((c) => c.entries.length > 0);
    if (filled.length > 0) {
      setExpandedKeys((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const c of filled) {
          if (!next[c.cardKey]) {
            next[c.cardKey] = true;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [doctorCards]);

  // Statistik global obat di RS ini
  const stats = useMemo(() => {
    let mapped = 0;
    let fuzzyMatched = 0;
    let unmapped = 0;
    let nonSanbe = 0;
    let ignored = 0;
    const unmappedMap = new Map();

    for (const r of resolvedRows) {
      if (r.status === 'empty' || r.status === 'filtered_doctor') continue;
      if (r.status === 'mapped' || r.status === 'excluded_tag') {
        mapped += 1;
        if (r.status === 'mapped' && r.match_source === 'fuzzy') fuzzyMatched += 1;
      } else if (r.status === 'unmapped') {
        unmapped += 1;
        unmappedMap.set(r.normalized_name, r);
      } else if (r.status === 'non_sanbe') nonSanbe += 1;
      else if (r.status === 'ignored') ignored += 1;
    }

    const pendingToSave = [];
    const seenPending = new Set();
    for (const r of resolvedRows) {
      if (
        r.status === 'mapped' &&
        r.sanbe_product_id &&
        !r.is_saved_mapping &&
        !seenPending.has(r.normalized_name)
      ) {
        seenPending.add(r.normalized_name);
        pendingToSave.push(r);
      }
    }

    return {
      mapped,
      fuzzyMatched,
      unmapped,
      unmappedUnique: Array.from(unmappedMap.values()),
      nonSanbe,
      ignored,
      pendingToSave,
    };
  }, [resolvedRows]);

  const filteredCards = useMemo(() => {
    const q = normalizeName(doctorSearch);
    return doctorCards.filter((c) => {
      if (viewFilter === 'filled' && c.entries.length === 0) return false;
      if (!q) return true;
      return (
        normalizeName(c.doctorName).includes(q) ||
        normalizeName(c.seqCode).includes(q) ||
        normalizeName(c.specialty).includes(q) ||
        normalizeName(c.nioPreview).includes(q)
      );
    });
  }, [doctorCards, doctorSearch, viewFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCards.length / CARDS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedCards = useMemo(() => {
    const start = (safePage - 1) * CARDS_PER_PAGE;
    return filteredCards.slice(start, start + CARDS_PER_PAGE);
  }, [filteredCards, safePage]);

  const handleReplaceDoctorRows = (card, nextDocRows, detectedFormat) => {
    const idxToRemove = new Set(card.entries.map((e) => e.idx));
    const otherRows = rawRows.filter((_, idx) => !idxToRemove.has(idx));
    const stamped = nextDocRows.map((r) => ({
      ...r,
      doctor_name: card.doctorName,
      doctor_id: card.doctorId || r.doctor_id || null,
    }));
    onRawRowsChange([...otherRows, ...stamped], detectedFormat);
  };

  const runProgressiveIngestion = async ({
    baseOtherRows = [],
    incomingRows = [],
    detectedFormat = '',
    doctorCard = null,
    switchToFilled = false,
  }) => {
    const total = incomingRows.length;
    if (total === 0) return;

    const mappingByNorm = new Map();
    for (const m of mappings || []) {
      if (m.hospital_id === hospital?.id) {
        mappingByNorm.set(normalizeName(m.hospital_item_name), m);
      }
    }
    const prodById = new Map((products || []).map((p) => [p.id, p]));
    const batchFuzzyCache = new Map();

    const isLarge = total > 20;
    cancelIngestRef.current = false;

    if (isLarge) {
      setPasteProgress({
        active: true,
        cardKey: doctorCard?.cardKey || null,
        doctorName: doctorCard?.doctorName || hospital?.name || 'Rumah Sakit',
        total,
        processed: 0,
        matched: 0,
        percent: 5,
        phase: 'Mempersiapkan data untuk masuk ke tabel...',
      });
      await waitForAnimationFrame();
    }

    const chunkSize = total > 800 ? 120 : total > 200 ? 45 : 25;
    const resolvedIncoming = [];
    let matchedCount = 0;

    for (let start = 0; start < total; start += chunkSize) {
      if (cancelIngestRef.current) {
        setPasteProgress(null);
        if (onNotify) {
          onNotify(
            `Proses tempel dibatalkan (${resolvedIncoming.length} dari ${total} baris sempat masuk).`,
            'error'
          );
        }
        return;
      }

      const end = Math.min(total, start + chunkSize);
      for (let i = start; i < end; i++) {
        const r = incomingRows[i];
        const rawName = String(r.hospital_item_name || '').trim();
        if (!rawName) {
          resolvedIncoming.push(r);
          continue;
        }

        if (r.sanbe_product_id || r.is_ignored) {
          if (r.sanbe_product_id && !r.is_ignored) matchedCount += 1;
          resolvedIncoming.push({ ...r, _fuzzy_checked: true });
          continue;
        }

        const norm = normalizeName(rawName);
        const stripped = stripVariantTags(rawName);
        const mapRule = mappingByNorm.get(norm) || mappingByNorm.get(stripped);

        if (mapRule?.is_ignored) {
          resolvedIncoming.push({ ...r, is_ignored: true, _fuzzy_checked: true });
          continue;
        }

        if (mapRule?.sanbe_product_id && prodById.get(Number(mapRule.sanbe_product_id))) {
          matchedCount += 1;
          resolvedIncoming.push({
            ...r,
            sanbe_product_id: Number(mapRule.sanbe_product_id),
            match_source: 'saved_mapping',
            _fuzzy_checked: true,
          });
          continue;
        }

        const supplier = String(r.supplier || '').trim();
        if (supplier && supplier !== '-' && supplier.toUpperCase() !== 'SANBE') {
          resolvedIncoming.push({ ...r, _fuzzy_checked: true });
          continue;
        }

        const cKey = `${norm}|${supplier}`;
        let fuzzyRes = batchFuzzyCache.get(cKey);
        if (!fuzzyRes) {
          fuzzyRes = suggestSanbeProduct(rawName, products, supplier);
          batchFuzzyCache.set(cKey, fuzzyRes);
        }

        if (
          fuzzyRes?.product &&
          (fuzzyRes.confidence === 'high' || fuzzyRes.confidence === 'medium')
        ) {
          matchedCount += 1;
          resolvedIncoming.push({
            ...r,
            sanbe_product_id: fuzzyRes.product.id,
            match_source: 'fuzzy',
            fuzzy_score: fuzzyRes.score,
            _fuzzy_checked: true,
          });
        } else {
          resolvedIncoming.push({ ...r, _fuzzy_checked: true });
        }
      }

      const isLast = end >= total;
      if (isLast && switchToFilled) {
        setViewFilter('filled');
        setPage(1);
      }

      onRawRowsChange([...baseOtherRows, ...resolvedIncoming], isLast ? detectedFormat : undefined);

      if (isLarge) {
        const pct = Math.min(100, Math.round((end / total) * 100));
        setPasteProgress({
          active: true,
          cardKey: doctorCard?.cardKey || null,
          doctorName: doctorCard?.doctorName || hospital?.name || 'Rumah Sakit',
          total,
          processed: end,
          matched: matchedCount,
          percent: pct,
          phase: isLast
            ? 'Selesai memuat seluruh data!'
            : 'Memasukkan & mencocokkan obat bertahap...',
        });
        await waitForAnimationFrame();
      }
    }

    if (isLarge) {
      await new Promise((r) => setTimeout(r, 420));
      setPasteProgress(null);
    }
  };

  const handleProgressivePaste = ({ card, parsed, detectedFormat, startRow }) => {
    const isFullExcelFormat =
      detectedFormat === 'melinda3_full' || detectedFormat === 'melinda12_full';
    const uniqueDocs = new Set(
      parsed.map((p) => normalizeDoctorKey(p.doctor_name)).filter(Boolean)
    );

    if (isFullExcelFormat && uniqueDocs.size > 1) {
      runProgressiveIngestion({
        baseOtherRows: [],
        incomingRows: parsed,
        detectedFormat,
        doctorCard: null,
        switchToFilled: true,
      });
      return;
    }

    const stamped = parsed.map((p) => ({
      ...p,
      doctor_name: card.doctorName,
      doctor_id: card.doctorId || null,
    }));

    const existingNonEmpty = card.entries
      .map((e) => e.row)
      .filter((r) => String(r.hospital_item_name || '').trim() !== '');

    const nextDocRows =
      startRow === 0 || existingNonEmpty.length === 0
        ? stamped
        : [...existingNonEmpty, ...stamped];

    const idxToRemove = new Set(card.entries.map((e) => e.idx));
    const otherRows = rawRows.filter((_, idx) => !idxToRemove.has(idx));

    runProgressiveIngestion({
      baseOtherRows: otherRows,
      incomingRows: nextDocRows,
      detectedFormat,
      doctorCard: card,
      switchToFilled: false,
    });
  };

  const handleCancelPaste = () => {
    cancelIngestRef.current = true;
  };

  const handleAutoSuggestDoctor = (card) => {
    const idxSet = new Set(card.entries.map((e) => e.idx));
    const nextRows = rawRows.map((row, idx) => {
      if (!idxSet.has(idx)) return row;
      if (!row.hospital_item_name || row.sanbe_product_id || row.is_ignored) return row;
      const { product, confidence } = suggestSanbeProduct(
        row.hospital_item_name,
        products,
        row.supplier
      );
      if (product && (confidence === 'high' || confidence === 'medium')) {
        return {
          ...row,
          sanbe_product_id: product.id,
          match_source: 'fuzzy',
          _fuzzy_checked: true,
        };
      }
      return { ...row, _fuzzy_checked: false };
    });
    onRawRowsChange(nextRows);
  };

  const handleAutoSuggestAll = () => {
    const nextRows = rawRows.map((row) => {
      if (!row.hospital_item_name || row.sanbe_product_id || row.is_ignored) return row;
      const { product, confidence } = suggestSanbeProduct(
        row.hospital_item_name,
        products,
        row.supplier
      );
      if (product && (confidence === 'high' || confidence === 'medium')) {
        return {
          ...row,
          sanbe_product_id: product.id,
          match_source: 'fuzzy',
          _fuzzy_checked: true,
        };
      }
      return { ...row, _fuzzy_checked: false };
    });
    onRawRowsChange(nextRows);
  };

  const handleSaveAllPendingMappings = async () => {
    if (!hospital || stats.pendingToSave.length === 0) return;
    await onSaveMappings(
      stats.pendingToSave.map((r) => ({
        hospital_id: hospital.id,
        hospital_item_name: r.hospital_item_name,
        sanbe_product_id: r.sanbe_product_id,
        is_ignored: false,
        notes: 'Disimpan dari tabel input',
      }))
    );
  };

  const handleIgnoreUnmapped = async () => {
    if (!hospital || stats.unmappedUnique.length === 0) return;
    await onSaveMappings(
      stats.unmappedUnique.map((r) => ({
        hospital_id: hospital.id,
        hospital_item_name: r.hospital_item_name,
        sanbe_product_id: null,
        is_ignored: true,
        notes: 'Ditandai Non-SANBE dari tabel input',
      }))
    );
  };

  const handleClearAll = () => {
    setUndoRows([...rawRows]);
    onRawRowsChange([]);
    setViewFilter('all');
  };

  const handleRemoveIndices = (indicesSet, message) => {
    if (!indicesSet || indicesSet.size === 0) return;
    setUndoRows([...rawRows]);
    const nextRows = rawRows.filter((_, idx) => !indicesSet.has(idx));
    onRawRowsChange(nextRows);
    if (onNotify && message) onNotify(message);
  };

  const handleUndoDelete = () => {
    if (!undoRows) return;
    onRawRowsChange(undoRows);
    setUndoRows(null);
    if (onNotify) onNotify('Penghapusan baris dibatalkan & dikembalikan.');
  };

  const handleRemoveAllUnmappedGlobal = () => {
    const idxSet = new Set();
    for (const r of resolvedRows) {
      if (r.status === 'unmapped') idxSet.add(r.idx);
    }
    if (idxSet.size === 0) return;
    handleRemoveIndices(
      idxSet,
      `${idxSet.size} baris belum cocok dihilangkan dari semua dokter di ${hospital?.name}.`
    );
  };

  const handleRemoveAllUnmappedDoctor = (card) => {
    const idxSet = new Set();
    for (const e of card.entries) {
      if (e.res?.status === 'unmapped') idxSet.add(e.idx);
    }
    if (idxSet.size === 0) return;
    handleRemoveIndices(
      idxSet,
      `${idxSet.size} baris belum cocok dihilangkan dari ${card.doctorName}.`
    );
  };

  const handleRemoveAllIgnoredGlobal = () => {
    const idxSet = new Set();
    for (const r of resolvedRows) {
      if (r.status === 'ignored' || r.status === 'non_sanbe') idxSet.add(r.idx);
    }
    if (idxSet.size === 0) return;
    handleRemoveIndices(
      idxSet,
      `${idxSet.size} baris Non-SANBE / Diabaikan dihilangkan dari semua dokter di ${hospital?.name}.`
    );
  };

  const handleRemoveAllIgnoredDoctor = (card) => {
    const idxSet = new Set();
    for (const e of card.entries) {
      if (e.res?.status === 'ignored' || e.res?.status === 'non_sanbe') idxSet.add(e.idx);
    }
    if (idxSet.size === 0) return;
    handleRemoveIndices(
      idxSet,
      `${idxSet.size} baris Non-SANBE / Diabaikan dihilangkan dari ${card.doctorName}.`
    );
  };

  const openElimModal = (card = null) => {
    const unmappedInScope = card
      ? card.unmappedCount
      : stats.unmapped;
    setElimSearch('');
    setElimFilter(unmappedInScope > 0 ? 'unmapped' : 'ignored_only');
    setElimChecked(new Set());
    setElimState({
      doctorCardKey: card ? card.cardKey : null,
      title: card ? card.doctorName : hospital?.name || 'Rumah Sakit',
    });
  };

  const elimBaseItems = useMemo(() => {
    if (!elimState) return [];
    let entries = [];
    if (elimState.doctorCardKey) {
      const targetCard = doctorCards.find((c) => c.cardKey === elimState.doctorCardKey);
      entries = (targetCard?.entries || []).map(({ idx, row, res }) => ({
        idx,
        row,
        res,
        doctorName: targetCard?.doctorName || row?.doctor_name || '',
      }));
    } else {
      entries = resolvedRows.map((res) => ({
        idx: res.idx,
        row: rawRows[res.idx],
        res,
        doctorName: res.doctor_name || rawRows[res.idx]?.doctor_name || '',
      }));
    }
    return entries.filter(
      (item) =>
        item.row &&
        (item.res?.status === 'unmapped' ||
          item.res?.status === 'non_sanbe' ||
          item.res?.status === 'ignored')
    );
  }, [elimState, doctorCards, resolvedRows, rawRows]);

  const elimCounts = useMemo(() => {
    let unmapped = 0;
    let ignored = 0;
    let zeroUnit = 0;
    for (const it of elimBaseItems) {
      if (it.res?.status === 'unmapped') unmapped += 1;
      else if (it.res?.status === 'ignored' || it.res?.status === 'non_sanbe') ignored += 1;
      if (Number(it.row?.unit || 0) === 0) zeroUnit += 1;
    }
    return { unmapped, ignored, zeroUnit, all: elimBaseItems.length };
  }, [elimBaseItems]);

  const elimVisibleList = useMemo(() => {
    const q = normalizeName(elimSearch);
    return elimBaseItems.filter((it) => {
      if (elimFilter === 'unmapped' && it.res?.status !== 'unmapped') return false;
      if (
        elimFilter === 'ignored_only' &&
        it.res?.status !== 'ignored' &&
        it.res?.status !== 'non_sanbe'
      ) {
        return false;
      }
      if (elimFilter === 'zero_unit' && Number(it.row?.unit || 0) !== 0) return false;
      if (!q) return true;
      return (
        normalizeName(it.row?.hospital_item_name || '').includes(q) ||
        normalizeName(it.doctorName || '').includes(q)
      );
    });
  }, [elimBaseItems, elimFilter, elimSearch]);

  const handleToggleElimIdx = (idx) => {
    setElimChecked((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleDeleteElimChecked = () => {
    if (elimChecked.size === 0) return;
    const count = elimChecked.size;
    handleRemoveIndices(elimChecked, `${count} baris terpilih berhasil dieliminasi.`);
    setElimState(null);
  };

  const handleMarkElimCheckedNonSanbe = async () => {
    if (!hospital || elimChecked.size === 0) return;
    const seen = new Set();
    const toSave = [];
    for (const it of elimBaseItems) {
      if (!elimChecked.has(it.idx)) continue;
      const norm = normalizeName(it.row?.hospital_item_name || '');
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      toSave.push({
        hospital_id: hospital.id,
        hospital_item_name: it.row.hospital_item_name,
        sanbe_product_id: null,
        is_ignored: true,
        notes: 'Ditandai Non-SANBE via eliminasi massal',
      });
    }
    if (toSave.length > 0) {
      await onSaveMappings(toSave);
    }
    setElimState(null);
  };

  const handleRegisterSingleDoctor = async (card) => {
    if (!onRegisterDoctorsToHospital) return;
    await onRegisterDoctorsToHospital([
      {
        rawName: card.doctorName,
        canonicalKey: card.canonicalKey,
        doctor: card.doctor,
      },
    ]);
  };

  const handleSubmitQuickAddDoctor = async (e) => {
    e.preventDefault();
    if (!addDocForm.full_name.trim() || !onQuickAddDoctorToHospital) return;
    setAddingDoc(true);
    try {
      const res = await onQuickAddDoctorToHospital(addDocForm);
      if (res?.doctor?.id) {
        const newKey = `id:${res.doctor.id}`;
        setExpandedKeys((prev) => ({ ...prev, [newKey]: true }));
      }
      setAddDocOpen(false);
      setAddDocForm({ full_name: '', specialty: '', doctor_seq_code: '' });
      setDoctorSearch(addDocForm.full_name.trim());
      setViewFilter('all');
      setPage(1);
    } finally {
      setAddingDoc(false);
    }
  };

  const handleExportExcelTemplate = async () => {
    setExcelBusy(true);
    try {
      const safeRs = (hospital?.code || hospital?.name || 'SANBE').replace(/[^A-Z0-9_-]+/gi, '_');
      const safePeriod = (periodLabel || '').replace(/[^0-9A-Z]+/gi, '-');
      const fname = `INPUT-${safeRs}${safePeriod ? `-${safePeriod}` : ''}.xlsx`;
      await generateInputGridExcel(
        {
          rawRows,
          resolvedRows,
          hospital,
          periodLabel,
          hospitalDoctors,
          doctors,
          products,
        },
        fname
      );
      if (onNotify) {
        onNotify(`Excel input "${fname}" berhasil didownload.`);
      }
    } catch (err) {
      if (onNotify) onNotify(`Gagal export Excel: ${err.message}`, 'error');
    } finally {
      setExcelBusy(false);
    }
  };

  const handleImportExcelFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'xls') {
      if (onNotify) {
        onNotify(
          'Format .xls lama tidak didukung langsung — silakan Save As .xlsx atau tempel baris langsung dari Excel.',
          'error'
        );
      }
      return;
    }

    setExcelBusy(true);
    setPasteProgress({
      active: true,
      cardKey: null,
      doctorName: hospital?.name || 'File Excel',
      total: 100,
      processed: 0,
      matched: 0,
      percent: 12,
      phase: `Membaca file ${file.name}...`,
    });
    await waitForAnimationFrame();
    try {
      let result;
      if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
        const text = await file.text();
        const sep = text.includes('\t') ? '\t' : text.includes(';') ? ';' : ',';
        const matrix = text
          .split(/\r?\n/)
          .filter((line) => line.trim() !== '')
          .map((line) => line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim()));
        result = parsePastedMatrix(matrix, '');
      } else {
        const buf = await file.arrayBuffer();
        result = await parseInputExcelFile(buf, {
          products,
          fallbackDoctor: '',
        });
      }

      if (!result?.rows?.length) {
        setPasteProgress(null);
        if (onNotify) onNotify('Tidak ditemukan baris data obat yang valid di file Excel.', 'error');
        return;
      }

      await runProgressiveIngestion({
        baseOtherRows: [],
        incomingRows: result.rows,
        detectedFormat: result.detectedFormat || 'excel_import',
        doctorCard: null,
        switchToFilled: true,
      });
    } catch (err) {
      setPasteProgress(null);
      if (onNotify) onNotify(`Gagal membaca file Excel: ${err.message}`, 'error');
    } finally {
      setExcelBusy(false);
    }
  };

  const toggleAllVisibleExpanded = (expand) => {
    setExpandedKeys((prev) => {
      const next = { ...prev };
      for (const c of pagedCards) {
        next[c.cardKey] = expand;
      }
      return next;
    });
  };

  const anyPageCollapsed = pagedCards.some((c) => !expandedKeys[c.cardKey]);

  return (
    <div className="space-y-4">
      {/* Banner Utama Langkah 1 */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-blue-600 p-2 text-white shadow-sm">
              <ClipboardPaste className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Input Data Penjualan per Dokter — {hospital?.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Menampilkan khusus <strong>{doctorCards.length} dokter</strong> yang praktik di rumah sakit ini dengan tabel terpisah per dokter. Buka dokter yang ingin direkap lalu tempel data dari Excel (<kbd className="rounded border border-slate-300 bg-white px-1 py-0.5 text-[10.5px] font-semibold">Ctrl+V</kbd>) atau gunakan <strong>Import Excel</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,.tsv,.txt"
              onChange={handleImportExcelFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={excelBusy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Excel
            </button>
            <button
              type="button"
              onClick={handleExportExcelTemplate}
              disabled={excelBusy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => {
                setAddDocForm({
                  full_name: '',
                  specialty: '',
                  doctor_seq_code: String(doctorCards.length + 1).padStart(3, '0'),
                });
                setAddDocOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Tambah Dokter RS
            </button>
            {rawRows.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Bersihkan Semua
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Banner Loader Bertahap Global (saat Import Excel atau Tempel Data Banyak Dokter) */}
      {pasteProgress?.active && !pasteProgress.cardKey && (
        <div className="rounded-xl border border-blue-300 bg-gradient-to-r from-blue-50 via-sky-50 to-indigo-50 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-blue-900">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span>{pasteProgress.phase}</span>
              <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 ring-1 ring-blue-200">
                {pasteProgress.processed} / {pasteProgress.total} baris ({pasteProgress.percent}%)
              </span>
              {pasteProgress.matched > 0 && (
                <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  {pasteProgress.matched} cocok SANBE
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleCancelPaste}
              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
            >
              <X className="h-3 w-3" />
              Batalkan
            </button>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-blue-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 via-sky-500 to-emerald-500 transition-all duration-150"
              style={{ width: `${Math.max(4, pasteProgress.percent || 0)}%` }}
            />
          </div>
        </div>
      )}

      {/* Banner Undo Setelah Penghapusan Massal */}
      {undoRows && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-xs text-slate-800">
          <span>
            Sebagian atau seluruh baris belum cocok baru saja dihilangkan dari tabel input.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1 font-semibold text-blue-700 hover:bg-blue-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Urungkan Hapus Terakhir
            </button>
            <button
              type="button"
              onClick={() => setUndoRows(null)}
              className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-200"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Action Bar Global Penyesuaian & Hapus Obat Non-SANBE RS */}
      {(stats.unmapped > 0 || stats.nonSanbe + stats.ignored > 0 || stats.pendingToSave.length > 0) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
            stats.unmapped > 0
              ? 'border-amber-200 bg-amber-50'
              : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className={`text-xs ${stats.unmapped > 0 ? 'text-amber-900' : 'text-slate-700'}`}>
            {stats.unmapped > 0 ? (
              <span>
                Ada <strong>{stats.unmappedUnique.length}</strong> nama obat RS ({stats.unmapped} baris) belum cocok di{' '}
                <strong>{hospital?.name}</strong>. Pilih di tabel, gunakan <strong>Pilih Eliminasi</strong>, atau klik <strong>Hilangkan Semua Belum Cocok</strong>.
              </span>
            ) : stats.nonSanbe + stats.ignored > 0 ? (
              <span>
                Terdapat <strong>{stats.nonSanbe + stats.ignored}</strong> baris berstatus <strong>Non-SANBE / Diabaikan</strong> dari aturan RS{' '}
                <strong>{hospital?.name}</strong>. Klik <strong>Hapus Semua Non-SANBE</strong> untuk membersihkan tabel agar hanya menyisakan obat SANBE.
              </span>
            ) : (
              <span>
                Ada <strong>{stats.pendingToSave.length}</strong> penyesuaian nama obat baru yang siap disimpan agar otomatis dikenali di{' '}
                <strong>{hospital?.name}</strong>.
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stats.unmapped > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleAutoSuggestAll}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Cocokkan Otomatis Semua
                </button>
                <button
                  type="button"
                  onClick={handleRemoveAllUnmappedGlobal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hilangkan Semua Belum Cocok ({stats.unmapped})
                </button>
                <button
                  type="button"
                  onClick={handleIgnoreUnmapped}
                  disabled={savingMappings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Tandai Sisa Non-SANBE
                </button>
              </>
            )}
            {stats.nonSanbe + stats.ignored > 0 && (
              <button
                type="button"
                onClick={handleRemoveAllIgnoredGlobal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Semua Non-SANBE ({stats.nonSanbe + stats.ignored})
              </button>
            )}
            {stats.unmapped + stats.nonSanbe + stats.ignored > 0 && (
              <button
                type="button"
                onClick={() => openElimModal(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                <ListChecks className="h-3.5 w-3.5" />
                Pilih Eliminasi ({stats.unmapped + stats.nonSanbe + stats.ignored})
              </button>
            )}
            {stats.pendingToSave.length > 0 && (
              <button
                type="button"
                onClick={handleSaveAllPendingMappings}
                disabled={savingMappings}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingMappings
                  ? 'Menyimpan...'
                  : `Simpan ${stats.pendingToSave.length} Nama Obat RS`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bar Pencarian & Filter Dokter RS */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => {
                setViewFilter('all');
                setPage(1);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                viewFilter === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Dokter RS ({doctorCards.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setViewFilter('filled');
                setPage(1);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                viewFilter === 'filled'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sudah Diisi ({filledCount})
            </button>
          </div>

          <div className="relative min-w-[240px]">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={doctorSearch}
              onChange={(e) => {
                setDoctorSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama dokter / kode urut di RS ini..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {stats.mapped > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {stats.mapped} Produk SANBE
            </span>
          )}
          {stats.fuzzyMatched > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 font-medium text-sky-700">
              <Sparkles className="h-3.5 w-3.5" />
              {stats.fuzzyMatched} Cocok Otomatis
            </span>
          )}
          {pagedCards.length > 0 && (
            <button
              type="button"
              onClick={() => toggleAllVisibleExpanded(anyPageCollapsed)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              {anyPageCollapsed ? (
                <>
                  <ChevronsDown className="h-3.5 w-3.5" />
                  Buka Semua ({pagedCards.length})
                </>
              ) : (
                <>
                  <ChevronsUp className="h-3.5 w-3.5" />
                  Tutup Semua
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Daftar Kartu Handsontable Terpisah Per Dokter */}
      {pagedCards.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Stethoscope className="mx-auto h-9 w-9 text-slate-400" />
          <h4 className="mt-2 text-sm font-semibold text-slate-800">
            {doctorCards.length === 0
              ? `Belum ada dokter terdaftar di ${hospital?.name}`
              : viewFilter === 'filled'
              ? 'Belum ada dokter yang diisi datanya'
              : 'Tidak ada dokter yang cocok dengan pencarian'}
          </h4>
          <p className="mt-1 text-xs text-slate-500">
            {doctorCards.length === 0
              ? 'Klik tombol "Tambah Dokter RS" di atas untuk menambahkan dokter ke rumah sakit ini.'
              : viewFilter === 'filled'
              ? 'Pindah ke tab "Semua Dokter RS" lalu buka salah satu dokter untuk mulai mengisi data.'
              : 'Coba ubah kata kunci pencarian atau kosongkan kotak cari.'}
          </p>
          {viewFilter === 'filled' && doctorCards.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setViewFilter('all');
                setPage(1);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Lihat Semua Dokter RS ({doctorCards.length})
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {pagedCards.map((card) => (
            <DoctorHandsontableCard
              key={card.cardKey}
              card={card}
              expanded={Boolean(expandedKeys[card.cardKey])}
              onToggleExpand={() =>
                setExpandedKeys((prev) => ({
                  ...prev,
                  [card.cardKey]: !prev[card.cardKey],
                }))
              }
              productLabels={productLabels}
              labelToProductId={labelToProductId}
              idToLabel={idToLabel}
              onReplaceDoctorRows={handleReplaceDoctorRows}
              onRegisterSingleDoctor={handleRegisterSingleDoctor}
              onAutoSuggestDoctor={handleAutoSuggestDoctor}
              onRemoveIndices={handleRemoveIndices}
              onRemoveAllUnmappedDoctor={handleRemoveAllUnmappedDoctor}
              onRemoveAllIgnoredDoctor={handleRemoveAllIgnoredDoctor}
              onOpenElimModal={openElimModal}
              onProgressivePaste={handleProgressivePaste}
              pasteProgress={pasteProgress}
              onCancelPaste={handleCancelPaste}
              onNotify={onNotify}
            />
          ))}
        </div>
      )}

      {/* Pagination Dokter RS */}
      {filteredCards.length > CARDS_PER_PAGE && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-sm">
          <span>
            Menampilkan {(safePage - 1) * CARDS_PER_PAGE + 1}–
            {Math.min(safePage * CARDS_PER_PAGE, filteredCards.length)} dari{' '}
            {filteredCards.length} dokter di {hospital?.name}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </button>
            <span className="px-2 font-semibold">
              Hal {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Modal Tambah Dokter Cepat ke RS Terpilih */}
      <CrudModal
        open={addDocOpen}
        onClose={() => setAddDocOpen(false)}
        title={`Tambah Dokter ke ${hospital?.name || 'RS'}`}
        subtitle="Tambahkan dokter baru agar langsung muncul sebagai tabel input di rumah sakit ini."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmitQuickAddDoctor} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Nama Lengkap Dokter
            </label>
            <input
              type="text"
              required
              value={addDocForm.full_name}
              onChange={(e) => setAddDocForm({ ...addDocForm, full_name: e.target.value })}
              placeholder="Mis. Sindy Atmadja., dr. M.Ked(Ped), Sp.A"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Spesialisasi (Opsional)
              </label>
              <input
                type="text"
                value={addDocForm.specialty}
                onChange={(e) => setAddDocForm({ ...addDocForm, specialty: e.target.value })}
                placeholder="Mis. Sp.A / Sp.PD"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Kode Urut (3 digit)
              </label>
              <input
                type="text"
                value={addDocForm.doctor_seq_code}
                onChange={(e) =>
                  setAddDocForm({ ...addDocForm, doctor_seq_code: e.target.value.toUpperCase() })
                }
                placeholder="031"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold text-blue-700 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setAddDocOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={addingDoc}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {addingDoc ? 'Menyimpan...' : 'Simpan & Buka Tabel'}
            </button>
          </div>
        </form>
      </CrudModal>

      {/* Modal Eliminasi Baris Massal (Belum Cocok / Non-SANBE) */}
      <CrudModal
        open={Boolean(elimState)}
        onClose={() => setElimState(null)}
        title={`Eliminasi Massal — ${elimState?.title || ''}`}
        subtitle="Centang baris obat yang ingin dihapus dari tabel input (atau tandai Non-SANBE). Klik di mana saja pada baris untuk memilih."
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
              {elimCounts.unmapped > 0 && (
                <button
                  type="button"
                  onClick={() => setElimFilter('unmapped')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    elimFilter === 'unmapped'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Belum Cocok ({elimCounts.unmapped})
                </button>
              )}
              {elimCounts.ignored > 0 && (
                <button
                  type="button"
                  onClick={() => setElimFilter('ignored_only')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    elimFilter === 'ignored_only'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Non-SANBE / Diabaikan ({elimCounts.ignored})
                </button>
              )}
              <button
                type="button"
                onClick={() => setElimFilter('zero_unit')}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  elimFilter === 'zero_unit'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Unit = 0 ({elimCounts.zeroUnit})
              </button>
              <button
                type="button"
                onClick={() => setElimFilter('all_unmatched')}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  elimFilter === 'all_unmatched'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua ({elimCounts.all})
              </button>
            </div>

            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={elimSearch}
                onChange={(e) => setElimSearch(e.target.value)}
                placeholder="Cari nama obat..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <span className="font-semibold text-slate-700">
              Tercentang: <span className="text-rose-600">{elimChecked.size}</span> baris
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setElimChecked((prev) => {
                    const next = new Set(prev);
                    for (const it of elimVisibleList) next.add(it.idx);
                    return next;
                  });
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
              >
                Centang Semua ({elimVisibleList.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setElimChecked((prev) => {
                    const next = new Set(prev);
                    for (const it of elimVisibleList) {
                      if (Number(it.row?.unit || 0) === 0) next.add(it.idx);
                    }
                    return next;
                  });
                }}
                className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
              >
                Centang Unit = 0
              </button>
              <button
                type="button"
                onClick={() => setElimChecked(new Set())}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-100"
              >
                Kosongkan Centang
              </button>
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="sticky top-0 bg-slate-100 text-slate-700">
                <tr>
                  <th className="w-10 px-3 py-2 text-center font-semibold">Pilih</th>
                  <th className="px-3 py-2 text-left font-semibold">Nama Obat RS</th>
                  {!elimState?.doctorCardKey && (
                    <th className="px-3 py-2 text-left font-semibold">Dokter</th>
                  )}
                  <th className="px-3 py-2 text-right font-semibold">Unit</th>
                  <th className="px-3 py-2 text-center font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {elimVisibleList.length === 0 ? (
                  <tr>
                    <td
                      colSpan={elimState?.doctorCardKey ? 4 : 5}
                      className="px-4 py-8 text-center text-slate-400"
                    >
                      Tidak ada baris belum cocok pada filter ini.
                    </td>
                  </tr>
                ) : (
                  elimVisibleList.map((it) => {
                    const checked = elimChecked.has(it.idx);
                    const statusText =
                      it.res?.status === 'unmapped'
                        ? 'Belum Cocok'
                        : it.res?.status === 'non_sanbe'
                        ? 'Non-SANBE'
                        : 'Diabaikan';
                    return (
                      <tr
                        key={it.idx}
                        onClick={() => handleToggleElimIdx(it.idx)}
                        className={`cursor-pointer transition ${
                          checked ? 'bg-rose-50/70 hover:bg-rose-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td
                          className="px-3 py-2 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleElimIdx(it.idx)}
                            className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                          />
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {it.row?.hospital_item_name}
                        </td>
                        {!elimState?.doctorCardKey && (
                          <td className="px-3 py-2 text-slate-600">{it.doctorName}</td>
                        )}
                        <td className="px-3 py-2 text-right font-mono font-semibold text-slate-700">
                          {it.row?.unit ?? 0}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              it.res?.status === 'unmapped'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {statusText}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setElimState(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={elimChecked.size === 0 || savingMappings}
                onClick={handleMarkElimCheckedNonSanbe}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <EyeOff className="h-3.5 w-3.5" />
                Tandai Non-SANBE ({elimChecked.size})
              </button>
              <button
                type="button"
                disabled={elimChecked.size === 0}
                onClick={handleDeleteElimChecked}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus {elimChecked.size} Baris Terpilih
              </button>
            </div>
          </div>
        </div>
      </CrudModal>
    </div>
  );
}
