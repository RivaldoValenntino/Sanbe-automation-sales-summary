import React, { useMemo, useState } from 'react';
import { Search, Plus, Save, Edit3, X } from 'lucide-react';
import { formatIdNumber, normalizeName } from '../lib/pasteParser';

export default function MasterProductsManager({ products, onSaveProduct }) {
  const [search, setSearch] = useState('');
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
            Master Obat SANBE ({products.length} SKU — Sumber: DAFTAR HARGA 2 FEB 2026)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Kolom <strong>HNA Paten</strong> berasal dari Sheet2 (satuan non-PPN) yang digunakan dalam PDF Monitor Sales. Anda dapat menyesuaikan nama ringkas PDF atau HNA jika ada pembaruan harga.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Tambah Obat Baru
        </button>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 shadow-sm"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase text-blue-900">
              {editing.id ? `Edit Obat #${editing.no_urut}` : 'Tambah Obat SANBE Baru'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded p-1 text-slate-500 hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">No Urut</label>
              <input
                type="number"
                value={editing.no_urut}
                onChange={(e) => setEditing({ ...editing, no_urut: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600">
                Nama Obat Master
              </label>
              <input
                type="text"
                required
                value={editing.nama_obat}
                onChange={(e) => setEditing({ ...editing, nama_obat: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600">
                Nama Ringkas di PDF
              </label>
              <input
                type="text"
                value={editing.nama_pdf || ''}
                onChange={(e) => setEditing({ ...editing, nama_pdf: e.target.value })}
                placeholder="Mis. AMOXSAN DROP"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">
                HNA Paten (Rp)
              </label>
              <input
                type="number"
                required
                value={editing.hna}
                onChange={(e) => setEditing({ ...editing, hna: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600">Komposisi</label>
              <input
                type="text"
                value={editing.komposisi || ''}
                onChange={(e) => setEditing({ ...editing, komposisi: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">Kemasan</label>
              <input
                type="text"
                value={editing.kemasan || ''}
                onChange={(e) => setEditing({ ...editing, kemasan: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">
                Harga Per Box
              </label>
              <input
                type="number"
                value={editing.harga_per_box || 0}
                onChange={(e) =>
                  setEditing({ ...editing, harga_per_box: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex items-end md:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Obat'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama obat, nama PDF, atau komposisi..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="max-h-[540px] overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="sticky top-0 bg-slate-100 text-slate-700">
            <tr>
              <th className="px-3 py-2.5 text-center font-semibold">No</th>
              <th className="px-3 py-2.5 text-left font-semibold">Nama Obat (Master)</th>
              <th className="px-3 py-2.5 text-left font-semibold">Nama di PDF</th>
              <th className="px-3 py-2.5 text-left font-semibold">Komposisi</th>
              <th className="px-3 py-2.5 text-left font-semibold">Kemasan</th>
              <th className="px-3 py-2.5 text-right font-semibold">Per Box</th>
              <th className="px-3 py-2.5 text-right font-semibold">HNA Paten (Satuan)</th>
              <th className="px-3 py-2.5 text-center font-semibold">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="px-3 py-2 text-center text-slate-500">{p.no_urut}</td>
                <td className="px-3 py-2 font-semibold text-slate-900">{p.nama_obat}</td>
                <td className="px-3 py-2 font-medium text-blue-700">{p.nama_pdf || p.nama_obat}</td>
                <td className="px-3 py-2 text-slate-600">{p.komposisi}</td>
                <td className="px-3 py-2 text-slate-600">{p.kemasan}</td>
                <td className="px-3 py-2 text-right font-mono text-slate-600">
                  {formatIdNumber(p.harga_per_box)}
                </td>
                <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                  {formatIdNumber(p.hna)}
                </td>
                <td className="px-3 py-2 text-center">
                  <button
                    type="button"
                    onClick={() => setEditing({ ...p })}
                    className="rounded p-1 text-blue-600 hover:bg-blue-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
