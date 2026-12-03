import React, { useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Trash2,
  Search,
  Save,
  Pencil,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { formatIdNumber, normalizeName } from '../lib/pasteParser.js';
import SearchableSelect from './SearchableSelect.jsx';
import CrudModal from './CrudModal.jsx';

export default function DiscountMasterManager({
  hospitals,
  selectedHospitalId,
  onSelectHospitalId,
  discounts,
  products,
  onSaveHospital,
  onSaveDiscount,
  onDeleteDiscount,
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  // Modal Tambah / Edit Rumah Sakit
  const [hospModalOpen, setHospModalOpen] = useState(false);
  const [hospForm, setHospForm] = useState({
    id: null,
    name: '',
    report_title: '',
    nio_hospital_code: '003R',
    default_team_code: 'BF1',
    default_user_discount_pct: 10,
  });

  // Modal Tambah / Edit Diskon Obat
  const [discModalOpen, setDiscModalOpen] = useState(false);
  const [discForm, setDiscForm] = useState({
    id: null,
    hospital_id: '',
    sanbe_product_id: '',
    discount_item_name: '',
    disc_on_pct: 0,
    r4_pct: 0,
    user_pct: 10,
    bo_pct: 0,
    tanggal_acc: '',
  });
  const [saving, setSaving] = useState(false);

  const selectedHospital = hospitals.find((h) => h.id === selectedHospitalId);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const productOptions = useMemo(
    () =>
      products.map((p) => ({
        value: String(p.id),
        label: p.nama_obat,
        sublabel: p.kemasan || '',
        badge: `Rp ${formatIdNumber(p.hna)}`,
      })),
    [products]
  );

  const hospitalDiscounts = useMemo(() => {
    const q = normalizeName(search);
    return discounts
      .filter((d) => d.hospital_id === selectedHospitalId)
      .filter((d) => !q || normalizeName(d.discount_item_name).includes(q));
  }, [discounts, selectedHospitalId, search]);

  const totalPages = Math.max(1, Math.ceil(hospitalDiscounts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedDiscounts = hospitalDiscounts.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openNewHospitalModal = () => {
    setHospForm({
      id: null,
      name: '',
      report_title: '',
      nio_hospital_code: '003R',
      default_team_code: 'BF1',
      default_user_discount_pct: 10,
    });
    setHospModalOpen(true);
  };

  const openEditHospitalModal = () => {
    if (!selectedHospital) return;
    setHospForm({
      id: selectedHospital.id,
      code: selectedHospital.code,
      name: selectedHospital.name || '',
      report_title: selectedHospital.report_title || '',
      nio_hospital_code: selectedHospital.nio_hospital_code || '003R',
      default_team_code: selectedHospital.default_team_code || 'BF1',
      default_user_discount_pct: Number(selectedHospital.default_user_discount_pct ?? 10),
    });
    setHospModalOpen(true);
  };

  const handleSaveHospitalModal = async (e) => {
    e.preventDefault();
    if (!hospForm.name.trim()) return;
    setSaving(true);
    try {
      const upperName = hospForm.name.trim().toUpperCase();
      const saved = await onSaveHospital({
        ...(hospForm.id ? selectedHospital : {}),
        id: hospForm.id || undefined,
        name: upperName,
        report_title: hospForm.report_title.trim() || `MONITOR SALES APOTEK ${upperName}`,
        nio_hospital_code: hospForm.nio_hospital_code.trim().toUpperCase() || '003R',
        default_team_code: hospForm.default_team_code.trim().toUpperCase() || 'BF1',
        default_user_discount_pct: Number(hospForm.default_user_discount_pct || 10),
        default_nio_prefix: `${hospForm.nio_hospital_code.trim().toUpperCase() || '003R'} 001/${hospForm.default_team_code.trim().toUpperCase() || 'BF1'}/A/10`,
      });
      if (!hospForm.id && saved?.id) {
        onSelectHospitalId(saved.id);
      }
      setHospModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openNewDiscountModal = () => {
    setDiscForm({
      id: null,
      hospital_id: selectedHospitalId,
      sanbe_product_id: '',
      discount_item_name: '',
      disc_on_pct: 0,
      r4_pct: 0,
      user_pct: Number(selectedHospital?.default_user_discount_pct ?? 10),
      bo_pct: 0,
      tanggal_acc: '',
    });
    setDiscModalOpen(true);
  };

  const openEditDiscountModal = (d) => {
    setDiscForm({
      id: d.id,
      hospital_id: d.hospital_id,
      sanbe_product_id: d.sanbe_product_id ? String(d.sanbe_product_id) : '',
      discount_item_name: d.discount_item_name || '',
      disc_on_pct: Number(d.disc_on_pct ?? 0),
      r4_pct: Number(d.r4_pct ?? 0),
      user_pct: Number(d.user_pct ?? 0),
      bo_pct: Number(d.bo_pct ?? 0),
      tanggal_acc: d.tanggal_acc || '',
    });
    setDiscModalOpen(true);
  };

  const handleSaveDiscountModal = async (e) => {
    e.preventDefault();
    if (!discForm.discount_item_name.trim() || !selectedHospitalId) return;
    setSaving(true);
    try {
      await onSaveDiscount({
        id: discForm.id || undefined,
        hospital_id: discForm.hospital_id || selectedHospitalId,
        sanbe_product_id: discForm.sanbe_product_id ? Number(discForm.sanbe_product_id) : null,
        discount_item_name: discForm.discount_item_name.trim(),
        disc_on_pct: Number(discForm.disc_on_pct || 0),
        r4_pct: Number(discForm.r4_pct || 0),
        user_pct: Number(discForm.user_pct || 0),
        bo_pct: Number(discForm.bo_pct || 0),
        tanggal_acc: discForm.tanggal_acc.trim(),
      });
      setDiscModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Pilih RS Ringkas */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Daftar Diskon &amp; Pengaturan Rumah Sakit
            </h2>
          </div>
          {selectedHospital && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-bold text-slate-800">
                Kode: {selectedHospital.nio_hospital_code || '-'}
              </span>
              <span className="rounded bg-blue-50 px-2 py-0.5 font-mono font-semibold text-blue-700">
                Tim: {selectedHospital.default_team_code || 'BF1'}
              </span>
              <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                Diskon BT Standar: {selectedHospital.default_user_discount_pct}%
              </span>
              <span className="truncate text-slate-500">
                · {hospitalDiscounts.length} aturan diskon
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openEditHospitalModal}
            disabled={!selectedHospital}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Edit RS Terpilih
          </button>
          <button
            type="button"
            onClick={openNewHospitalModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah RS Baru
          </button>
          <button
            type="button"
            onClick={openNewDiscountModal}
            disabled={!selectedHospital}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Tambah Aturan Diskon
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <SearchableSelect
          className="w-72"
          compact={true}
          value={selectedHospitalId}
          onChange={(val) => {
            onSelectHospitalId(val);
            setPage(1);
          }}
          placeholder="-- Pilih Rumah Sakit --"
          searchPlaceholder="Cari rumah sakit / kode..."
          pageSize={10}
          options={hospitals.map((h) => ({
            value: h.id,
            label: `${h.is_priority ? '★ ' : ''}${h.name}`,
            sublabel: `${h.nio_hospital_code || ''} · Tim ${h.default_team_code || 'BF1'}`,
            badge: `BT ${h.default_user_discount_pct}%`,
          }))}
        />

        <div className="relative min-w-[250px]">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari item diskon di RS ini..."
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Tabel Daftar Diskon */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="px-3 py-2.5 text-left font-semibold">Nama Item Diskon</th>
              <th className="px-3 py-2.5 text-left font-semibold">Produk SANBE</th>
              <th className="px-3 py-2.5 text-right font-semibold">USER / BT %</th>
              <th className="px-3 py-2.5 text-center font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pagedDiscounts.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                  Belum ada aturan diskon untuk rumah sakit/outlet ini.
                </td>
              </tr>
            ) : (
              pagedDiscounts.map((d) => {
                const prod = d.sanbe_product_id ? productById.get(d.sanbe_product_id) : null;
                return (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-semibold text-slate-900">
                      {d.discount_item_name}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {prod ? prod.nama_obat : <span className="text-amber-600">Belum terhubung</span>}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                      {d.user_pct}%
                    </td>
                    <td className="px-3 py-2 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditDiscountModal(d)}
                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDiscount(d.id)}
                          className="rounded border border-slate-200 p-1 text-rose-500 hover:bg-rose-50"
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

      {hospitalDiscounts.length > pageSize && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <span>
            Menampilkan {(safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, hospitalDiscounts.length)} dari {hospitalDiscounts.length} aturan
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="px-2 font-semibold">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* MODAL 1: Tambah / Edit Rumah Sakit */}
      <CrudModal
        open={hospModalOpen}
        onClose={() => setHospModalOpen(false)}
        title={hospForm.id ? `Edit Pengaturan RS: ${selectedHospital?.name}` : 'Tambah Rumah Sakit / Outlet Baru'}
        subtitle="Atur judul laporan PDF, kode NIO RS, kode tim standar, dan persentase BT standar."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveHospitalModal} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Nama Rumah Sakit / Outlet
            </label>
            <input
              type="text"
              required
              value={hospForm.name}
              onChange={(e) => {
                const val = e.target.value;
                setHospForm((prev) => ({
                  ...prev,
                  name: val,
                  report_title:
                    prev.id || prev.report_title
                      ? prev.report_title
                      : `MONITOR SALES APOTEK ${val.toUpperCase()}`,
                }));
              }}
              placeholder="Mis. RS MELINDA 2"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Judul Header PDF
            </label>
            <input
              type="text"
              value={hospForm.report_title}
              onChange={(e) => setHospForm({ ...hospForm, report_title: e.target.value })}
              placeholder="MONITOR SALES APOTEK ..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Kode RS (NIO)
              </label>
              <input
                type="text"
                value={hospForm.nio_hospital_code}
                onChange={(e) => setHospForm({ ...hospForm, nio_hospital_code: e.target.value })}
                placeholder="003R"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Kode Tim Standar
              </label>
              <input
                type="text"
                value={hospForm.default_team_code}
                onChange={(e) => setHospForm({ ...hospForm, default_team_code: e.target.value })}
                placeholder="BF1"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Diskon BT Standar (%)
              </label>
              <input
                type="number"
                step="0.25"
                value={hospForm.default_user_discount_pct}
                onChange={(e) =>
                  setHospForm({ ...hospForm, default_user_discount_pct: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setHospModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan RS'}
            </button>
          </div>
        </form>
      </CrudModal>

      {/* MODAL 2: Tambah / Edit Aturan Diskon */}
      <CrudModal
        open={discModalOpen}
        onClose={() => setDiscModalOpen(false)}
        title={discForm.id ? 'Edit Aturan Diskon Obat' : 'Tambah Aturan Diskon Obat Baru'}
        subtitle={`Rumah Sakit: ${selectedHospital?.name || '-'}`}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveDiscountModal} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Nama Item Diskon
            </label>
            <input
              type="text"
              required
              value={discForm.discount_item_name}
              onChange={(e) =>
                setDiscForm({ ...discForm, discount_item_name: e.target.value })
              }
              placeholder="Mis. SPORETIK 200 MG CAP"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Hubungkan ke Produk SANBE
            </label>
            <SearchableSelect
              className="mt-1"
              value={discForm.sanbe_product_id}
              onChange={(val) => setDiscForm({ ...discForm, sanbe_product_id: val })}
              placeholder="-- Pilih Produk SANBE --"
              emptyOptionLabel="-- Tidak Dihubungkan --"
              searchPlaceholder="Cari produk obat SANBE..."
              pageSize={15}
              allowClear={true}
              options={productOptions}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Persentase Diskon USER / BT (%)
            </label>
            <input
              type="number"
              step="0.01"
              value={discForm.user_pct}
              onChange={(e) => setDiscForm({ ...discForm, user_pct: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-emerald-700"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setDiscModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Diskon'}
            </button>
          </div>
        </form>
      </CrudModal>
    </div>
  );
}
