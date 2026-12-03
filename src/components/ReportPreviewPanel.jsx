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
  User,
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
  previewMode = 'single',
  onPreviewModeChange,
  currentPage,
  hasManualPdfEdits,
  onUpdatePdfPage,
  onResetPdfEdits,
  onSaveEditedPdfToHistory,
  onSaveAllHospitalRecaps,
  savingRecap,
  discountPct,
  hospitalSummary,
  hospital,
  periodLabel,
  showDoctorFooter = true,
  onToggleDoctorFooter,
  footerLeft = '',
  footerRight = '',
  savedRecaps,
  hospitals,
  onLoadSavedRecap,
  onDeleteSavedRecap,
}) {
  const [selectedBatchIds, setSelectedBatchIds] = useState([]);
  const [historyFilterHospitalId, setHistoryFilterHospitalId] = useState('all');
  const [showDoctorSubtitle, setShowDoctorSubtitle] = useState(false);
  const [includeHospitalSummary, setIncludeHospitalSummary] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const hospitalById = useMemo(
    () => new Map(hospitals.map((h) => [h.id, h])),
    [hospitals]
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

  const handleDownloadSinglePdf = () => {
    const safeNio = (currentPage.nio || currentPage.periodLabel || 'SANBE')
      .replace(/[\\/:*?"<>|]/g, '-')
      .trim();
    generateMonitorSalesPdf([{ ...currentPage, showDoctorSubtitle }], `${safeNio}.pdf`, {
      download: true,
    });
  };

  const handlePreviewSinglePdf = () => {
    generateMonitorSalesPdf([{ ...currentPage, showDoctorSubtitle }], 'preview.pdf', {
      download: false,
      openPreview: true,
    });
  };

  const handleDownloadSingleExcel = async () => {
    setExportingExcel(true);
    try {
      const safeName = (currentPage.nio || currentPage.periodLabel || 'SANBE')
        .replace(/[\\/:*?"<>|]/g, '-')
        .trim();
      await generateMonitorSalesExcel([currentPage], `${safeName}.xlsx`);
    } finally {
      setExportingExcel(false);
    }
  };

  const handleDownloadHospitalBundlePdf = (openOnly = false) => {
    if (!hospitalSummary?.doctorRecaps?.length) return;
    const safeName = `LAPORAN-${hospital?.name || 'RS'}-${periodLabel || ''}`
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .trim();
    generateHospitalBundlePdf(
      {
        hospitalName: hospital?.name || 'RUMAH SAKIT',
        reportTitle: hospital?.report_title || 'MONITOR SALES APOTEK',
        periodLabel,
        doctorRecaps: hospitalSummary.doctorRecaps,
        grandTotalValue: hospitalSummary.grandTotalValue,
        grandTotalBt: hospitalSummary.grandTotalBt,
        includeSummaryPage: includeHospitalSummary,
        includeDoctorPages: true,
        showDoctorSubtitle,
        showDoctorFooter,
        footerLeft,
        footerRight,
      },
      `${safeName}.pdf`,
      { download: !openOnly, openPreview: openOnly }
    );
  };

  const handleDownloadHospitalBundleExcel = async () => {
    if (!hospitalSummary?.doctorRecaps?.length) return;
    setExportingExcel(true);
    try {
      const safeName = `LAPORAN-${hospital?.name || 'RS'}-${periodLabel || ''}`
        .replace(/[\\/:*?"<>|\s]+/g, '-')
        .trim();
      await generateHospitalBundleExcel(
        {
          hospitalName: hospital?.name || 'RUMAH SAKIT',
          reportTitle: hospital?.report_title || 'MONITOR SALES APOTEK',
          periodLabel,
          doctorRecaps: hospitalSummary.doctorRecaps,
          hospitalItems: hospitalSummary.hospitalItems,
          grandTotalValue: hospitalSummary.grandTotalValue,
          grandTotalBt: hospitalSummary.grandTotalBt,
          includeSummarySheets: includeHospitalSummary,
          showDoctorFooter,
          footerLeft,
          footerRight,
        },
        `${safeName}.xlsx`
      );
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

  // Helper mutasi langsung pada halaman PDF Preview
  const visibleItems = currentPage.items || [];
  const hospDocRecaps = hospitalSummary?.doctorRecaps || [];

  const updateRowField = (rowIndex, field, rawVal) => {
    const nextItems = visibleItems.map((it, idx) => {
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
    onUpdatePdfPage({
      ...currentPage,
      items: nextItems,
      totalValue: nextTotal,
      totalBt: currentPage.manualBtOverride
        ? currentPage.totalBt
        : Math.round(nextTotal * (Number(discountPct || 0) / 100)),
    });
  };

  const handleAddPdfRow = () => {
    const nextItems = [
      ...visibleItems,
      {
        line_no: visibleItems.length + 1,
        sanbe_product_id: null,
        item_label: 'ITEM OBAT BARU',
        hna: 0,
        unit: 1,
        value: 0,
        is_discounted: true,
      },
    ];
    onUpdatePdfPage({
      ...currentPage,
      items: nextItems,
    });
  };

  const handleDeletePdfRow = (rowIndex) => {
    const nextItems = visibleItems
      .filter((_, idx) => idx !== rowIndex)
      .map((it, idx) => ({ ...it, line_no: idx + 1 }));
    const nextTotal = nextItems.reduce((s, x) => s + Number(x.value || 0), 0);
    onUpdatePdfPage({
      ...currentPage,
      items: nextItems,
      totalValue: nextTotal,
      totalBt: currentPage.manualBtOverride
        ? currentPage.totalBt
        : Math.round(nextTotal * (Number(discountPct || 0) / 100)),
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Kolom Kiri: Switcher & Editable Preview A4 */}
      <div className="space-y-4 xl:col-span-8">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => onPreviewModeChange('single')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                previewMode === 'single'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              Format PDF Per Dokter (003R 031)
            </button>
            <button
              type="button"
              onClick={() => onPreviewModeChange('hospital')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                previewMode === 'hospital'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Laporan Per Rumah Sakit ({hospDocRecaps.length} Dokter)
            </button>
          </div>

          {previewMode === 'single' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadSinglePdf}
                disabled={visibleItems.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
              >
                <FileDown className="h-4 w-4" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={handlePreviewSinglePdf}
                disabled={visibleItems.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <ExternalLink className="h-4 w-4" />
                Buka PDF
              </button>
              <button
                type="button"
                onClick={handleDownloadSingleExcel}
                disabled={visibleItems.length === 0 || exportingExcel}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                {exportingExcel ? 'Membuat Excel...' : 'Download Excel'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                disabled={visibleItems.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                Cetak
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadHospitalBundlePdf(false)}
                disabled={hospDocRecaps.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
              >
                <FileDown className="h-4 w-4" />
                Download PDF ({hospDocRecaps.length + (includeHospitalSummary ? 1 : 0)} Hal Pisah)
              </button>
              <button
                type="button"
                onClick={() => handleDownloadHospitalBundlePdf(true)}
                disabled={hospDocRecaps.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <ExternalLink className="h-4 w-4" />
                Buka PDF
              </button>
              <button
                type="button"
                onClick={handleDownloadHospitalBundleExcel}
                disabled={hospDocRecaps.length === 0 || exportingExcel}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                {exportingExcel
                  ? 'Membuat Excel...'
                  : `Download Excel (${hospDocRecaps.length + (includeHospitalSummary ? 2 : 0)} Sheet Pisah)`}
              </button>
              {onSaveAllHospitalRecaps && (
                <button
                  type="button"
                  onClick={onSaveAllHospitalRecaps}
                  disabled={savingRecap || hospDocRecaps.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {savingRecap ? 'Menyimpan...' : `Simpan Semua (${hospDocRecaps.length}) ke History`}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Opsi Tampilan & Status Edit Langsung PDF */}
        {previewMode === 'single' && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700">
                <Pencil className="h-3.5 w-3.5" />
                PDF Dapat Diedit Langsung (klik teks/angka di kertas preview)
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={currentPage.showDoctorFooter !== false}
                  onChange={(e) =>
                    onUpdatePdfPage({ ...currentPage, showDoctorFooter: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-600"
                />
                Nama Dokter di Footer PDF (Opsional)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showDoctorSubtitle}
                  onChange={(e) => setShowDoctorSubtitle(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Nama Dokter di Atas Tabel
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasManualPdfEdits && (
                <button
                  type="button"
                  onClick={onResetPdfEdits}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset ke Hasil Rekap
                </button>
              )}
              <button
                type="button"
                onClick={onSaveEditedPdfToHistory}
                disabled={savingRecap || visibleItems.length === 0}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <Save className="h-3 w-3 text-blue-600" />
                {savingRecap ? 'Menyimpan...' : 'Simpan ke Riwayat'}
              </button>
            </div>
          </div>
        )}

        {/* Preview Kertas A4 (Inline Editable!) */}
        {previewMode === 'single' ? (
          <div className="print-only-sheet relative mx-auto flex min-h-[820px] max-w-[780px] flex-col justify-between rounded-lg border border-slate-300 bg-white p-10 text-black shadow-md">
            <div>
              {/* Header Judul & NIO Editable */}
              <div className="text-center">
                <input
                  type="text"
                  value={currentPage.reportTitle || ''}
                  onChange={(e) =>
                    onUpdatePdfPage({
                      ...currentPage,
                      reportTitle: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded border border-transparent bg-transparent text-center text-[15px] font-bold uppercase tracking-wide text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                />
                <div className="mt-0.5 flex items-center justify-center gap-1 text-[14px] font-bold text-black">
                  <span>NIO :</span>
                  <input
                    type="text"
                    value={currentPage.nio || ''}
                    onChange={(e) =>
                      onUpdatePdfPage({ ...currentPage, nio: e.target.value })
                    }
                    className="w-72 rounded border border-transparent bg-transparent text-center text-[14px] font-bold text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                  />
                </div>
                {showDoctorSubtitle && currentPage.doctorName && (
                  <p className="mt-1 text-[12px] font-medium text-slate-700">
                    DOKTER : {String(currentPage.doctorName).toUpperCase()}
                  </p>
                )}
              </div>

              {/* Tabel PDF Editable */}
              <div className="mt-5">
                <table className="w-full border-collapse border border-black text-[13px] text-black">
                  <thead>
                    <tr>
                      <th
                        rowSpan={2}
                        className="w-[44px] border border-black px-2 py-1.5 text-center font-bold"
                      >
                        NO
                      </th>
                      <th
                        rowSpan={2}
                        className="border border-black px-3 py-1.5 text-center font-bold"
                      >
                        ITEM
                      </th>
                      <th
                        rowSpan={2}
                        className="w-[115px] border border-black px-3 py-1.5 text-center font-bold"
                      >
                        HNA
                      </th>
                      <th
                        colSpan={2}
                        className="border border-black px-2 py-1 text-center font-bold"
                      >
                        <input
                          type="text"
                          value={currentPage.periodLabel || ''}
                          onChange={(e) =>
                            onUpdatePdfPage({ ...currentPage, periodLabel: e.target.value })
                          }
                          className="w-24 rounded border border-transparent bg-transparent text-center font-bold text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                        />
                      </th>
                    </tr>
                    <tr>
                      <th className="w-[80px] border border-black px-2 py-1 text-center font-bold">
                        UNIT
                      </th>
                      <th className="w-[145px] border border-black px-3 py-1 text-center font-bold">
                        VALUE
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="border border-black px-4 py-8 text-center text-slate-400"
                        >
                          Belum ada item rekap. Klik <strong>+ Tambah Baris</strong> di bawah atau paste data di Tab 1.
                        </td>
                      </tr>
                    ) : (
                      visibleItems.map((it, idx) => (
                        <tr key={`pdf-row-${idx}`} className="group">
                          <td className="border border-black px-2 py-1 text-center">
                            {idx + 1}
                          </td>
                          <td className="border border-black px-1.5 py-0.5 text-left">
                            <input
                              type="text"
                              value={it.item_label || ''}
                              onChange={(e) =>
                                updateRowField(idx, 'item_label', e.target.value)
                              }
                              className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 uppercase text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                            />
                          </td>
                          <td className="border border-black px-1.5 py-0.5 text-right tabular-nums">
                            <input
                              type="number"
                              value={it.hna}
                              onChange={(e) => updateRowField(idx, 'hna', e.target.value)}
                              className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right tabular-nums text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                            />
                          </td>
                          <td className="border border-black px-1.5 py-0.5 text-right tabular-nums">
                            <input
                              type="number"
                              step="any"
                              value={it.unit}
                              onChange={(e) => updateRowField(idx, 'unit', e.target.value)}
                              className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right tabular-nums text-black hover:border-blue-300 focus:border-blue-500 focus:bg-blue-50/40 focus:outline-none"
                            />
                          </td>
                          <td className="relative border border-black px-2.5 py-1 text-right tabular-nums">
                            <span>{formatIdNumber(it.value)}</span>
                            <button
                              type="button"
                              onClick={() => handleDeletePdfRow(idx)}
                              title="Hapus baris ini dari PDF"
                              className="no-print absolute -right-7 top-1 hidden rounded bg-rose-50 p-1 text-rose-600 shadow-sm hover:bg-rose-100 group-hover:inline-flex"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                    <tr>
                      <td
                        colSpan={4}
                        className="border border-black px-3 py-1.5 text-center font-bold"
                      >
                        TOTAL
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-right font-bold tabular-nums">
                        {formatIdNumber(currentPage.totalValue)}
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
                          value={currentPage.totalBt}
                          onChange={(e) =>
                            onUpdatePdfPage({
                              ...currentPage,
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
                    onClick={handleAddPdfRow}
                    className="inline-flex items-center gap-1 rounded-md border border-dashed border-blue-300 bg-blue-50/60 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <Plus className="h-3 w-3" />
                    Tambah Baris di PDF
                  </button>
                </div>
              </div>

              {(currentPage.footerLeft || currentPage.footerRight) && (
                <div className="mt-5 flex items-center justify-between text-[13px] font-medium text-black">
                  <input
                    type="text"
                    value={currentPage.footerLeft || ''}
                    onChange={(e) =>
                      onUpdatePdfPage({ ...currentPage, footerLeft: e.target.value })
                    }
                    className="w-48 rounded border border-transparent bg-transparent hover:border-blue-300 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={currentPage.footerRight || ''}
                    onChange={(e) =>
                      onUpdatePdfPage({ ...currentPage, footerRight: e.target.value })
                    }
                    className="w-48 rounded border border-transparent bg-transparent text-right hover:border-blue-300 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Footer Bawah Halaman PDF: Nama Dokter Opsional */}
            {currentPage.showDoctorFooter !== false && (
              <div className="mt-12 border-t border-dashed border-slate-200 pt-2 text-[11.5px] italic text-slate-600">
                <div className="flex items-center gap-1">
                  <span>Dokter :</span>
                  <input
                    type="text"
                    value={currentPage.doctorFooterText ?? currentPage.doctorName ?? ''}
                    onChange={(e) =>
                      onUpdatePdfPage({
                        ...currentPage,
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
        ) : (
          /* Preview Multi-Dokter Rumah Sakit: Per Rekap Pisah Halaman PDF & Sheet Excel */
          <div className="space-y-6">
            <div className="no-print flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
              <span className="font-semibold text-blue-700">
                Mode Banyak Dokter: 1 Dokter = 1 Halaman PDF &amp; 1 Sheet Excel Terpisah
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={includeHospitalSummary}
                  onChange={(e) => setIncludeHospitalSummary(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Sertakan Halaman/Sheet Ringkasan RS
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showDoctorFooter}
                  onChange={(e) => onToggleDoctorFooter && onToggleDoctorFooter(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Nama Dokter di Footer PDF
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showDoctorSubtitle}
                  onChange={(e) => setShowDoctorSubtitle(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Nama Dokter di Atas Tabel
              </label>
            </div>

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
                    {hospDocRecaps.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="border border-black px-4 py-8 text-center text-slate-400"
                        >
                          Belum ada dokter terekap untuk rumah sakit ini. Paste data dari Excel RS pada tab 1.
                        </td>
                      </tr>
                    ) : (
                      hospDocRecaps.map((d, idx) => (
                        <tr key={d.key}>
                          <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                          <td className="border border-black px-2.5 py-1 text-left">
                            {d.doctor_name}
                          </td>
                          <td className="border border-black px-2.5 py-1 text-left font-mono text-[11px]">
                            {d.nio || '-'}
                          </td>
                          <td className="border border-black px-2 py-1 text-center">
                            {d.items.length}
                          </td>
                          <td className="border border-black px-2.5 py-1 text-right tabular-nums">
                            {formatIdNumber(d.totalValue)}
                          </td>
                          <td className="border border-black px-2.5 py-1 text-right tabular-nums">
                            {formatIdNumber(d.totalBt)}
                          </td>
                        </tr>
                      ))
                    )}
                    <tr>
                      <td
                        colSpan={4}
                        className="border border-black px-3 py-1.5 text-center font-bold"
                      >
                        TOTAL RUMAH SAKIT
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-right font-bold tabular-nums">
                        {formatIdNumber(hospitalSummary?.grandTotalValue || 0)}
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-right font-bold tabular-nums">
                        {formatIdNumber(hospitalSummary?.grandTotalBt || 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {hospDocRecaps.map((d, docIdx) => (
              <div
                key={d.key}
                className="print-only-sheet mx-auto max-w-[780px] rounded-lg border border-slate-300 bg-white p-10 text-black shadow-md"
              >
                <div className="no-print mb-3 flex items-center justify-between border-b border-dashed border-slate-200 pb-2 text-[11px] font-semibold text-blue-700">
                  <span>Halaman PDF {docIdx + (includeHospitalSummary ? 2 : 1)} / Sheet {docIdx + (includeHospitalSummary ? 3 : 1)}</span>
                  <span className="text-slate-500">{d.doctor_name}</span>
                </div>
                <div className="text-center">
                  <h2 className="text-[14px] font-bold tracking-wide text-black">
                    {String(hospital?.report_title || 'MONITOR SALES APOTEK').toUpperCase()}
                  </h2>
                  <p className="mt-0.5 text-[13px] font-bold text-black">
                    NIO : {d.nio || '-'}
                  </p>
                  {showDoctorSubtitle && d.doctor_name && (
                    <p className="mt-0.5 text-[12px] font-medium text-black">
                      DOKTER : {String(d.doctor_name).toUpperCase()}
                    </p>
                  )}
                </div>

                <div className="mt-5">
                  <table className="w-full border-collapse border border-black text-[12px] text-black">
                    <thead>
                      <tr>
                        <th rowSpan={2} className="w-[42px] border border-black px-2 py-1 text-center font-bold">
                          NO
                        </th>
                        <th rowSpan={2} className="border border-black px-2.5 py-1 text-center font-bold">
                          ITEM
                        </th>
                        <th rowSpan={2} className="w-[95px] border border-black px-2.5 py-1 text-center font-bold">
                          HNA
                        </th>
                        <th colSpan={2} className="border border-black px-2 py-1 text-center font-bold">
                          {periodLabel || ''}
                        </th>
                      </tr>
                      <tr>
                        <th className="w-[65px] border border-black px-2 py-1 text-center font-bold">
                          UNIT
                        </th>
                        <th className="w-[115px] border border-black px-2.5 py-1 text-center font-bold">
                          VALUE
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.items.map((it, idx) => (
                        <tr key={`${d.key}-${idx}`}>
                          <td className="border border-black px-2 py-1 text-center">
                            {it.line_no ?? idx + 1}
                          </td>
                          <td className="border border-black px-2.5 py-1 text-left">
                            {String(it.item_label || '').toUpperCase()}
                          </td>
                          <td className="border border-black px-2.5 py-1 text-right tabular-nums">
                            {formatIdNumber(it.hna)}
                          </td>
                          <td className="border border-black px-2 py-1 text-right tabular-nums">
                            {formatIdNumber(it.unit, Number.isInteger(Number(it.unit)) ? 0 : 2)}
                          </td>
                          <td className="border border-black px-2.5 py-1 text-right tabular-nums">
                            {formatIdNumber(it.value)}
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <td colSpan={4} className="border border-black px-3 py-1.5 text-center font-bold">
                          TOTAL
                        </td>
                        <td className="border border-black px-2.5 py-1.5 text-right font-bold tabular-nums">
                          {formatIdNumber(d.totalValue)}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-black px-3 py-1.5 text-center font-bold">
                          TOTAL BT
                        </td>
                        <td className="border border-black px-2.5 py-1.5 text-right font-bold tabular-nums">
                          {formatIdNumber(d.totalBt)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {(footerLeft || footerRight) && (
                  <div className="mt-4 flex items-center justify-between text-[12px] font-medium text-black">
                    <span>{footerLeft}</span>
                    <span>{footerRight}</span>
                  </div>
                )}

                {showDoctorFooter && d.doctor_name && (
                  <div className="mt-8 border-t border-dashed border-slate-200 pt-2 text-[11px] italic text-slate-600">
                    Dokter : {d.doctor_name}
                  </div>
                )}
              </div>
            ))}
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
