import React, { useMemo, useState } from 'react';
import {
  Stethoscope,
  Building2,
  Plus,
  Search,
  Trash2,
  Link2,
  Save,
  Pencil,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { normalizeDoctorKey, normalizeName } from '../lib/pasteParser.js';
import SearchableSelect from './SearchableSelect.jsx';
import CrudModal from './CrudModal.jsx';

/**
 * Picker Multi-RS ringkas (searchable + pagination) agar 83+ outlet tidak memenuhi layar.
 */
function MultiHospitalPicker({ hospitals, selectedIds, onToggle, hospitalById }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const filtered = useMemo(() => {
    const q = normalizeName(query);
    if (!q) return hospitals;
    return hospitals.filter(
      (h) =>
        normalizeName(h.name).includes(q) ||
        normalizeName(h.nio_hospital_code).includes(q)
    );
  }, [hospitals, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase text-slate-600">
          Pilih RS / Outlet Praktik ({selectedIds.length} dipilih dari {hospitals.length})
        </span>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedIds.map((hid) => {
            const h = hospitalById.get(hid);
            if (!h) return null;
            return (
              <span
                key={hid}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800"
              >
                {h.name}
                <button
                  type="button"
                  onClick={() => onToggle(hid)}
                  className="rounded-full p-0.5 hover:bg-blue-200"
                  title="Hapus pilihan"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Cari nama RS / klinik / apotek / kode (mis. 003R, Melinda)..."
          className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {slice.length === 0 ? (
          <div className="col-span-2 py-3 text-center text-xs text-slate-400">
            Tidak ada RS yang cocok.
          </div>
        ) : (
          slice.map((h) => {
            const checked = selectedIds.includes(h.id);
            return (
              <label
                key={h.id}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                  checked
                    ? 'border-blue-400 bg-blue-50 font-semibold text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(h.id)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span className="truncate">{h.name}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px] text-slate-400">
                  {h.nio_hospital_code || '-'}
                </span>
              </label>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
        <span>
          Hal {safePage} / {totalPages} ({filtered.length} outlet)
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center rounded border border-slate-300 bg-white p-1 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center rounded border border-slate-300 bg-white p-1 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DoctorMappingManager({
  hospitals,
  selectedHospitalId,
  onSelectHospitalId,
  doctors,
  hospitalDoctors,
  onSaveDoctor,
  onDeleteDoctor,
  onSaveHospitalDoctor,
  onDeleteHospitalDoctor,
}) {
  const [viewMode, setViewMode] = useState('by_hospital'); // by_hospital | by_doctor
  const [search, setSearch] = useState('');
  const [onlyMultiHospital, setOnlyMultiHospital] = useState(false);
  const [tablePage, setTablePage] = useState(1);
  const rowsPerPage = 20;

  // Modal State 1: Tambah / Edit Dokter Master (+ Multi-RS)
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    id: null,
    full_name: '',
    specialty: '',
    default_nio_code: '',
    hospitalIds: [],
  });

  // Modal State 2: Hubungkan Dokter dari Master ke RS terpilih
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({
    doctor_id: '',
    hospital_doctor_name: '',
    doctor_seq_code: '001',
    nio_template: '',
  });

  // Modal State 3: Edit Link Relasi RS <-> Dokter
  const [linkModalItem, setLinkModalItem] = useState(null);
  const [linkForm, setLinkForm] = useState({
    hospital_doctor_name: '',
    doctor_seq_code: '001',
    nio_template: '',
  });

  const [saving, setSaving] = useState(false);

  const hospitalById = useMemo(
    () => new Map(hospitals.map((h) => [h.id, h])),
    [hospitals]
  );
  const doctorById = useMemo(
    () => new Map(doctors.map((d) => [d.id, d])),
    [doctors]
  );

  const hospitalsByDoctorId = useMemo(() => {
    const map = new Map();
    for (const hd of hospitalDoctors) {
      if (!map.has(hd.doctor_id)) map.set(hd.doctor_id, []);
      map.get(hd.doctor_id).push(hd);
    }
    return map;
  }, [hospitalDoctors]);

  const selectedHospital = hospitalById.get(selectedHospitalId);

  const linksForHospital = useMemo(() => {
    const q = normalizeName(search);
    return hospitalDoctors
      .filter((hd) => hd.hospital_id === selectedHospitalId)
      .map((hd) => ({
        ...hd,
        doctor: doctorById.get(hd.doctor_id),
        practiceCount: (hospitalsByDoctorId.get(hd.doctor_id) || []).length,
      }))
      .filter((item) => {
        if (onlyMultiHospital && item.practiceCount < 2) return false;
        if (!q) return true;
        return (
          normalizeName(item.hospital_doctor_name).includes(q) ||
          normalizeName(item.doctor?.full_name || '').includes(q) ||
          normalizeName(item.doctor?.specialty || '').includes(q) ||
          normalizeName(item.doctor_seq_code || '').includes(q) ||
          normalizeName(item.nio_template || '').includes(q)
        );
      })
      .sort((a, b) =>
        a.hospital_doctor_name.localeCompare(b.hospital_doctor_name, 'id')
      );
  }, [
    hospitalDoctors,
    selectedHospitalId,
    doctorById,
    hospitalsByDoctorId,
    search,
    onlyMultiHospital,
  ]);

  const unassignedDoctors = useMemo(() => {
    const assignedSet = new Set(
      hospitalDoctors
        .filter((hd) => hd.hospital_id === selectedHospitalId)
        .map((hd) => hd.doctor_id)
    );
    return doctors
      .filter((d) => !assignedSet.has(d.id))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'id'));
  }, [doctors, hospitalDoctors, selectedHospitalId]);

  const filteredAllDoctors = useMemo(() => {
    const q = normalizeName(search);
    return doctors
      .map((d) => {
        const links = hospitalsByDoctorId.get(d.id) || [];
        return { ...d, links };
      })
      .filter((d) => {
        if (onlyMultiHospital && d.links.length < 2) return false;
        if (!q) return true;
        return (
          normalizeName(d.full_name).includes(q) ||
          normalizeName(d.specialty).includes(q) ||
          normalizeName(d.default_nio_code).includes(q)
        );
      })
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'id'));
  }, [doctors, hospitalsByDoctorId, search, onlyMultiHospital]);

  const multiHospitalCount = useMemo(() => {
    let c = 0;
    for (const links of hospitalsByDoctorId.values()) {
      if (links.length >= 2) c += 1;
    }
    return c;
  }, [hospitalsByDoctorId]);

  const activeRows = viewMode === 'by_hospital' ? linksForHospital : filteredAllDoctors;
  const totalPages = Math.max(1, Math.ceil(activeRows.length / rowsPerPage));
  const safeTablePage = Math.min(tablePage, totalPages);
  const pagedRows = activeRows.slice(
    (safeTablePage - 1) * rowsPerPage,
    safeTablePage * rowsPerPage
  );

  // Handlers
  const openCreateDoctorModal = () => {
    setDocForm({
      id: null,
      full_name: '',
      specialty: '',
      default_nio_code: '',
      hospitalIds: selectedHospitalId ? [selectedHospitalId] : [],
    });
    setDocModalOpen(true);
  };

  const openEditDoctorModal = (doc) => {
    const existingHospIds = (hospitalsByDoctorId.get(doc.id) || []).map((l) => l.hospital_id);
    setDocForm({
      id: doc.id,
      full_name: doc.full_name || '',
      specialty: doc.specialty || '',
      default_nio_code: doc.default_nio_code || '',
      hospitalIds: existingHospIds,
    });
    setDocModalOpen(true);
  };

  const handleSaveDoctorModal = async (e) => {
    e.preventDefault();
    if (!docForm.full_name.trim()) return;
    setSaving(true);
    try {
      const savedDoc = await onSaveDoctor({
        id: docForm.id || undefined,
        full_name: docForm.full_name.trim(),
        normalized_key: normalizeDoctorKey(docForm.full_name.trim()),
        specialty: docForm.specialty.trim(),
        default_nio_code: docForm.default_nio_code.trim(),
      });

      const currentLinks = hospitalsByDoctorId.get(savedDoc.id) || [];
      const currentSet = new Set(currentLinks.map((l) => l.hospital_id));
      const targetSet = new Set(docForm.hospitalIds);

      // Tambah link RS baru yang dicentang
      for (const hid of targetSet) {
        if (!currentSet.has(hid)) {
          const hosp = hospitalById.get(hid);
          await onSaveHospitalDoctor({
            hospital_id: hid,
            doctor_id: savedDoc.id,
            hospital_doctor_name: savedDoc.full_name,
            doctor_seq_code: '001',
            nio_template:
              docForm.default_nio_code.trim() ||
              `${hosp?.nio_hospital_code || '003R'} 001/${hosp?.default_team_code || 'BF1'}/A/10`,
          });
        }
      }

      // Hapus link RS yang di-uncheck (saat edit dokter)
      if (docForm.id) {
        for (const link of currentLinks) {
          if (!targetSet.has(link.hospital_id)) {
            await onDeleteHospitalDoctor(link.id);
          }
        }
      }

      setDocModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openAssignModal = () => {
    setAssignForm({
      doctor_id: '',
      hospital_doctor_name: '',
      doctor_seq_code: '001',
      nio_template: selectedHospital
        ? `${selectedHospital.nio_hospital_code || '003R'} 001/${selectedHospital.default_team_code || 'BF1'}/A/10`
        : '',
    });
    setAssignModalOpen(true);
  };

  const handleSaveAssignModal = async (e) => {
    e.preventDefault();
    if (!assignForm.doctor_id || !selectedHospitalId) return;
    const doc = doctorById.get(assignForm.doctor_id);
    if (!doc) return;
    setSaving(true);
    try {
      const seq = assignForm.doctor_seq_code.trim() || '001';
      await onSaveHospitalDoctor({
        hospital_id: selectedHospitalId,
        doctor_id: doc.id,
        hospital_doctor_name: assignForm.hospital_doctor_name.trim() || doc.full_name,
        doctor_seq_code: seq,
        nio_template:
          assignForm.nio_template.trim() ||
          `${selectedHospital?.nio_hospital_code || '003R'} ${seq}/${selectedHospital?.default_team_code || 'BF1'}/A/10`,
      });
      setAssignModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openEditLinkModal = (item) => {
    setLinkModalItem(item);
    setLinkForm({
      hospital_doctor_name: item.hospital_doctor_name || '',
      doctor_seq_code: item.doctor_seq_code || '001',
      nio_template: item.nio_template || '',
    });
  };

  const handleSaveLinkModal = async (e) => {
    e.preventDefault();
    if (!linkModalItem) return;
    setSaving(true);
    try {
      await onSaveHospitalDoctor({
        ...linkModalItem,
        hospital_doctor_name:
          linkForm.hospital_doctor_name.trim() || linkModalItem.hospital_doctor_name,
        doctor_seq_code:
          linkForm.doctor_seq_code.trim() || linkModalItem.doctor_seq_code || '001',
        nio_template: linkForm.nio_template.trim(),
      });
      setLinkModalItem(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Ringkas + Tombol Aksi Modal */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Mapping Rumah Sakit ↔ Dokter Praktik
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-700">
              {doctors.length} Dokter
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
              {multiHospitalCount} Multi-RS
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
              {hospitalDoctors.length} Relasi ({hospitals.length} Outlet)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'by_hospital' && (
            <button
              type="button"
              onClick={openAssignModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Link2 className="h-3.5 w-3.5" />
              Hubungkan Dokter Master ke RS
            </button>
          )}
          <button
            type="button"
            onClick={openCreateDoctorModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Tambah Dokter Baru
          </button>
        </div>
      </div>

      {/* Toolbar Mode + Filter RS/Dokter + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => {
              setViewMode('by_hospital');
              setTablePage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              viewMode === 'by_hospital'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Per Rumah Sakit
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('by_doctor');
              setTablePage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              viewMode === 'by_doctor'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stethoscope className="h-3.5 w-3.5" />
            Semua Dokter (Multi-RS)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === 'by_hospital' && (
            <SearchableSelect
              className="w-64"
              compact={true}
              value={selectedHospitalId}
              onChange={(val) => {
                onSelectHospitalId(val);
                setTablePage(1);
              }}
              placeholder="-- Pilih Rumah Sakit --"
              searchPlaceholder="Cari rumah sakit / kode..."
              pageSize={10}
              options={hospitals.map((h) => {
                const count = hospitalDoctors.filter((hd) => hd.hospital_id === h.id).length;
                return {
                  value: h.id,
                  label: `${h.is_priority ? '★ ' : ''}${h.name}`,
                  sublabel: h.nio_hospital_code || '',
                  badge: `${count} dr`,
                };
              })}
            />
          )}

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyMultiHospital}
              onChange={(e) => {
                setOnlyMultiHospital(e.target.checked);
                setTablePage(1);
              }}
              className="rounded border-slate-300 text-blue-600"
            />
            Multi-RS (&ge; 2 RS)
          </label>

          <div className="relative min-w-[230px]">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setTablePage(1);
              }}
              placeholder="Cari dokter / spesialisasi / NIO..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Tabel Data + Pagination */}
      {viewMode === 'by_hospital' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-3 py-2.5 text-center font-semibold">No</th>
                  <th className="px-3 py-2.5 text-left font-semibold">
                    Nama Dokter di {selectedHospital?.name}
                  </th>
                  <th className="px-3 py-2.5 text-left font-semibold">Master Dokter</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Urut</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Praktik</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Template NIO</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Belum ada dokter yang cocok di outlet ini.
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((item, idx) => {
                    const rowNo = (safeTablePage - 1) * rowsPerPage + idx + 1;
                    const allHospNames = (hospitalsByDoctorId.get(item.doctor_id) || [])
                      .map((l) => hospitalById.get(l.hospital_id)?.name)
                      .filter(Boolean);
                    return (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-center text-slate-500">{rowNo}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {item.hospital_doctor_name}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          <div>{item.doctor?.full_name || '-'}</div>
                          <div className="text-[11px] text-slate-400">
                            {item.doctor?.specialty}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-center font-mono font-bold text-blue-700">
                          {item.doctor_seq_code || '001'}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            title={allHospNames.join(', ')}
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              item.practiceCount >= 2
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.practiceCount} RS
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-700">
                          {item.nio_template || '-'}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditLinkModal(item)}
                              className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteHospitalDoctor(item.id)}
                              className="rounded border border-slate-200 p-1 text-rose-500 hover:bg-rose-50"
                              title="Lepas dokter dari RS ini"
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
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-3 py-2.5 text-center font-semibold">No</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Nama Dokter</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Spesialisasi</th>
                  <th className="px-3 py-2.5 text-left font-semibold">RS Tempat Praktik</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      Tidak ada dokter yang cocok.
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((doc, idx) => {
                    const rowNo = (safeTablePage - 1) * rowsPerPage + idx + 1;
                    return (
                      <tr key={doc.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-center text-slate-500">{rowNo}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {doc.full_name}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{doc.specialty || '-'}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {doc.links.length === 0 ? (
                              <span className="text-[11px] text-slate-400">Belum di-assign ke RS</span>
                            ) : (
                              doc.links.map((l) => {
                                const h = hospitalById.get(l.hospital_id);
                                return (
                                  <span
                                    key={l.id}
                                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                                  >
                                    {h?.name || 'RS'}
                                    <span className="font-mono text-[10px] text-emerald-600">
                                      ({l.doctor_seq_code})
                                    </span>
                                  </span>
                                );
                              })
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditDoctorModal(doc)}
                              className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit / Atur RS
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDoctor(doc.id)}
                              className="rounded border border-slate-200 p-1 text-rose-500 hover:bg-rose-50"
                              title="Hapus dokter dari master"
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
        </div>
      )}

      {/* Footer Pagination Tabel */}
      {activeRows.length > rowsPerPage && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <span>
            Menampilkan {(safeTablePage - 1) * rowsPerPage + 1}–
            {Math.min(safeTablePage * rowsPerPage, activeRows.length)} dari {activeRows.length} data
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeTablePage <= 1}
              onClick={() => setTablePage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="px-2 font-semibold">
              {safeTablePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safeTablePage >= totalPages}
              onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* MODAL 1: Tambah / Edit Master Dokter + Atur Multi-RS */}
      <CrudModal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title={docForm.id ? 'Edit Dokter & Atur RS Praktik' : 'Tambah Dokter Baru'}
        subtitle="Pilih satu atau lebih Rumah Sakit / Outlet tempat dokter praktik."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveDoctorModal} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Nama Lengkap Dokter
              </label>
              <input
                type="text"
                required
                value={docForm.full_name}
                onChange={(e) => setDocForm({ ...docForm, full_name: e.target.value })}
                placeholder="Mis. Sindy Atmadja., dr. M.Ked(Ped), Sp.A"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Spesialisasi
              </label>
              <input
                type="text"
                value={docForm.specialty}
                onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })}
                placeholder="Mis. Sp.A / Sp.PD"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Kode NIO Default (Opsional)
              </label>
              <input
                type="text"
                value={docForm.default_nio_code}
                onChange={(e) => setDocForm({ ...docForm, default_nio_code: e.target.value })}
                placeholder="Mis. BF1 003 R 031"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <MultiHospitalPicker
            hospitals={hospitals}
            hospitalById={hospitalById}
            selectedIds={docForm.hospitalIds}
            onToggle={(hid) =>
              setDocForm((prev) => ({
                ...prev,
                hospitalIds: prev.hospitalIds.includes(hid)
                  ? prev.hospitalIds.filter((x) => x !== hid)
                  : [...prev.hospitalIds, hid],
              }))
            }
          />

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setDocModalOpen(false)}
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
              {saving ? 'Menyimpan...' : 'Simpan Dokter'}
            </button>
          </div>
        </form>
      </CrudModal>

      {/* MODAL 2: Hubungkan Dokter Master ke RS Terpilih */}
      <CrudModal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={`Hubungkan Dokter ke ${selectedHospital?.name || 'RS'}`}
        subtitle="Pilih dokter yang sudah ada di Master Dokter untuk ditambahkan ke RS ini."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveAssignModal} className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Pilih Dokter dari Master ({unassignedDoctors.length} tersedia)
            </label>
            <SearchableSelect
              className="mt-1"
              value={assignForm.doctor_id}
              onChange={(val) => {
                const doc = doctorById.get(val);
                setAssignForm((prev) => ({
                  ...prev,
                  doctor_id: val,
                  hospital_doctor_name: doc?.full_name || prev.hospital_doctor_name,
                }));
              }}
              placeholder="-- Cari & Pilih Dokter --"
              searchPlaceholder="Cari nama dokter / spesialisasi..."
              pageSize={12}
              options={unassignedDoctors.map((d) => ({
                value: d.id,
                label: d.full_name,
                sublabel: d.specialty || '',
              }))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Nama Alias Dokter di Excel RS Ini
            </label>
            <input
              type="text"
              value={assignForm.hospital_doctor_name}
              onChange={(e) =>
                setAssignForm({ ...assignForm, hospital_doctor_name: e.target.value })
              }
              placeholder="Otomatis mengikuti Master Dokter bila dikosongkan"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Kode Urut (3 digit)
              </label>
              <input
                type="text"
                value={assignForm.doctor_seq_code}
                onChange={(e) => {
                  const seq = e.target.value.toUpperCase();
                  setAssignForm((prev) => ({
                    ...prev,
                    doctor_seq_code: seq,
                    nio_template: `${selectedHospital?.nio_hospital_code || '003R'} ${seq}/${selectedHospital?.default_team_code || 'BF1'}/A/10`,
                  }));
                }}
                placeholder="031"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold text-blue-700"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Template NIO di RS Ini
              </label>
              <input
                type="text"
                value={assignForm.nio_template}
                onChange={(e) => setAssignForm({ ...assignForm, nio_template: e.target.value })}
                placeholder="003R 031/BF1/A/10"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!assignForm.doctor_id || saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Link2 className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Hubungkan ke RS'}
            </button>
          </div>
        </form>
      </CrudModal>

      {/* MODAL 3: Edit Relasi Dokter <-> RS */}
      <CrudModal
        open={Boolean(linkModalItem)}
        onClose={() => setLinkModalItem(null)}
        title="Edit Kode Urut & NIO Dokter di RS"
        subtitle={
          linkModalItem
            ? `${selectedHospital?.name || ''} · Master: ${linkModalItem.doctor?.full_name || ''}`
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveLinkModal} className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Nama Alias Dokter di RS Ini
            </label>
            <input
              type="text"
              required
              value={linkForm.hospital_doctor_name}
              onChange={(e) =>
                setLinkForm({ ...linkForm, hospital_doctor_name: e.target.value })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Kode Urut Dokter
              </label>
              <input
                type="text"
                required
                value={linkForm.doctor_seq_code}
                onChange={(e) => {
                  const seq = e.target.value.toUpperCase();
                  setLinkForm((prev) => ({
                    ...prev,
                    doctor_seq_code: seq,
                    nio_template: `${selectedHospital?.nio_hospital_code || '003R'} ${seq}/${selectedHospital?.default_team_code || 'BF1'}/A/10`,
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold text-blue-700"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Prefix / Template NIO
              </label>
              <input
                type="text"
                value={linkForm.nio_template}
                onChange={(e) => setLinkForm({ ...linkForm, nio_template: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setLinkModalItem(null)}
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
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </CrudModal>
    </div>
  );
}
