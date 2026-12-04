import React, { useMemo, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  Printer,
  ExternalLink,
  Layers,
  Trash2,
  FolderOpen,
  Building2,
  Plus,
  RotateCcw,
  Save,
  Pencil,
} from 'lucide-react';
import { formatIdNumber } from '../lib/pasteParser.js';
import {
  generateHospitalBundlePdf,
  generateMonitorSalesPdf,
} from '../lib/pdfGenerator.js';
import {
  generateHospitalBundleExcel,
  generateMonitorSalesExcel,
} from '../lib/excelGenerator.js';
import SearchableSelect from './SearchableSelect.jsx';

export default function ReportPreviewPanel({
  doctorPages = [],
  hospitalSummary,
  hospital,
  periodLabel,
  discountPct,
  showDoctorFooter = false,
  onToggleDoctorFooter,
  onUpdateDoctorPage,
  onResetDoctorPage,
  onResetAllEdits,
  onSavePagesToHistory,
  savingRecap,
  savedRecaps,
  hospitals,
  onLoadSavedRecap,
  onDeleteSavedRecap,
}) {
  const [selectedPageKey, setSelectedPageKey] = useState('all');
  const [selectedBatchIds, setSelectedBatchIds] = useState([]);
  const [historyFilterHospitalId, setHistoryFilterHospitalId] = useState('all');
  const [showDoctorSubtitle, setShowDoctorSubtitle] = useState(false);
  const [includeHospitalSummary, setIncludeHospitalSummary] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const hospitalById = useMemo(
    () => new Map(hospitals.map((h) => [h.id, h])),
    [hospitals]
  );

  const visiblePages = useMemo(() => {
    if (selectedPageKey === 'all' || doctorPages.length <= 1) return doctorPages;
    const found = doctorPages.filter((p) => p.key === selectedPageKey);
    return found.length > 0 ? found : doctorPages;
  }, [doctorPages, selectedPageKey]);

  const hasAnyManualEdits = useMemo(
    () => doctorPages.some((p) => p.hasManualEdits),
    [doctorPages]
  );

  const filteredSavedRecaps = useMemo(() => {
    if (historyFilterHospitalId === 'all') return savedRecaps;
    return savedRecaps.filter((r) => r.hospital_id === historyFilterHospitalId);
  }, [savedRecaps, historyFilterHospitalId]);

  const toggleBatchId = (id) => {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const buildPageFromRecap = (recap) => {
    const hosp = hospitalById.get(recap.hospital_id);
    return {
      reportTitle: hosp?.report_title || 'MONITOR SALES APOTEK',
      nio: recap.nio,
      periodLabel: recap.period_label,
      doctorName: recap.doctor_name,
      showDoctorSubtitle,
      showDoctorFooter: Boolean(recap.show_doctor_footer),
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

  const handleExportPdf = (openOnly = false) => {
    if (visiblePages.length === 0) return;

    const prepared = visiblePages.map((p) => ({
      ...p,
      showDoctorSubtitle,
      showDoctorFooter: Boolean(showDoctorFooter && p.showDoctorFooter !== false),
    }));

    if (includeHospitalSummary && prepared.length > 1) {
      const safeName = `LAPORAN-${hospital?.name || 'RS'}-${periodLabel || ''}`
        .replace(/[\\/:*?"<>|\s]+/g, '-')
        .trim();
      generateHospitalBundlePdf(
        {
          hospitalName: hospital?.name || 'RUMAH SAKIT',
          reportTitle: hospital?.report_title || 'MONITOR SALES APOTEK',
          periodLabel,
          doctorRecaps: prepared.map((p) => ({
            ...p,
            doctor_name: p.doctorName,
          })),
          grandTotalValue: prepared.reduce((s, p) => s + Number(p.totalValue || 0), 0),
          grandTotalBt: prepared.reduce((s, p) => s + Number(p.totalBt || 0), 0),
          includeSummaryPage: true,
          includeDoctorPages: true,
          showDoctorSubtitle,
          showDoctorFooter,
        },
        `${safeName}.pdf`,
        { download: !openOnly, openPreview: openOnly }
      );
      return;
    }

    const baseName =
      prepared.length === 1
        ? prepared[0].nio || prepared[0].periodLabel || 'SANBE'
        : `LAPORAN-${hospital?.name || 'RS'}-${periodLabel || ''}-${prepared.length}-HAL`;
    const safeName = baseName.replace(/[\\/:*?"<>|\s]+/g, '-').trim();
    generateMonitorSalesPdf(prepared, `${safeName}.pdf`, {
      download: !openOnly,
      openPreview: openOnly,
    });
  };

  const handleExportExcel = async () => {
    if (visiblePages.length === 0) return;
    setExportingExcel(true);
    try {
      const prepared = visiblePages.map((p) => ({
        ...p,
        showDoctorSubtitle,
        showDoctorFooter: Boolean(showDoctorFooter && p.showDoctorFooter !== false),
      }));

      if (includeHospitalSummary && prepared.length > 1) {
        const safeName = `LAPORAN-${hospital?.name || 'RS'}-${periodLabel || ''}`
          .replace(/[\\/:*?"<>|\s]+/g, '-')
          .trim();
        await generateHospitalBundleExcel(
          {
            hospitalName: hospital?.name || 'RUMAH SAKIT',
            reportTitle: hospital?.report_title || 'MONITOR SALES APOTEK',
            periodLabel,
            doctorRecaps: prepared.map((p) => ({
              ...p,
              doctor_name: p.doctorName,
            })),
            hospitalItems: hospitalSummary?.hospitalItems || [],
            grandTotalValue: prepared.reduce((s, p) => s + Number(p.totalValue || 0), 0),
            grandTotalBt: prepared.reduce((s, p) => s + Number(p.totalBt || 0), 0),
            includeSummarySheets: true,
            showDoctorSubtitle,
            showDoctorFooter,
          },
          `${safeName}.xlsx`
        );
      } else {
        const baseName =
          prepared.length === 1
            ? prepared[0].nio || prepared[0].periodLabel || 'SANBE'
            : `LAPORAN-${hospital?.name || 'RS'}-${periodLabel || ''}-${prepared.length}-SHEET`;
        const safeName = baseName.replace(/[\\/:*?"<>|\s]+/g, '-').trim();
        await generateMonitorSalesExcel(prepared, `${safeName}.xlsx`);
      }
    } finally {
      setExportingExcel(false);
    }
  };

  const handleBatchPdf = () => {
    const pages = savedRecaps
      .filter((r) => selectedBatchIds.includes(r.id))
      .map(buildPageFromRecap);
    if (pages.length === 0) return;
    generateMonitorSalesPdf(pages, `MONITOR-SALES-GABUNGAN-${pages.length}-HAL.pdf`, {
      download: true,
    });
  };

  const handleBatchExcel = async () => {
    const pages = savedRecaps
      .filter((r) => selectedBatchIds.includes(r.id))
      .map(buildPageFromRecap);
    if (pages.length === 0) return;
    setExportingExcel(true);
    try {
      await generateMonitorSalesExcel(pages, `MONITOR-SALES-GABUNGAN-${pages.length}-SHEET.xlsx`);
    } finally {
      setExportingExcel(false);
    }
  };

  // Helper mutasi langsung pada salah satu halaman dokter
  const updateRowField = (page, rowIndex, field, rawVal) => {
    const nextItems = (page.items || []).map((it, idx) => {
      if (idx !== rowIndex) return it;
      const updated = { ...it };
      if (field === 'item_label') {
        updated.item_label = String(rawVal || '').toUpperCase();
      } else if (field === 'hna') {
        updated.hna = Number(rawVal) || 0;
      } else if (field === 'unit') {
        updated.unit = Number(rawVal) || 0;
      }
      updated.value = Math.round(Number(updated.unit || 0) * Number(updated.hna || 0));
      return updated;
    });
    const nextTotal = nextItems.reduce((s, x) => s + Number(x.value || 0), 0);
    onUpdateDoctorPage(page.key, {
      ...page,
      items: nextItems,
      totalValue: nextTotal,
      totalBt: page.manualBtOverride
        ? page.totalBt
        : Math.round(nextTotal * (Number(discountPct || 0) / 100)),
    });
  };

  const handleAddPdfRow = (page) => {
    const curItems = page.items || [];
    const nextItems = [
      ...curItems,
      {
        line_no: curItems.length + 1,
        sanbe_product_id: null,
        item_label: 'ITEM OBAT BARU',
        hna: 0,
        unit: 1,
        value: 0,
        is_discounted: true,
      },
    ];
    onUpdateDoctorPage(page.key, {
      ...page,
      items: nextItems,
    });
  };

  const handleDeletePdfRow = (page, rowIndex) => {
    const nextItems = (page.items || [])
      .filter((_, idx) => idx !== rowIndex)
      .map((it, idx) => ({ ...it, line_no: idx + 1 }));
    const nextTotal = nextItems.reduce((s, x) => s + Number(x.value || 0), 0);
    onUpdateDoctorPage(page.key, {
      ...page,
      items: nextItems,
      totalValue: nextTotal,
      totalBt: page.manualBtOverride
        ? page.totalBt
        : Math.round(nextTotal * (Number(discountPct || 0) / 100)),
    });
  };

  const sheetCount = visiblePages.length + (includeHospitalSummary && visiblePages.length > 1 ? 2 : 0);
  const pageCount = visiblePages.length + (includeHospitalSummary && visiblePages.length > 1 ? 1 : 0);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Kolom Kiri: Filter Dokter + Action Bar + Editable A4 Preview Pages */}
      <div className="space-y-4 xl:col-span-8">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
              <Building2 className="h-4 w-4 text-blue-600" />
              <span>
                {hospital?.name || 'Rumah Sakit'} ({doctorPages.length} Dokter)
              </span>
            </div>

            {doctorPages.length > 1 && (
              <SearchableSelect
                className="w-64"
                compact={true}
                value={selectedPageKey}
                onChange={(val) => setSelectedPageKey(val || 'all')}
                placeholder={`Semua Dokter (${doctorPages.length} Hal)`}
                searchPlaceholder="Cari nama dokter..."
                pageSize={15}
                options={[
                  { value: 'all', label: `Semua Dokter (${doctorPages.length} Halaman)` },
                  ...doctorPages.map((p) => ({
                    value: p.key,
                    label: p.doctorName,
                    sublabel: p.nio,
                    badge: `${p.items?.length || 0} item`,
                  })),
                ]}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportPdf(false)}
              disabled={visiblePages.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
            >
              <FileDown className="h-4 w-4" />
              Download PDF ({pageCount} Hal)
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf(true)}
              disabled={visiblePages.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <ExternalLink className="h-4 w-4" />
              Buka PDF
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={visiblePages.length === 0 || exportingExcel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {exportingExcel ? 'Membuat...' : `Download Excel (${sheetCount} Sheet)`}
            </button>
            <button
              type="button"
              onClick={() => onSavePagesToHistory(visiblePages)}
              disabled={savingRecap || visiblePages.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingRecap ? 'Menyimpan...' : `Simpan (${visiblePages.length}) ke Riwayat`}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={visiblePages.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              Cetak
            </button>
          </div>
        </div>

        {/* Opsi Tampilan PDF & Edit Langsung */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700">
              <Pencil className="h-3.5 w-3.5" />
              Bisa Diedit Langsung (klik teks atau angka di halaman bawah)
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={showDoctorFooter}
                onChange={(e) => onToggleDoctorFooter(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Nama Dokter di Footer (PDF &amp; Excel)
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={showDoctorSubtitle}
                onChange={(e) => setShowDoctorSubtitle(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Nama Dokter di Atas Tabel (PDF &amp; Excel)
            </label>
            {visiblePages.length > 1 && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={includeHospitalSummary}
                  onChange={(e) => setIncludeHospitalSummary(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Sertakan Ringkasan RS
              </label>
            )}
          </div>

          {hasAnyManualEdits && (
            <button
              type="button"
              onClick={onResetAllEdits}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
            >
              <RotateCcw className="h-3 w-3" />
              Kembalikan Semua ke Awal
            </button>
          )}
        </div>

        {visiblePages.length === 0 ? (
          <div className="mx-auto max-w-[780px] rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs text-slate-400">
            Belum ada data rekap untuk ditampilkan. Silakan isi data penjualan pada langkah 1. Input Data Penjualan.
          </div>
        ) : (
          <div className="space-y-6">
            {/* Ringkasan RS (Hanya tampil jika user centang Sertakan Ringkasan RS & >1 dokter) */}
            {includeHospitalSummary && visiblePages.length > 1 && (
              <div className="print-only-sheet mx-auto max-w-[780px] rounded-lg border border-slate-300 bg-white p-10 text-black shadow-md">
                <div className="text-center">
                  <h2 className="text-[15px] font-bold tracking-wide text-black">
                    REKAP PEMAKAIAN OBAT PER DOKTER — {String(hospital?.name || '').toUpperCase()}
                  </h2>
                  <p className="mt-0.5 text-[13px] font-bold text-black">
                    PERIODE : {periodLabel || '-'}
                  </p>
                </div>

                <div className="mt-5">
                  <table className="w-full border-collapse border border-black text-[12px] text-black">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="w-[36px] border border-black px-2 py-1.5 text-center font-bold">
                          NO
                        </th>
                        <th className="border border-black px-2.5 py-1.5 text-left font-bold">
                          NAMA DOKTER
                        </th>
                        <th className="border border-black px-2.5 py-1.5 text-left font-bold">
                          NIO
                        </th>
                        <th className="w-[55px] border border-black px-2 py-1.5 text-center font-bold">
                          ITEM
                        </th>
                        <th className="w-[120px] border border-black px-2.5 py-1.5 text-right font-bold">
                          TOTAL VALUE
                        </th>
                        <th className="w-[110px] border border-black px-2.5 py-1.5 text-right font-bold">
                          TOTAL BT
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visiblePages.map((p, idx) => (
                        <tr key={`sum-${p.key}`}>
                          <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                          <td className="border border-black px-2.5 py-1 text-left">
                            {p.doctorName}
                          </td>
                          <td className="border border-black px-2.5 py-1 text-left font-mono text-[11px]">
                            {p.nio || '-'}
                          </td>
                          <td className="border border-black px-2 py-1 text-center">
                            {p.items?.length || 0}
                          </td>
                          <td className="border border-black px-2.5 py-1 text-right tabular-nums">
                            {formatIdNumber(p.totalValue)}
                          </td>
                          <td className="border border-black px-2.5 py-1 text-right tabular-nums">
                            {formatIdNumber(p.totalBt)}
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <td
                          colSpan={4}
                          className="border border-black px-3 py-1.5 text-center font-bold"
                        >
                          TOTAL RUMAH SAKIT
                        </td>
                        <td className="border border-black px-2.5 py-1.5 text-right font-bold tabular-nums">
                          {formatIdNumber(
                            visiblePages.reduce((s, p) => s + Number(p.totalValue || 0), 0)
                          )}
                        </td>
                        <td className="border border-black px-2.5 py-1.5 text-right font-bold tabular-nums">
                          {formatIdNumber(
                            visiblePages.reduce((s, p) => s + Number(p.totalBt || 0), 0)
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Halaman Detail Editable per Dokter */}
            {visiblePages.map((page, pageIdx) => {
              const items = page.items || [];
              return (
                <div
                  key={page.key}
                  className="print-only-sheet relative mx-auto flex min-h-[780px] max-w-[780px] flex-col justify-between rounded-lg border border-slate-300 bg-white p-10 text-black shadow-md"
                >
                  <div>
                    <div className="no-print mb-3 flex items-center justify-between border-b border-dashed border-slate-200 pb-2 text-[11px]">
                      <span className="font-semibold text-blue-700">
                        Halaman {pageIdx + 1} — {page.doctorName}
                      </span>
                      {page.hasManualEdits && (
                        <button
                          type="button"
                          onClick={() => onResetDoctorPage(page.key)}
                          className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          Kembalikan Data Dokter Ini
                        </button>
                      )}
                    </div>

                    {/* Header Judul & NIO Editable */}
                    <div className="text-center">
                      <input
                        type="text"
                        value={page.reportTitle || ''}
                        onChange={(e) =>
                          onUpdateDoctorPage(page.key, {
                            ...page,
                            reportTitle: e.target.value.toUpperCase(),
                          })
                        }
                        title="Klik untuk edit judul laporan PDF"
                        className="w-full rounded border border-transparent bg-transparent text-center text-[15px] font-bold tracking-wide text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                      />
                      <div className="mt-0.5 flex items-center justify-center gap-1 text-[14px] font-bold text-black">
                        <span>NIO :</span>
                        <input
                          type="text"
                          value={page.nio || ''}
                          onChange={(e) =>
                            onUpdateDoctorPage(page.key, { ...page, nio: e.target.value })
                          }
                          title="Klik untuk edit NIO langsung di PDF"
                          className="w-64 rounded border border-transparent bg-transparent px-1 font-bold text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                        />
                      </div>
                      {showDoctorSubtitle && page.doctorName && (
                        <p className="mt-0.5 text-[12px] font-medium text-black">
                          DOKTER : {String(page.doctorName).toUpperCase()}
                        </p>
                      )}
                    </div>

                    {/* Tabel Format Monitor Sales 003R 031 (Editable) */}
                    <div className="mt-5">
                      <table className="w-full border-collapse border border-black text-[12.5px] text-black">
                        <thead>
                          <tr>
                            <th
                              rowSpan={2}
                              className="w-[42px] border border-black px-2 py-1 text-center font-bold"
                            >
                              NO
                            </th>
                            <th
                              rowSpan={2}
                              className="border border-black px-2.5 py-1 text-center font-bold"
                            >
                              ITEM
                            </th>
                            <th
                              rowSpan={2}
                              className="w-[95px] border border-black px-2.5 py-1 text-center font-bold"
                            >
                              HNA
                            </th>
                            <th
                              colSpan={2}
                              className="border border-black px-2 py-1 text-center font-bold"
                            >
                              {page.periodLabel || periodLabel || ''}
                            </th>
                          </tr>
                          <tr>
                            <th className="w-[65px] border border-black px-2 py-1 text-center font-bold">
                              UNIT
                            </th>
                            <th className="w-[125px] border border-black px-2.5 py-1 text-center font-bold">
                              VALUE
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((it, idx) => (
                            <tr key={`${page.key}-${idx}`} className="group">
                              <td className="relative border border-black px-2 py-1 text-center">
                                <span>{it.line_no ?? idx + 1}</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePdfRow(page, idx)}
                                  title="Hapus baris"
                                  className="no-print absolute -left-5 top-1/2 hidden -translate-y-1/2 rounded bg-rose-100 p-0.5 text-rose-600 group-hover:block"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </td>
                              <td className="border border-black px-1 py-0.5 text-left">
                                <input
                                  type="text"
                                  value={it.item_label || ''}
                                  onChange={(e) =>
                                    updateRowField(page, idx, 'item_label', e.target.value)
                                  }
                                  className="w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 font-normal uppercase text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                                />
                              </td>
                              <td className="border border-black px-1 py-0.5 text-right">
                                <input
                                  type="number"
                                  value={it.hna}
                                  onChange={(e) =>
                                    updateRowField(page, idx, 'hna', e.target.value)
                                  }
                                  className="w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 text-right tabular-nums text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                                />
                              </td>
                              <td className="border border-black px-1 py-0.5 text-right">
                                <input
                                  type="number"
                                  step="any"
                                  value={it.unit}
                                  onChange={(e) =>
                                    updateRowField(page, idx, 'unit', e.target.value)
                                  }
                                  className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right tabular-nums text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                                />
                              </td>
                              <td className="border border-black px-2.5 py-1 text-right tabular-nums">
                                {formatIdNumber(it.value)}
                              </td>
                            </tr>
                          ))}
                          <tr>
                            <td
                              colSpan={4}
                              className="border border-black px-3 py-1.5 text-center font-bold"
                            >
                              TOTAL
                            </td>
                            <td className="border border-black px-2.5 py-1.5 text-right font-bold tabular-nums">
                              {formatIdNumber(page.totalValue)}
                            </td>
                          </tr>
                          <tr>
                            <td
                              colSpan={4}
                              className="border border-black px-3 py-1.5 text-center font-bold"
                            >
                              TOTAL BT
                            </td>
                            <td className="border border-black px-1.5 py-1 text-right font-bold tabular-nums">
                              <input
                                type="number"
                                value={page.totalBt}
                                onChange={(e) =>
                                  onUpdateDoctorPage(page.key, {
                                    ...page,
                                    totalBt: Number(e.target.value) || 0,
                                    manualBtOverride: true,
                                  })
                                }
                                title="Klik untuk ubah TOTAL BT secara langsung"
                                className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right font-bold tabular-nums text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                              />
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="no-print mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleAddPdfRow(page)}
                          className="inline-flex items-center gap-1 rounded-md border border-dashed border-blue-300 bg-blue-50/60 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Plus className="h-3 w-3" />
                          Tambah Baris di PDF
                        </button>
                      </div>
                    </div>

                    {(page.footerLeft || page.footerRight) && (
                      <div className="mt-5 flex items-center justify-between text-[13px] font-medium text-black">
                        <input
                          type="text"
                          value={page.footerLeft || ''}
                          onChange={(e) =>
                            onUpdateDoctorPage(page.key, {
                              ...page,
                              footerLeft: e.target.value,
                            })
                          }
                          className="w-48 rounded border border-transparent bg-transparent hover:border-blue-300 focus:border-blue-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={page.footerRight || ''}
                          onChange={(e) =>
                            onUpdateDoctorPage(page.key, {
                              ...page,
                              footerRight: e.target.value,
                            })
                          }
                          className="w-48 rounded border border-transparent bg-transparent text-right hover:border-blue-300 focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Footer Bawah Halaman PDF: Nama Dokter Opsional */}
                  {showDoctorFooter && (
                    <div className="mt-10 border-t border-dashed border-slate-200 pt-2 text-[11.5px] italic text-slate-600">
                      <div className="flex items-center gap-1">
                        <span>Dokter :</span>
                        <input
                          type="text"
                          value={page.doctorFooterText ?? page.doctorName ?? ''}
                          onChange={(e) =>
                            onUpdateDoctorPage(page.key, {
                              ...page,
                              doctorFooterText: e.target.value,
                            })
                          }
                          placeholder="Nama dokter (opsional)..."
                          className="flex-1 rounded border border-transparent bg-transparent italic text-slate-700 hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Kolom Kanan: Riwayat Rekap Tersimpan */}
      <div className="no-print space-y-4 xl:col-span-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Rekap Tersimpan (Per RS &amp; Dokter)
              </h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {filteredSavedRecaps.length} Tersimpan
            </span>
          </div>

          <div className="mt-2">
            <SearchableSelect
              value={historyFilterHospitalId}
              onChange={(val) => setHistoryFilterHospitalId(val || 'all')}
              placeholder={`Semua Rumah Sakit (${savedRecaps.length})`}
              searchPlaceholder="Filter rumah sakit..."
              pageSize={10}
              options={[
                { value: 'all', label: `Semua Rumah Sakit (${savedRecaps.length})` },
                ...hospitals.map((h) => ({
                  value: h.id,
                  label: h.name,
                  badge: `${savedRecaps.filter((r) => r.hospital_id === h.id).length}`,
                })),
              ]}
            />
          </div>

          <p className="mt-2 text-xs text-slate-500">
            Centang beberapa periode (mis. <strong>10.26</strong> &amp; <strong>09.26</strong>) atau beberapa dokter di RS yang sama untuk digabung menjadi 1 PDF / Excel multi-halaman.
          </p>

          {selectedBatchIds.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 rounded-lg bg-blue-50 p-2.5">
              <button
                type="button"
                onClick={handleBatchPdf}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <FileDown className="h-3.5 w-3.5" />
                PDF Gabungan ({selectedBatchIds.length})
              </button>
              <button
                type="button"
                onClick={handleBatchExcel}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel ({selectedBatchIds.length})
              </button>
            </div>
          )}

          <div className="mt-3 max-h-[480px] space-y-2 overflow-y-auto pr-1">
            {filteredSavedRecaps.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                Belum ada rekap tersimpan untuk filter ini.
              </div>
            ) : (
              filteredSavedRecaps.map((recap) => {
                const hosp = hospitalById.get(recap.hospital_id);
                const checked = selectedBatchIds.includes(recap.id);
                return (
                  <div
                    key={recap.id}
                    className={`rounded-lg border p-3 transition ${
                      checked
                        ? 'border-blue-400 bg-blue-50/50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBatchId(recap.id)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-slate-900">
                            {recap.doctor_name}
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {recap.period_label}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {hosp?.name || 'RS'} · NIO: {recap.nio || '-'}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px]">
                          <span className="font-mono font-semibold text-slate-800">
                            TOTAL: {formatIdNumber(recap.total_value)}
                          </span>
                          <span className="font-mono font-semibold text-emerald-700">
                            BT: {formatIdNumber(recap.total_bt)}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onLoadSavedRecap(recap)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <FolderOpen className="h-3 w-3" />
                            Muat ke Editor
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSavedRecap(recap.id)}
                            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Hapus
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
