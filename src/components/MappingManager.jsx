import React, { useMemo, useState } from 'react';
import { Search, Plus, Trash2, CheckCircle2, EyeOff, Save } from 'lucide-react';
import { formatIdNumber, normalizeName } from '../lib/pasteParser.js';
import SearchableSelect from './SearchableSelect.jsx';

export default function MappingManager({
  hospitals,
  selectedHospitalId,
  onSelectHospitalId,
  products,
  mappings,
  onSaveMapping,
  onDeleteMapping,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | mapped | ignored
  const [newHospitalItem, setNewHospitalItem] = useState('');
  const [newProductId, setNewProductId] = useState('');
  const [newIsIgnored, setNewIsIgnored] = useState(false);
  const [newNotes, setNewNotes] = useState('');
  const [saving, setSaving] = useState(false);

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

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newHospitalItem.trim() || (!newIsIgnored && !newProductId)) return;
    setSaving(true);
    try {
      await onSaveMapping({
        hospital_id: selectedHospitalId,
        hospital_item_name: newHospitalItem.trim(),
        sanbe_product_id: newIsIgnored ? null : Number(newProductId),
        is_ignored: newIsIgnored,
        notes: newNotes.trim(),
      });
      setNewHospitalItem('');
      setNewProductId('');
      setNewIsIgnored(false);
      setNewNotes('');
    } finally {
      setSaving(false);
    }
  };

  const handleInlineProductChange = async (mapping, nextPid) => {
    await onSaveMapping({
      hospital_id: mapping.hospital_id,
      hospital_item_name: mapping.hospital_item_name,
      sanbe_product_id: nextPid ? Number(nextPid) : null,
      is_ignored: !nextPid,
      notes: mapping.notes || '',
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Mapping Obat per Rumah Sakit → Master SANBE
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Setiap rumah sakit menamai obat SANBE secara berbeda di laporan Excel-nya. Pemetaan yang disimpan di sini akan otomatis dipakai saat paste Excel berikutnya.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
            {counts.mapped} Terpetakan
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600">
            {counts.ignored} Diabaikan
          </span>
        </div>
      </div>

      {/* Form Tambah Mapping Baru */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-12"
      >
        <div className="md:col-span-3">
          <label className="block text-[11px] font-semibold uppercase text-slate-600">
            Rumah Sakit
          </label>
          <SearchableSelect
            className="mt-1"
            value={selectedHospitalId}
            onChange={(val) => onSelectHospitalId(val)}
            placeholder="-- Pilih Rumah Sakit --"
            searchPlaceholder="Cari rumah sakit..."
            pageSize={10}
            options={hospitals.map((h) => ({
              value: h.id,
              label: h.name,
            }))}
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-semibold uppercase text-slate-600">
            Nama Item di Excel RS
          </label>
          <input
            type="text"
            value={newHospitalItem}
            onChange={(e) => setNewHospitalItem(e.target.value)}
            placeholder="Mis. CINAM 1.5 GRAM INJ"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            required
          />
        </div>

        <div className="md:col-span-4">
          <label className="block text-[11px] font-semibold uppercase text-slate-600">
            Master Obat SANBE
          </label>
          <SearchableSelect
            className="mt-1"
            value={String(newProductId || '')}
            disabled={newIsIgnored}
            onChange={(val) => setNewProductId(val)}
            placeholder="-- Pilih Obat Master SANBE --"
            searchPlaceholder="Cari nama obat / komposisi..."
            pageSize={15}
            allowClear={true}
            options={productOptions}
          />
        </div>

        <div className="flex flex-col justify-end gap-2 md:col-span-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={newIsIgnored}
              onChange={(e) => setNewIsIgnored(e.target.checked)}
              className="rounded border-slate-300"
            />
            Non-SANBE (Abaikan)
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Mapping'}
          </button>
        </div>
      </form>

      {/* Filter & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama item RS atau nama master SANBE..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          {['all', 'mapped', 'ignored'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st === 'all' ? 'Semua' : st === 'mapped' ? 'Terpetakan' : 'Diabaikan'}
            </button>
          ))}
        </div>
      </div>

      {/* Tabel Mapping */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="px-3 py-2.5 text-left font-semibold">Nama Item di Excel RS</th>
              <th className="px-3 py-2.5 text-center font-semibold">Status</th>
              <th className="px-3 py-2.5 text-left font-semibold">Obat Master SANBE</th>
              <th className="px-3 py-2.5 text-right font-semibold">HNA Paten</th>
              <th className="px-3 py-2.5 text-left font-semibold">Catatan</th>
              <th className="px-3 py-2.5 text-center font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredMappings.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  Tidak ada data mapping yang cocok.
                </td>
              </tr>
            ) : (
              filteredMappings.map((m) => {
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
                    <td className="px-3 py-2">
                      <SearchableSelect
                        className="max-w-[340px]"
                        compact={true}
                        minDropdownWidth={360}
                        value={m.is_ignored ? '' : String(m.sanbe_product_id || '')}
                        onChange={(val) => handleInlineProductChange(m, val)}
                        placeholder="-- Abaikan (Non-SANBE) --"
                        emptyOptionLabel="-- Abaikan (Non-SANBE) --"
                        searchPlaceholder="Cari obat master SANBE..."
                        pageSize={15}
                        options={productOptions}
                      />
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-slate-800">
                      {prod ? formatIdNumber(prod.hna) : '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-500">{m.notes || '-'}</td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => onDeleteMapping(m.id)}
                        className="rounded p-1 text-rose-500 hover:bg-rose-50"
                        title="Hapus mapping"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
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
