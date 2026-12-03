import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Save,
  Pencil,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { formatIdNumber, normalizeName } from '../lib/pasteParser.js';
import CrudModal from './CrudModal.jsx';

export default function MasterProductsManager({ products, onSaveProduct }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = normalizeName(search);
    if (!q) return products;
    return products.filter(
      (p) =>
        normalizeName(p.nama_obat).includes(q) ||
        normalizeName(p.nama_pdf).includes(q) ||
        normalizeName(p.komposisi).includes(q)
    );
  }, [products, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedProducts = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const startNew = () => {
    const maxNo = products.reduce((m, p) => Math.max(m, Number(p.no_urut) || 0), 0);
    setEditing({
      no_urut: maxNo + 1,
      nama_obat: '',
      nama_pdf: '',
      komposisi: '',
      kemasan: '',
      harga_per_box: 0,
      hna: 0,
      harga_ppn_satuan: 0,
      mb: '',
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing?.nama_obat?.trim()) return;
    setSaving(true);
    try {
      await onSaveProduct(editing);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Daftar Harga Obat SANBE ({products.length} Produk — Sumber: DAFTAR HARGA 2 FEB 2026)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Menampilkan <strong>Harga Satuan (HNA)</strong> non-PPN yang digunakan dalam perhitungan dan laporan PDF Monitor Sales.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Tambah Obat Baru
        </button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Cari nama obat, nama PDF, atau komposisi..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="px-3 py-2.5 text-center font-semibold">No</th>
              <th className="px-3 py-2.5 text-left font-semibold">Nama Produk SANBE</th>
              <th className="px-3 py-2.5 text-left font-semibold">Nama di PDF</th>
              <th className="px-3 py-2.5 text-left font-semibold">Komposisi</th>
              <th className="px-3 py-2.5 text-left font-semibold">Kemasan</th>
              <th className="px-3 py-2.5 text-right font-semibold">Harga Satuan (HNA)</th>
              <th className="px-3 py-2.5 text-center font-semibold">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pagedProducts.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  Tidak ada produk yang cocok.
                </td>
              </tr>
            ) : (
              pagedProducts.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 text-center text-slate-500">{p.no_urut}</td>
                  <td className="px-3 py-2 font-semibold text-slate-900">{p.nama_obat}</td>
                  <td className="px-3 py-2 font-medium text-blue-700">{p.nama_pdf || p.nama_obat}</td>
                  <td className="px-3 py-2 text-slate-600">{p.komposisi}</td>
                  <td className="px-3 py-2 text-slate-600">{p.kemasan}</td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                    {formatIdNumber(p.hna)}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...p })}
                      className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > pageSize && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <span>
            Menampilkan {(safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filtered.length)} dari {filtered.length} produk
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

      {/* MODAL: Tambah / Edit Obat Master SANBE */}
      <CrudModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit Obat #${editing.no_urut}` : 'Tambah Obat SANBE Baru'}
        subtitle="Perbarui nama PDF, kemasan, atau harga satuan (HNA)."
        maxWidthClass="max-w-xl"
      >
        {editing && (
          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  No Urut
                </label>
                <input
                  type="number"
                  value={editing.no_urut}
                  onChange={(e) => setEditing({ ...editing, no_urut: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Nama Produk SANBE
                </label>
                <input
                  type="text"
                  required
                  value={editing.nama_obat}
                  onChange={(e) => setEditing({ ...editing, nama_obat: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Nama Ringkas di PDF
                </label>
                <input
                  type="text"
                  value={editing.nama_pdf || ''}
                  onChange={(e) => setEditing({ ...editing, nama_pdf: e.target.value })}
                  placeholder="Mis. AMOXSAN DROP"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Harga Satuan / HNA (Rp)
                </label>
                <input
                  type="number"
                  required
                  value={editing.hna}
                  onChange={(e) => setEditing({ ...editing, hna: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Komposisi
                </label>
                <input
                  type="text"
                  value={editing.komposisi || ''}
                  onChange={(e) => setEditing({ ...editing, komposisi: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Kemasan
                </label>
                <input
                  type="text"
                  value={editing.kemasan || ''}
                  onChange={(e) => setEditing({ ...editing, kemasan: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  MB (Opsional)
                </label>
                <input
                  type="text"
                  value={editing.mb || ''}
                  onChange={(e) => setEditing({ ...editing, mb: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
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
                {saving ? 'Menyimpan...' : 'Simpan Obat'}
              </button>
            </div>
          </form>
        )}
      </CrudModal>
    </div>
  );
}
