import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Square,
  Tag,
  Save,
  ArrowRight,
  Info,
  Building2,
  User,
} from 'lucide-react';
import { formatIdNumber } from '../lib/pasteParser.js';
import { calculateRecapTotals } from '../lib/recapEngine.js';
import SearchableSelect from './SearchableSelect.jsx';

export default function DiscountRecapPanel({
  hospitalSummary,
  activeDoctorKey,
  onSelectDoctorKey,
  onDoctorItemsChange,
  discountPct,
  onDiscountPctChange,
  useShortPdfName,
  onToggleShortPdfName,
  hospital,
  periodLabel,
  footerLeft,
  footerRight,
  onFooterLeftChange,
  onFooterRightChange,
  onSaveAllHospitalRecaps,
  savingRecap,
  onGoToPreview,
}) {
  const doctorRecaps = useMemo(
    () => hospitalSummary?.doctorRecaps || [],
    [hospitalSummary]
  );

  // Tentukan dokter yang sedang diedit checklist diskonnya (default dokter pertama jika ada)
  const selectedRecap = useMemo(() => {
    if (doctorRecaps.length === 0) return null;
    if (activeDoctorKey) {
      const found = doctorRecaps.find(
        (d) => d.key === activeDoctorKey || d.canonicalKey === activeDoctorKey
      );
      if (found) return found;
    }
    return doctorRecaps[0];
  }, [doctorRecaps, activeDoctorKey]);

  const [showAllTable, setShowAllTable] = useState(true);

  if (doctorRecaps.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <Info className="mx-auto h-10 w-10 text-slate-400" />
        <h3 className="mt-3 text-sm font-semibold text-slate-800">
          Belum Ada Obat SANBE yang Terekap untuk {hospital?.name || 'Rumah Sakit'}
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Silakan tempel data dari Excel atau upload file Excel pada langkah <strong>1. Input Data Penjualan</strong>. Anda dapat memasukkan banyak dokter sekaligus dalam satu rumah sakit.
        </p>
      </div>
    );
  }

  const activeItems = selectedRecap?.rawItems || selectedRecap?.items || [];
  const activeTotals = calculateRecapTotals(activeItems, discountPct);

  const toggleItemField = (pid, field) => {
    if (!selectedRecap) return;
    onDoctorItemsChange(
      selectedRecap.canonicalKey || selectedRecap.key,
      activeItems.map((it) =>
        it.sanbe_product_id === pid ? { ...it, [field]: !it[field] } : it
      )
    );
  };

  const updateItemNumber = (pid, field, rawVal) => {
    if (!selectedRecap) return;
    const val = Number(rawVal) || 0;
    onDoctorItemsChange(
      selectedRecap.canonicalKey || selectedRecap.key,
      activeItems.map((it) => {
        if (it.sanbe_product_id !== pid) return it;
        const next = { ...it, [field]: val };
        next.value = Math.round(Number(next.unit || 0) * Number(next.hna || 0));
        return next;
      })
    );
  };

  const updateItemLabel = (pid, val) => {
    if (!selectedRecap) return;
    onDoctorItemsChange(
      selectedRecap.canonicalKey || selectedRecap.key,
      activeItems.map((it) =>
        it.sanbe_product_id === pid ? { ...it, item_label: val } : it
      )
    );
  };

  const selectAllDiscounts = () => {
    if (!selectedRecap) return;
    onDoctorItemsChange(
      selectedRecap.canonicalKey || selectedRecap.key,
      activeItems.map((it) => ({ ...it, is_discounted: true }))
    );
  };

  const selectByHospitalRule = () => {
    if (!selectedRecap) return;
    onDoctorItemsChange(
      selectedRecap.canonicalKey || selectedRecap.key,
      activeItems.map((it) => ({
        ...it,
        is_discounted: it.discount_rule ? Number(it.discount_rule.user_pct) > 0 : false,
      }))
    );
  };

  const clearAllDiscounts = () => {
    if (!selectedRecap) return;
    onDoctorItemsChange(
      selectedRecap.canonicalKey || selectedRecap.key,
      activeItems.map((it) => ({ ...it, is_discounted: false }))
    );
  };

  return (
    <div className="space-y-4">
      {/* Banner Ringkasan RS & % BT */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-blue-600 p-2 text-white shadow-sm">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Rekap Pemakaian Obat RS: {hospital?.name} ({doctorRecaps.length} Dokter · Periode {periodLabel})
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Setiap dokter di rumah sakit ini terekap otomatis dengan NIO masing-masing. Klik <strong>Atur Diskon</strong> pada dokter di bawah bila ingin menyesuaikan item BT per dokter.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs">
            <span className="font-semibold text-slate-600">% Diskon BT:</span>
            <input
              type="number"
              step="0.25"
              min="0"
              max="100"
              value={discountPct}
              onChange={(e) => onDiscountPctChange(Number(e.target.value))}
              className="w-16 font-bold text-slate-900 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onSaveAllHospitalRecaps}
            disabled={savingRecap}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <Save className="h-4 w-4 text-blue-600" />
            {savingRecap
              ? 'Menyimpan...'
              : `Simpan Semua (${doctorRecaps.length}) ke Riwayat`}
          </button>

          <button
            type="button"
            onClick={onGoToPreview}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            Pratinjau &amp; Cetak PDF / Excel
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabel Semua Dokter di Rumah Sakit (Multi-Dokter Overview) */}
      {doctorRecaps.length > 1 && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
            <span className="text-xs font-bold text-slate-800">
              Daftar Dokter Terekap ({doctorRecaps.length} Dokter · Total RS Rp{' '}
              {formatIdNumber(hospitalSummary?.grandTotalValue || 0)} · Total BT Rp{' '}
              {formatIdNumber(hospitalSummary?.grandTotalBt || 0)})
            </span>
            <button
              type="button"
              onClick={() => setShowAllTable((v) => !v)}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              {showAllTable ? 'Sembunyikan Tabel Ringkas' : 'Tampilkan Tabel Ringkas'}
            </button>
          </div>

          {showAllTable && (
            <div className="max-h-[280px] overflow-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="sticky top-0 bg-slate-100 text-slate-700">
                  <tr>
                    <th className="px-3 py-2 text-center font-semibold">No</th>
                    <th className="px-3 py-2 text-left font-semibold">Nama Dokter</th>
                    <th className="px-3 py-2 text-center font-semibold">Status RS</th>
                    <th className="px-3 py-2 text-left font-semibold">NIO Otomatis</th>
                    <th className="px-3 py-2 text-center font-semibold">Item</th>
                    <th className="px-3 py-2 text-right font-semibold">TOTAL (Rp)</th>
                    <th className="px-3 py-2 text-right font-semibold">TOTAL BT ({discountPct}%)</th>
                    <th className="px-3 py-2 text-center font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doctorRecaps.map((d, idx) => {
                    const isSelected = selectedRecap?.key === d.key;
                    return (
                      <tr
                        key={d.key}
                        className={
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }
                      >
                        <td className="px-3 py-2 text-center text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {d.doctor_name}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {d.doctor_status === 'mapped_to_hospital' ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                              Terdaftar RS
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                              Belum Terdaftar
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-700">
                          {d.nio || '-'}
                        </td>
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
                            onClick={() => onSelectDoctorKey(d.canonicalKey || d.key)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                              isSelected
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                            }`}
                          >
                            {isSelected ? 'Sedang Diedit' : 'Atur Diskon'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Detail Checklist Diskon & Pengaturan untuk Dokter Terpilih */}
      {selectedRecap && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-blue-600" />
                <span className="text-xs font-bold uppercase text-slate-600">
                  Ceklist Diskon Dokter:
                </span>
              </div>
              {doctorRecaps.length > 1 ? (
                <SearchableSelect
                  className="w-72"
                  compact={true}
                  value={selectedRecap.canonicalKey || selectedRecap.key}
                  onChange={(val) => onSelectDoctorKey(val)}
                  searchPlaceholder="Cari dokter untuk atur diskon..."
                  pageSize={15}
                  options={doctorRecaps.map((d) => ({
                    value: d.canonicalKey || d.key,
                    label: d.doctor_name,
                    sublabel: d.nio,
                    badge: `${d.items.length} item`,
                  }))}
                />
              ) : (
                <span className="text-sm font-bold text-slate-900">
                  {selectedRecap.doctor_name}{' '}
                  <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                    NIO: {selectedRecap.nio}
                  </span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAllDiscounts}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                Centang Semua ({activeItems.length})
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
                    label: 'Nama Lengkap Daftar Harga (AMOXSAN PAED DROPS)',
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
                placeholder="Mis. RYLG BF1 661"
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
                placeholder="Mis. MCBR BF1 SA"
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
                  <th className="px-3 py-2.5 text-left font-semibold">Sumber Item RS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeItems.map((it, idx) => (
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
                      <td className="px-3 py-2 text-[11px] text-slate-500">
                        {(it.source_items || []).join(', ')}
                      </td>
                    </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 px-4 py-2.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">
                  TOTAL DOKTER ({activeTotals.visibleCount} Item)
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">
                  {formatIdNumber(activeTotals.totalValue)}
                </div>
              </div>

              <div className="rounded-lg bg-emerald-50 px-4 py-2.5">
                <div className="text-[11px] font-medium uppercase text-emerald-700">
                  TOTAL BT DOKTER ({discountPct}%)
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-emerald-900">
                  {formatIdNumber(activeTotals.totalBt)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onGoToPreview}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              Pratinjau Semua &amp; Cetak PDF / Excel
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
