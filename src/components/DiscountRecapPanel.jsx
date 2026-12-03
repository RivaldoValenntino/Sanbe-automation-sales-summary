import React, { useState } from 'react';
import {
  CheckSquare,
  Square,
  Tag,
  Save,
  ArrowRight,
  Info,
  CheckCircle2,
  Building2,
  User,
} from 'lucide-react';
import { formatIdNumber } from '../lib/pasteParser.js';
import { calculateRecapTotals } from '../lib/recapEngine.js';
import SearchableSelect from './SearchableSelect.jsx';

export default function DiscountRecapPanel({
  recapItems,
  onRecapItemsChange,
  hospitalSummary,
  discountPct,
  onDiscountPctChange,
  useShortPdfName,
  onToggleShortPdfName,
  hospital,
  doctorName,
  periodLabel,
  footerLeft,
  footerRight,
  onFooterLeftChange,
  onFooterRightChange,
  onSelectDoctorForDetail,
  onSaveRecap,
  onSaveAllHospitalRecaps,
  savingRecap,
  onGoToPreview,
}) {
  const [subMode, setSubMode] = useState('single'); // single | hospital_all
  const totals = calculateRecapTotals(recapItems, discountPct);

  const toggleItemField = (pid, field) => {
    onRecapItemsChange(
      recapItems.map((it) =>
        it.sanbe_product_id === pid ? { ...it, [field]: !it[field] } : it
      )
    );
  };

  const updateItemNumber = (pid, field, rawVal) => {
    const val = Number(rawVal) || 0;
    onRecapItemsChange(
      recapItems.map((it) => {
        if (it.sanbe_product_id !== pid) return it;
        const next = { ...it, [field]: val };
        next.value = Math.round(Number(next.unit || 0) * Number(next.hna || 0));
        return next;
      })
    );
  };

  const updateItemLabel = (pid, val) => {
    onRecapItemsChange(
      recapItems.map((it) =>
        it.sanbe_product_id === pid ? { ...it, item_label: val } : it
      )
    );
  };

  const selectAllDiscounts = () => {
    onRecapItemsChange(recapItems.map((it) => ({ ...it, is_discounted: true })));
  };

  const selectByHospitalRule = () => {
    onRecapItemsChange(
      recapItems.map((it) => ({
        ...it,
        is_discounted: it.discount_rule ? Number(it.discount_rule.user_pct) > 0 : false,
      }))
    );
  };

  const clearAllDiscounts = () => {
    onRecapItemsChange(recapItems.map((it) => ({ ...it, is_discounted: false })));
  };

  const hasHospitalSummary = (hospitalSummary?.doctorRecaps?.length || 0) > 0;

  if (recapItems.length === 0 && !hasHospitalSummary) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <Info className="mx-auto h-10 w-10 text-slate-400" />
        <h3 className="mt-3 text-sm font-semibold text-slate-800">
          Belum Ada Obat SANBE yang Terekap
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Silakan paste data penjualan dari Excel pada tab <strong>1. Paste Excel (Handsontable)</strong> dan pastikan obat SANBE sudah dipetakan untuk <strong>{hospital?.name}</strong>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Switcher Mode: Per Dokter vs Semua Dokter di Rumah Sakit */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setSubMode('single')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              subMode === 'single'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Detail Dokter Terpilih ({recapItems.length} item)
          </button>
          <button
            type="button"
            onClick={() => setSubMode('hospital_all')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              subMode === 'hospital_all'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Rekap Seluruh Dokter di {hospital?.name} ({hospitalSummary?.doctorRecaps?.length || 0} dokter)
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-slate-600">% Diskon BT:</span>
          <input
            type="number"
            step="0.25"
            min="0"
            max="100"
            value={discountPct}
            onChange={(e) => onDiscountPctChange(Number(e.target.value))}
            className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-900"
          />
        </div>
      </div>

      {subMode === 'hospital_all' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Rekap Pemakaian Obat Per Dokter — {hospital?.name} (Periode {periodLabel})
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Menampilkan ringkasan seluruh dokter di rumah sakit ini dari data Handsontable saat ini. Klik <strong>Pilih Dokter</strong> untuk mengedit pilihan diskon spesifik per dokter, atau simpan &amp; cetak seluruh dokter sekaligus.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onSaveAllHospitalRecaps}
                disabled={savingRecap || !hasHospitalSummary}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <Save className="h-4 w-4 text-blue-600" />
                {savingRecap
                  ? 'Menyimpan...'
                  : `Simpan Semua (${hospitalSummary?.doctorRecaps?.length || 0} Dokter)`}
              </button>
              <button
                type="button"
                onClick={() => onGoToPreview('hospital')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Preview &amp; Generate PDF RS
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-3 py-2.5 text-center font-semibold">No</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Nama Dokter</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Mapping RS</th>
                  <th className="px-3 py-2.5 text-left font-semibold">NIO</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Jml Item SANBE</th>
                  <th className="px-3 py-2.5 text-right font-semibold">TOTAL (Rp)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">TOTAL BT ({discountPct}%)</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(hospitalSummary?.doctorRecaps || []).map((d, idx) => (
                  <tr key={d.key} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-center text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900">{d.doctor_name}</td>
                    <td className="px-3 py-2 text-center">
                      {d.doctor_status === 'mapped_to_hospital' ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          Terdaftar RS
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                          Belum Mapping RS
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-600">{d.nio || '-'}</td>
                    <td className="px-3 py-2 text-center font-semibold">{d.items.length}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                      {formatIdNumber(d.totalValue)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                      {formatIdNumber(d.totalBt)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDoctorForDetail(d);
                          setSubMode('single');
                        }}
                        className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Edit / Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 font-bold text-slate-900">
                <tr>
                  <td colSpan={5} className="px-3 py-2.5 text-center">
                    TOTAL GABUNGAN {hospital?.name}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {formatIdNumber(hospitalSummary?.grandTotalValue || 0)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-emerald-700">
                    {formatIdNumber(hospitalSummary?.grandTotalBt || 0)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Mode Detail 1 Dokter */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Pilih Obat Diskon (REKAP DISCOUNT BF1-1 — {hospital?.name} · {doctorName || 'Dokter'})
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Centang obat yang mendapat potongan BT. Nilai <strong>HNA</strong> paten diambil dari Master Harga 2 Feb 2026 (Sheet2), dan <strong>TOTAL BT</strong> = % BT × total VALUE obat yang dicentang.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAllDiscounts}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                Centang Semua ({recapItems.length})
              </button>
              <button
                type="button"
                onClick={selectByHospitalRule}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Tag className="h-3.5 w-3.5" />
                Sesuai List Diskon RS
              </button>
              <button
                type="button"
                onClick={clearAllDiscounts}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Square className="h-3.5 w-3.5" />
                Kosongkan
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Format Nama Obat di PDF
              </label>
              <SearchableSelect
                className="mt-1"
                value={useShortPdfName ? 'short' : 'full'}
                onChange={(val) => onToggleShortPdfName(val === 'short')}
                searchPlaceholder="Cari format nama..."
                pageSize={10}
                options={[
                  {
                    value: 'short',
                    label: 'Nama Ringkas PDF (AMOXSAN DROP, SPORETIK 200)',
                  },
                  {
                    value: 'full',
                    label: 'Nama Master Lengkap (AMOXSAN PAED DROPS)',
                  },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Catatan Kiri Bawah PDF (Opsional)
              </label>
              <input
                type="text"
                value={footerLeft}
                onChange={(e) => onFooterLeftChange(e.target.value)}
                placeholder="Mis. RYLG BF1 661 (kosongkan jika tidak perlu)"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Catatan Kanan Bawah PDF (Opsional)
              </label>
              <input
                type="text"
                value={footerRight}
                onChange={(e) => onFooterRightChange(e.target.value)}
                placeholder="Mis. MCBR BF1 SA (kosongkan jika tidak perlu)"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-3 py-2.5 text-center font-semibold">Tampil</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Diskon BT</th>
                  <th className="px-3 py-2.5 text-center font-semibold">NO</th>
                  <th className="px-3 py-2.5 text-left font-semibold">ITEM (Dapat Diedit)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">HNA (Rp)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">UNIT ({periodLabel})</th>
                  <th className="px-3 py-2.5 text-right font-semibold">VALUE (Rp)</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Info REKAP DISCOUNT RS</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Sumber Item RS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recapItems.map((it, idx) => {
                  const rule = it.discount_rule;
                  return (
                    <tr
                      key={it.sanbe_product_id}
                      className={
                        it.is_included === false
                          ? 'bg-slate-50 opacity-50'
                          : it.is_discounted
                          ? 'bg-emerald-50/30 hover:bg-emerald-50/50'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={it.is_included !== false}
                          onChange={() => toggleItemField(it.sanbe_product_id, 'is_included')}
                          className="h-4 w-4 rounded border-slate-300 text-slate-700"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(it.is_discounted)}
                          disabled={it.is_included === false}
                          onChange={() => toggleItemField(it.sanbe_product_id, 'is_discounted')}
                          className="h-4 w-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                        />
                      </td>
                      <td className="px-3 py-2 text-center font-medium text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={it.item_label}
                          onChange={(e) => updateItemLabel(it.sanbe_product_id, e.target.value)}
                          className="w-full min-w-[160px] rounded border border-transparent bg-transparent px-1.5 py-0.5 font-semibold text-slate-900 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        <input
                          type="number"
                          value={it.hna}
                          onChange={(e) =>
                            updateItemNumber(it.sanbe_product_id, 'hna', e.target.value)
                          }
                          className="w-24 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-right text-slate-800 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        <input
                          type="number"
                          step="any"
                          value={it.unit}
                          onChange={(e) =>
                            updateItemNumber(it.sanbe_product_id, 'unit', e.target.value)
                          }
                          className="w-20 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-right font-semibold text-slate-900 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                        {formatIdNumber(it.value)}
                      </td>
                      <td className="px-3 py-2">
                        {rule ? (
                          <div className="inline-flex flex-wrap items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            <span>
                              ON {rule.disc_on_pct}% · R4 {rule.r4_pct}% · USER {rule.user_pct}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Tidak terdaftar di REKAP DISCOUNT RS ini
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-500">
                        {(it.source_items || []).join(', ')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg bg-slate-50 px-4 py-2.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">
                  TOTAL ({totals.visibleCount} Item)
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">
                  {formatIdNumber(totals.totalValue)}
                </div>
              </div>

              <div className="rounded-lg bg-blue-50 px-4 py-2.5">
                <div className="text-[11px] font-medium uppercase text-blue-700">
                  Dasar Diskon ({totals.discountedCount} Item Dicentang)
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-blue-900">
                  {formatIdNumber(totals.discountedBase)}
                </div>
              </div>

              <div className="rounded-lg bg-emerald-50 px-4 py-2.5">
                <div className="text-[11px] font-medium uppercase text-emerald-700">
                  TOTAL BT ({discountPct}%)
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-emerald-900">
                  {formatIdNumber(totals.totalBt)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onSaveRecap}
                disabled={savingRecap}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Save className="h-4 w-4 text-blue-600" />
                {savingRecap ? 'Menyimpan...' : `Simpan Rekap (${doctorName || 'Dokter'} - ${periodLabel})`}
              </button>
              <button
                type="button"
                onClick={() => onGoToPreview('single')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
              >
                Preview &amp; Generate PDF / Excel
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
