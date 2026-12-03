import React, { useMemo, useState } from 'react';
import { Building2, Plus, Trash2, Search, Save } from 'lucide-react';
import { formatIdNumber, normalizeName } from '../lib/pasteParser.js';
import SearchableSelect from './SearchableSelect.jsx';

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
  const [newHospitalName, setNewHospitalName] = useState('');
  const [newHospitalPct, setNewHospitalPct] = useState(10);
  const [newDiscItem, setNewDiscItem] = useState('');
  const [newDiscProductId, setNewDiscProductId] = useState('');
  const [newDiscOn, setNewDiscOn] = useState(20);
  const [newDiscR4, setNewDiscR4] = useState(2.25);
  const [newDiscUser, setNewDiscUser] = useState(10);
  const [newDiscBo, setNewDiscBo] = useState(0.25);
  const [newDiscAcc, setNewDiscAcc] = useState('');

  const selectedHospital = hospitals.find((h) => h.id === selectedHospitalId);
  const [editTitle, setEditTitle] = useState('');
  const [editNioCode, setEditNioCode] = useState('');
  const [editTeamCode, setEditTeamCode] = useState('');
  const [editDefaultPct, setEditDefaultPct] = useState('');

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

  const handleAddHospital = async (e) => {
    e.preventDefault();
    if (!newHospitalName.trim()) return;
    const saved = await onSaveHospital({
      name: newHospitalName.trim().toUpperCase(),
      report_title: `MONITOR SALES APOTEK ${newHospitalName.trim().toUpperCase()}`,
      default_user_discount_pct: Number(newHospitalPct || 10),
      default_nio_prefix: '003R 031/BF1/A/10',
      is_priority: false,
    });
    setNewHospitalName('');
    if (saved?.id) onSelectHospitalId(saved.id);
  };

  const handleUpdateHospital = async (e) => {
    e.preventDefault();
    if (!selectedHospital) return;
    await onSaveHospital({
      ...selectedHospital,
      report_title: editTitle || selectedHospital.report_title,
      nio_hospital_code: editNioCode || selectedHospital.nio_hospital_code || '003R',
      default_team_code: editTeamCode || selectedHospital.default_team_code || 'BF1',
      default_user_discount_pct:
        editDefaultPct !== ''
          ? Number(editDefaultPct)
          : selectedHospital.default_user_discount_pct,
    });
    setEditTitle('');
    setEditNioCode('');
    setEditTeamCode('');
    setEditDefaultPct('');
  };

  const handleAddDiscount = async (e) => {
    e.preventDefault();
    if (!newDiscItem.trim() || !selectedHospitalId) return;
    await onSaveDiscount({
      hospital_id: selectedHospitalId,
      sanbe_product_id: newDiscProductId ? Number(newDiscProductId) : null,
      discount_item_name: newDiscItem.trim(),
      disc_on_pct: Number(newDiscOn || 0),
      r4_pct: Number(newDiscR4 || 0),
      user_pct: Number(newDiscUser || 0),
      bo_pct: Number(newDiscBo || 0),
      tanggal_acc: newDiscAcc.trim(),
    });
    setNewDiscItem('');
    setNewDiscProductId('');
    setNewDiscAcc('');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Pengaturan RS & Tambah RS */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Rumah Sakit & Default Diskon BT
            </h2>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Pilih Rumah Sakit / Fasilitas
            </label>
            <SearchableSelect
              className="mt-1"
              value={selectedHospitalId}
              onChange={(val) => {
                onSelectHospitalId(val);
                setEditTitle('');
                setEditNioCode('');
                setEditTeamCode('');
                setEditDefaultPct('');
              }}
              placeholder="-- Pilih Rumah Sakit --"
              searchPlaceholder="Cari rumah sakit..."
              pageSize={10}
              options={hospitals.map((h) => ({
                value: h.id,
                label: `${h.is_priority ? '★ ' : ''}${h.name}`,
                badge: `${h.nio_hospital_code || '003R'} · BT ${h.default_user_discount_pct}%`,
              }))}
            />
          </div>

          {selectedHospital && (
            <form
              onSubmit={handleUpdateHospital}
              className="space-y-2.5 rounded-lg bg-slate-50 p-3"
            >
              <div className="text-[11px] font-bold uppercase text-slate-600">
                Pengaturan Header, Kode NIO &amp; BT {selectedHospital.name}
              </div>
              <div>
                <label className="block text-[11px] text-slate-600">Judul PDF</label>
                <input
                  type="text"
                  value={editTitle || selectedHospital.report_title}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-600">Kode RS (NIO)</label>
                  <input
                    type="text"
                    value={editNioCode || selectedHospital.nio_hospital_code || '003R'}
                    onChange={(e) => setEditNioCode(e.target.value)}
                    placeholder="003R"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600">Kode Tim Default</label>
                  <input
                    type="text"
                    value={editTeamCode || selectedHospital.default_team_code || 'BF1'}
                    onChange={(e) => setEditTeamCode(e.target.value)}
                    placeholder="BF1"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600">Default BT / USER (%)</label>
                <input
                  type="number"
                  step="0.25"
                  value={
                    editDefaultPct !== ''
                      ? editDefaultPct
                      : selectedHospital.default_user_discount_pct
                  }
                  onChange={(e) => setEditDefaultPct(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Save className="h-3.5 w-3.5" />
                Simpan Pengaturan RS
              </button>
            </form>
          )}

          <form
            onSubmit={handleAddHospital}
            className="space-y-2 border-t border-slate-200 pt-3"
          >
            <div className="text-[11px] font-bold uppercase text-slate-600">
              Tambah Rumah Sakit Baru
            </div>
            <input
              type="text"
              value={newHospitalName}
              onChange={(e) => setNewHospitalName(e.target.value)}
              placeholder="Nama RS baru..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.25"
                value={newHospitalPct}
                onChange={(e) => setNewHospitalPct(e.target.value)}
                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <span className="text-xs text-slate-500">% Default BT</span>
              <button
                type="submit"
                className="ml-auto inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah RS
              </button>
            </div>
          </form>
        </div>

        {/* List Diskon RS dari REKAP DISCOUNT BF1-1 */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daftar Diskon Obat: {selectedHospital?.name} ({hospitalDiscounts.length} Entri)
              </h3>
              <p className="text-xs text-slate-500">
                Data awal diimpor dari <code className="rounded bg-slate-100 px-1">REKAP DISCOUNT BF1-1.xlsx</code>.
              </p>
            </div>
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari item diskon..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-2.5 text-xs"
              />
            </div>
          </div>

          <form
            onSubmit={handleAddDiscount}
            className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 md:grid-cols-12"
          >
            <input
              type="text"
              value={newDiscItem}
              onChange={(e) => setNewDiscItem(e.target.value)}
              placeholder="Nama item diskon..."
              className="col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs md:col-span-3"
              required
            />
            <SearchableSelect
              className="col-span-2 md:col-span-3"
              compact={true}
              minDropdownWidth={320}
              value={String(newDiscProductId || '')}
              onChange={(val) => setNewDiscProductId(val)}
              placeholder="-- Hubungkan Master SANBE --"
              emptyOptionLabel="-- Tidak Dihubungkan --"
              searchPlaceholder="Cari master obat SANBE..."
              pageSize={15}
              allowClear={true}
              options={productOptions}
            />
            <input
              type="number"
              step="0.01"
              value={newDiscOn}
              onChange={(e) => setNewDiscOn(e.target.value)}
              placeholder="ON%"
              title="DISC ON %"
              className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs md:col-span-1"
            />
            <input
              type="number"
              step="0.01"
              value={newDiscR4}
              onChange={(e) => setNewDiscR4(e.target.value)}
              placeholder="R4%"
              title="R4 %"
              className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs md:col-span-1"
            />
            <input
              type="number"
              step="0.01"
              value={newDiscUser}
              onChange={(e) => setNewDiscUser(e.target.value)}
              placeholder="USER%"
              title="USER / BT %"
              className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs md:col-span-1"
            />
            <input
              type="text"
              value={newDiscAcc}
              onChange={(e) => setNewDiscAcc(e.target.value)}
              placeholder="Tgl ACC"
              className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs md:col-span-2"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 md:col-span-1"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="max-h-[450px] overflow-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="sticky top-0 bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Nama Item Diskon</th>
                  <th className="px-3 py-2 text-left font-semibold">Master SANBE</th>
                  <th className="px-2 py-2 text-right font-semibold">DISC ON %</th>
                  <th className="px-2 py-2 text-right font-semibold">R4 %</th>
                  <th className="px-2 py-2 text-right font-semibold">USER %</th>
                  <th className="px-2 py-2 text-right font-semibold">BO %</th>
                  <th className="px-3 py-2 text-left font-semibold">Tgl ACC</th>
                  <th className="px-2 py-2 text-center font-semibold">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {hospitalDiscounts.map((d) => {
                  const prod = d.sanbe_product_id ? productById.get(d.sanbe_product_id) : null;
                  return (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="px-3 py-1.5 font-semibold text-slate-900">
                        {d.discount_item_name}
                      </td>
                      <td className="px-3 py-1.5 text-slate-600">
                        {prod ? prod.nama_obat : <span className="text-amber-600">Belum terhubung</span>}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono">{d.disc_on_pct}%</td>
                      <td className="px-2 py-1.5 text-right font-mono">{d.r4_pct}%</td>
                      <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-700">
                        {d.user_pct}%
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono">{d.bo_pct}%</td>
                      <td className="px-3 py-1.5 text-slate-500">{d.tanggal_acc || '-'}</td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => onDeleteDiscount(d.id)}
                          className="rounded p-1 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
