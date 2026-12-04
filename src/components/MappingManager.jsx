import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  CheckCircle2,
  EyeOff,
  Save,
  Pencil,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { formatIdNumber, normalizeName } from '../lib/pasteParser.js';
import SearchableSelect from './SearchableSelect.jsx';
import CrudModal from './CrudModal.jsx';

export default function MappingManager({
  hospitals,
  selectedHospitalId,
  onSelectHospitalId,
  products,
  mappings,
  onSaveMapping,
  onDeleteMapping,
  onDeleteIgnoredMappings,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | mapped | ignored
  const [page, setPage] = useState(1);
  const pageSize = 25;

  // Modal Create / Edit Mapping Obat
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    hospital_id: '',
    hospital_item_name: '',
    sanbe_product_id: '',
    is_ignored: false,
    notes: '',
    isEdit: false,
  });
  const [saving, setSaving] = useState(false);

  const hospitalById = useMemo(
    () => new Map(hospitals.map((h) => [h.id, h])),
    [hospitals]
  );

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const productOptions = useMemo(
    () =>
      products.map((p) => ({
        value: String(p.id),
        label: `#${p.no_urut} ${p.nama_obat}`,
        sublabel: `${p.kemasan} · ${p.komposisi || ''}`,
        badge: `Rp ${formatIdNumber(p.hna)}`,
      })),
    [products]
  );

  const filteredMappings = useMemo(() => {
    const q = normalizeName(search);
    return mappings
      .filter((m) => m.hospital_id === selectedHospitalId)
      .filter((m) => {
        if (statusFilter === 'mapped') return !m.is_ignored && m.sanbe_product_id;
        if (statusFilter === 'ignored') return m.is_ignored;
        return true;
      })
      .filter((m) => {
        if (!q) return true;
        const prod = m.sanbe_product_id ? productById.get(m.sanbe_product_id) : null;
        return (
          normalizeName(m.hospital_item_name).includes(q) ||
          normalizeName(prod?.nama_obat || '').includes(q) ||
          normalizeName(prod?.nama_pdf || '').includes(q)
        );
      })
      .sort((a, b) => a.hospital_item_name.localeCompare(b.hospital_item_name, 'id'));
  }, [mappings, selectedHospitalId, statusFilter, search, productById]);

  const counts = useMemo(() => {
    const forHosp = mappings.filter((m) => m.hospital_id === selectedHospitalId);
    return {
      total: forHosp.length,
      mapped: forHosp.filter((m) => !m.is_ignored && m.sanbe_product_id).length,
      ignored: forHosp.filter((m) => m.is_ignored).length,
    };
  }, [mappings, selectedHospitalId]);

  const totalPages = Math.max(1, Math.ceil(filteredMappings.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedMappings = filteredMappings.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openCreateModal = () => {
    setForm({
      hospital_id: selectedHospitalId || hospitals[0]?.id || '',
      hospital_item_name: '',
      sanbe_product_id: '',
      is_ignored: false,
      notes: '',
      isEdit: false,
    });
    setModalOpen(true);
  };

  const openEditModal = (mapping) => {
    setForm({
      hospital_id: mapping.hospital_id,
      hospital_item_name: mapping.hospital_item_name || '',
      sanbe_product_id: mapping.sanbe_product_id ? String(mapping.sanbe_product_id) : '',
      is_ignored: Boolean(mapping.is_ignored),
      notes: mapping.notes || '',
      isEdit: true,
    });
    setModalOpen(true);
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    if (!form.hospital_item_name.trim() || (!form.is_ignored && !form.sanbe_product_id)) return;
    setSaving(true);
    try {
      await onSaveMapping({
        hospital_id: form.hospital_id || selectedHospitalId,
        hospital_item_name: form.hospital_item_name.trim(),
        sanbe_product_id: form.is_ignored ? null : Number(form.sanbe_product_id),
        is_ignored: form.is_ignored,
        notes: form.notes.trim(),
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const selectedHospital = hospitalById.get(selectedHospitalId);

  return (
    <div className="space-y-4">
      {/* Header Ringkas + Tombol Tambah */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Penyesuaian Nama Obat RS ke Produk SANBE
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
              {counts.mapped} Terhubung
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">
              {counts.ignored} Diabaikan
            </span>
            <span className="text-slate-500">
              · {selectedHospital?.name || 'Rumah Sakit'}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {counts.ignored > 0 && onDeleteIgnoredMappings && (
            <button
              type="button"
              onClick={() => onDeleteIgnoredMappings(selectedHospitalId)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset Status Diabaikan ({counts.ignored})
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Tambah Nama Obat RS
          </button>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchableSelect
            className="w-64"
            compact={true}
            value={selectedHospitalId}
            onChange={(val) => {
              onSelectHospitalId(val);
              setPage(1);
            }}
            placeholder="-- Pilih Rumah Sakit --"
            searchPlaceholder="Cari rumah sakit..."
            pageSize={10}
            options={hospitals.map((h) => ({
              value: h.id,
              label: `${h.is_priority ? '★ ' : ''}${h.name}`,
              badge: `${mappings.filter((m) => m.hospital_id === h.id).length}`,
            }))}
          />

          <div className="relative min-w-[240px]">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama obat RS atau produk SANBE..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {['all', 'mapped', 'ignored'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st === 'all' ? 'Semua' : st === 'mapped' ? 'Terhubung' : 'Diabaikan'}
            </button>
          ))}
        </div>
      </div>

      {/* Tabel Mapping */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="px-3 py-2.5 text-left font-semibold">Nama Obat di Excel RS</th>
              <th className="px-3 py-2.5 text-center font-semibold">Status</th>
              <th className="px-3 py-2.5 text-left font-semibold">Produk SANBE</th>
              <th className="px-3 py-2.5 text-right font-semibold">HNA Paten</th>
              <th className="px-3 py-2.5 text-left font-semibold">Catatan</th>
              <th className="px-3 py-2.5 text-center font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pagedMappings.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  Tidak ada daftar penyesuaian obat yang cocok.
                </td>
              </tr>
            ) : (
              pagedMappings.map((m) => {
                const prod = m.sanbe_product_id ? productById.get(m.sanbe_product_id) : null;
                return (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {m.hospital_item_name}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {m.is_ignored ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          <EyeOff className="h-3 w-3" />
                          Non-SANBE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          SANBE
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-800">
                      {prod ? `#${prod.no_urut} ${prod.nama_obat}` : '-'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-slate-800">
                      {prod ? formatIdNumber(prod.hna) : '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-500">{m.notes || '-'}</td>
                    <td className="px-3 py-2 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMapping(m.id)}
                          className="rounded border border-slate-200 p-1 text-rose-500 hover:bg-rose-50"
                          title="Hapus penyesuaian"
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

      {filteredMappings.length > pageSize && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <span>
            Menampilkan {(safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filteredMappings.length)} dari {filteredMappings.length} entri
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

      {/* MODAL: Tambah / Edit Mapping Obat RS */}
      <CrudModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.isEdit ? 'Edit Penyesuaian Obat RS' : 'Tambah Penyesuaian Obat RS Baru'}
        subtitle="Hubungkan penulisan nama obat dari laporan RS ke produk resmi SANBE."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveModal} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Rumah Sakit
            </label>
            <SearchableSelect
              className="mt-1"
              disabled={form.isEdit}
              value={form.hospital_id}
              onChange={(val) => setForm({ ...form, hospital_id: val })}
              placeholder="-- Pilih Rumah Sakit --"
              searchPlaceholder="Cari rumah sakit..."
              pageSize={10}
              options={hospitals.map((h) => ({
                value: h.id,
                label: `${h.is_priority ? '★ ' : ''}${h.name}`,
              }))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Nama Item di Excel RS
            </label>
            <input
              type="text"
              required
              readOnly={form.isEdit}
              value={form.hospital_item_name}
              onChange={(e) => setForm({ ...form, hospital_item_name: e.target.value })}
              placeholder="Mis. CINAM 1.5 GRAM INJ"
              className={`mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs ${
                form.isEdit ? 'bg-slate-100 text-slate-600' : 'bg-white'
              }`}
            />
          </div>

          <div>
            <label className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase text-slate-600">
              <span>Produk SANBE</span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-normal normal-case text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_ignored}
                  onChange={(e) => setForm({ ...form, is_ignored: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                Non-SANBE (Abaikan)
              </label>
            </label>
            <SearchableSelect
              value={form.sanbe_product_id}
              disabled={form.is_ignored}
              onChange={(val) => setForm({ ...form, sanbe_product_id: val })}
              placeholder="-- Pilih Produk SANBE --"
              searchPlaceholder="Cari nama obat / komposisi..."
              pageSize={15}
              allowClear={true}
              options={productOptions}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Catatan (Opsional)
            </label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Keterangan tambahan..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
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
              {saving ? 'Menyimpan...' : 'Simpan Penyesuaian'}
            </button>
          </div>
        </form>
      </CrudModal>
    </div>
  );
}
