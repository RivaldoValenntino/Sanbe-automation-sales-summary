import React, { useMemo, useState } from 'react';
import {
  History,
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  Trash2,
  Search,
  CheckSquare,
  Square,
  Layers,
} from 'lucide-react';
import { formatIdNumber } from '../lib/pasteParser.js';
import { generateMonitorSalesPdf } from '../lib/pdfGenerator.js';
import { generateMonitorSalesExcel } from '../lib/excelGenerator.js';
import SearchableSelect from './SearchableSelect.jsx';

export default function HistoryManager({
  savedRecaps = [],
  hospitals = [],
  onLoadSavedRecap,
  onDeleteSavedRecap,
}) {
  const [search, setSearch] = useState('');
  const [filterHospitalId, setFilterHospitalId] = useState('all');
  const [filterDoctor, setFilterDoctor] = useState('all');
  const [filterPeriod, setFilterPeriod] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);
  const [exportingExcel, setExportingExcel] = useState(false);

  const hospitalById = useMemo(
    () => new Map(hospitals.map((h) => [h.id, h])),
    [hospitals]
  );

  const doctorOptions = useMemo(() => {
    const counts = new Map();
    for (const r of savedRecaps) {
      const name = String(r.doctor_name || '').trim();
      if (!name) continue;
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return [
      { value: 'all', label: `Semua Dokter (${savedRecaps.length})` },
      ...Array.from(counts.entries())
        .sort((a, b) => a[0].localeCompare(b[0], 'id'))
        .map(([name, cnt]) => ({
          value: name,
          label: name,
          badge: `${cnt}`,
        })),
    ];
  }, [savedRecaps]);

  const periodOptions = useMemo(() => {
    const counts = new Map();
    for (const r of savedRecaps) {
      const p = String(r.period_label || '').trim();
      if (!p) continue;
      counts.set(p, (counts.get(p) || 0) + 1);
    }
    return [
      { value: 'all', label: `Semua Periode (${savedRecaps.length})` },
      ...Array.from(counts.entries())
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([p, cnt]) => ({
          value: p,
          label: p,
          badge: `${cnt}`,
        })),
    ];
  }, [savedRecaps]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return savedRecaps.filter((r) => {
      if (filterHospitalId !== 'all' && r.hospital_id !== filterHospitalId) return false;
      if (filterDoctor !== 'all' && r.doctor_name !== filterDoctor) return false;
      if (filterPeriod !== 'all' && r.period_label !== filterPeriod) return false;
      if (!q) return true;
      const hospName = (hospitalById.get(r.hospital_id)?.name || '').toLowerCase();
      const itemText = (r.items || []).map((it) => it.item_label).join(' ').toLowerCase();
      return (
        String(r.doctor_name || '').toLowerCase().includes(q) ||
        String(r.nio || '').toLowerCase().includes(q) ||
        String(r.period_label || '').toLowerCase().includes(q) ||
        hospName.includes(q) ||
        itemText.includes(q)
      );
    });
  }, [savedRecaps, filterHospitalId, filterDoctor, filterPeriod, search, hospitalById]);

  const summaryStats = useMemo(() => {
    const totalVal = filtered.reduce((s, r) => s + Number(r.total_value || 0), 0);
    const totalBt = filtered.reduce((s, r) => s + Number(r.total_bt || 0), 0);
    const uniqueHosps = new Set(filtered.map((r) => r.hospital_id)).size;
    const uniqueDocs = new Set(filtered.map((r) => r.doctor_name)).size;
    return { totalVal, totalBt, uniqueHosps, uniqueDocs };
  }, [filtered]);

  const buildPageFromRecap = (recap) => {
    const hosp = hospitalById.get(recap.hospital_id);
    return {
      reportTitle: hosp?.report_title || 'MONITOR SALES APOTEK',
      nio: recap.nio,
      periodLabel: recap.period_label,
      doctorName: recap.doctor_name,
      showDoctorSubtitle: false,
      showDoctorFooter: recap.show_doctor_footer !== false,
      doctorFooterText: recap.doctor_footer_text || recap.doctor_name || '',
      items: (recap.items || []).map((it, idx) => ({
        line_no: it.line_no ?? idx + 1,
        item_label: it.item_label,
        hna: Number(it.hna || 0),
        unit: Number(it.unit || 0),
        value: Number(it.value || 0),
      })),
      totalValue: Number(recap.total_value || 0),
      totalBt: Number(recap.total_bt || 0),
      footerLeft: recap.footer_left || '',
      footerRight: recap.footer_right || '',
    };
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((r) => selectedIds.includes(r.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const fSet = new Set(filtered.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !fSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      filtered.forEach((r) => next.add(r.id));
      setSelectedIds(Array.from(next));
    }
  };

  const handleBatchPdf = () => {
    const pages = savedRecaps
      .filter((r) => selectedIds.includes(r.id))
      .map(buildPageFromRecap);
    if (pages.length === 0) return;
    generateMonitorSalesPdf(pages, `RIWAYAT-REKAP-${pages.length}-HAL.pdf`, {
      download: true,
    });
  };

  const handleBatchExcel = async () => {
    const pages = savedRecaps
      .filter((r) => selectedIds.includes(r.id))
      .map(buildPageFromRecap);
    if (pages.length === 0) return;
    setExportingExcel(true);
    try {
      await generateMonitorSalesExcel(pages, `RIWAYAT-REKAP-${pages.length}-SHEET.xlsx`);
    } finally {
      setExportingExcel(false);
    }
  };

  const handleDownloadSinglePdf = (recap) => {
    const page = buildPageFromRecap(recap);
    const safeName = (recap.nio || recap.doctor_name || 'REKAP')
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .trim();
    generateMonitorSalesPdf([page], `${safeName}.pdf`, { download: true });
  };

  const handleDownloadSingleExcel = async (recap) => {
    const page = buildPageFromRecap(recap);
    const safeName = (recap.nio || recap.doctor_name || 'REKAP')
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .trim();
    setExportingExcel(true);
    try {
      await generateMonitorSalesExcel([page], `${safeName}.xlsx`);
    } finally {
      setExportingExcel(false);
    }
  };

  const formatDate = (iso) => {
    if (!iso) return '-';
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return String(iso);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Statistik */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-blue-600 p-2.5 text-white shadow-sm">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Riwayat Rekap Penjualan Dokter &amp; Rumah Sakit
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Semua rekapan yang sudah disimpan. Anda dapat memuat ulang ke editor PDF, menghapus, atau mencentang beberapa rekapan untuk ekspor PDF (pisah halaman) &amp; Excel (pisah sheet).
              </p>
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleBatchPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700"
              >
                <FileDown className="h-4 w-4" />
                Export PDF ({selectedIds.length} Hal Pisah)
              </button>
              <button
                type="button"
                onClick={handleBatchExcel}
                disabled={exportingExcel}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export Excel ({selectedIds.length} Sheet Pisah)
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              Total Rekap
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900">
              {filtered.length}{' '}
              <span className="text-xs font-normal text-slate-500">
                ({summaryStats.uniqueDocs} Dokter · {summaryStats.uniqueHosps} RS)
              </span>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              Total Value
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-slate-900">
              Rp {formatIdNumber(summaryStats.totalVal)}
            </div>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="text-[11px] font-semibold uppercase text-emerald-700">
              Total BT
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-emerald-700">
              Rp {formatIdNumber(summaryStats.totalBt)}
            </div>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3">
            <div className="text-[11px] font-semibold uppercase text-blue-700">
              Dipilih untuk Ekspor
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-lg font-bold text-blue-800">
              <Layers className="h-4 w-4" />
              {selectedIds.length} Rekap
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-12">
        <div className="md:col-span-4">
          <label className="block text-[11px] font-semibold uppercase text-slate-500">
            Cari NIO / Dokter / Obat
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ketik NIO, nama dokter, RS, atau nama obat..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-semibold uppercase text-slate-500">
            Filter Rumah Sakit
          </label>
          <SearchableSelect
            className="mt-1"
            value={filterHospitalId}
            onChange={(val) => setFilterHospitalId(val || 'all')}
            placeholder="Semua Rumah Sakit"
            searchPlaceholder="Cari rumah sakit..."
            pageSize={12}
            options={[
              { value: 'all', label: `Semua Rumah Sakit (${savedRecaps.length})` },
              ...hospitals.map((h) => ({
                value: h.id,
                label: h.name,
                sublabel: h.nio_hospital_code || '',
                badge: `${savedRecaps.filter((r) => r.hospital_id === h.id).length}`,
              })),
            ]}
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-semibold uppercase text-slate-500">
            Filter Dokter
          </label>
          <SearchableSelect
            className="mt-1"
            value={filterDoctor}
            onChange={(val) => setFilterDoctor(val || 'all')}
            placeholder="Semua Dokter"
            searchPlaceholder="Cari nama dokter..."
            pageSize={15}
            options={doctorOptions}
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold uppercase text-slate-500">
            Periode
          </label>
          <SearchableSelect
            className="mt-1"
            value={filterPeriod}
            onChange={(val) => setFilterPeriod(val || 'all')}
            placeholder="Semua Periode"
            searchPlaceholder="Cari periode..."
            pageSize={12}
            options={periodOptions}
          />
        </div>
      </div>

      {/* Tabel Riwayat */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="w-10 px-3 py-3 text-center">
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  title="Pilih / Batal semua yang terfilter"
                  className="text-slate-600 hover:text-blue-600"
                >
                  {allFilteredSelected ? (
                    <CheckSquare className="h-4 w-4 text-blue-600" />
                  ) : (
                    <Square className="h-4 w-4" />
                  )}
                </button>
              </th>
              <th className="px-3 py-3 text-left font-semibold">Tanggal</th>
              <th className="px-3 py-3 text-left font-semibold">Rumah Sakit</th>
              <th className="px-3 py-3 text-left font-semibold">Dokter</th>
              <th className="px-3 py-3 text-center font-semibold">Periode</th>
              <th className="px-3 py-3 text-left font-semibold">NIO</th>
              <th className="px-3 py-3 text-center font-semibold">Item</th>
              <th className="px-3 py-3 text-right font-semibold">TOTAL (Rp)</th>
              <th className="px-3 py-3 text-right font-semibold">TOTAL BT (Rp)</th>
              <th className="px-3 py-3 text-center font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                  {savedRecaps.length === 0
                    ? 'Belum ada riwayat rekap tersimpan. Simpan rekap terlebih dahulu dari Langkah 2 atau Langkah 3.'
                    : 'Tidak ada riwayat rekap yang cocok dengan filter pencarian.'}
                </td>
              </tr>
            ) : (
              filtered.map((r) => {
                const hosp = hospitalById.get(r.hospital_id);
                const checked = selectedIds.includes(r.id);
                return (
                  <tr
                    key={r.id}
                    className={checked ? 'bg-blue-50/40 hover:bg-blue-50/70' : 'hover:bg-slate-50'}
                  >
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(r.id)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                      {formatDate(r.updated_at || r.created_at)}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-800">
                      {hosp?.name || 'Rumah Sakit'}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      {r.doctor_name}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                        {r.period_label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-slate-700">
                      {r.nio || '-'}
                    </td>
                    <td
                      className="px-3 py-2.5 text-center font-semibold text-slate-700"
                      title={(r.items || []).map((it) => it.item_label).join(', ')}
                    >
                      {r.items?.length || 0}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                      {formatIdNumber(r.total_value)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-emerald-700">
                      {formatIdNumber(r.total_bt)}{' '}
                      <span className="text-[10px] font-normal text-slate-400">
                        ({r.discount_pct}%)
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadSavedRecap(r)}
                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <FolderOpen className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSinglePdf(r)}
                          title="Download PDF"
                          className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <FileDown className="h-3 w-3" />
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSingleExcel(r)}
                          title="Download Excel"
                          className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          <FileSpreadsheet className="h-3 w-3" />
                          Excel
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedRecap(r.id)}
                          title="Hapus Rekap"
                          className="inline-flex items-center rounded border border-slate-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
