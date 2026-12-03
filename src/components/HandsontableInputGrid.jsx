import React, { useMemo, useRef, useState } from 'react';
import { HotTable } from '@handsontable/react';
import { registerAllModules } from 'handsontable/registry';
import {
  Sparkles,
  Save,
  EyeOff,
  Trash2,
  ClipboardPaste,
  Plus,
  CheckCircle2,
  AlertTriangle,
  UserPlus,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import {
  formatIdNumber,
  normalizeDoctorKey,
  normalizeName,
  parseExcelNumber,
  parsePastedMatrix,
  suggestSanbeProduct,
} from '../lib/pasteParser.js';
import { generateInputGridExcel, parseInputExcelFile } from '../lib/excelGenerator.js';
import { resolveDoctorForHospital } from '../lib/recapEngine.js';
import SearchableSelect from './SearchableSelect.jsx';

registerAllModules();

const MIN_ROWS = 18;

export default function HandsontableInputGrid({
  rawRows,
  onRawRowsChange,
  resolvedRows,
  products,
  hospital,
  periodLabel,
  doctors,
  hospitalDoctors,
  selectedDoctor,
  onSelectedDoctorChange,
  onSaveMappings,
  onRegisterDoctorsToHospital,
  onLoadSamplePdf,
  onNotify,
  savingMappings,
}) {
  const hotRef = useRef(null);
  const fileInputRef = useRef(null);
  const [excelBusy, setExcelBusy] = useState(false);

  const { productLabels, labelToProductId, idToLabel } = useMemo(() => {
    const labels = [];
    const l2id = new Map();
    const id2l = new Map();
    for (const p of products) {
      const label = `${p.no_urut}. ${p.nama_obat} (${p.kemasan}) - Rp ${formatIdNumber(p.hna)}`;
      labels.push(label);
      l2id.set(label, p.id);
      l2id.set(normalizeName(p.nama_obat), p.id);
      id2l.set(p.id, label);
    }
    return { productLabels: labels, labelToProductId: l2id, idToLabel: id2l };
  }, [products]);

  // Daftar dokter unik yang terdeteksi dari paste + status mapping ke RS ini
  const detectedDoctorInfo = useMemo(() => {
    const seen = new Map();
    for (const r of rawRows) {
      const d = String(r.doctor_name || '').trim();
      if (!d) continue;
      const key = normalizeDoctorKey(d) || normalizeName(d);
      if (!seen.has(key)) {
        const res = resolveDoctorForHospital(d, hospital?.id, doctors, hospitalDoctors);
        seen.set(key, {
          rawName: d,
          canonicalKey: res.canonicalKey || key,
          status: res.doctorStatus,
          doctor: res.doctor,
          hospitalDoctor: res.hospitalDoctor,
        });
      }
    }
    const list = Array.from(seen.values()).sort((a, b) =>
      a.rawName.localeCompare(b.rawName, 'id')
    );
    const unregistered = list.filter(
      (d) => d.status === 'new_doctor' || d.status === 'exists_other_hospital'
    );
    return { list, unregistered };
  }, [rawRows, hospital?.id, doctors, hospitalDoctors]);

  // Statistik baris hasil resolusi
  const stats = useMemo(() => {
    let mapped = 0;
    let fuzzyMatched = 0;
    let unmapped = 0;
    let nonSanbe = 0;
    let ignored = 0;
    const unmappedMap = new Map();

    for (const r of resolvedRows) {
      if (r.status === 'empty' || r.status === 'filtered_doctor') continue;
      if (r.status === 'mapped' || r.status === 'excluded_tag') {
        mapped += 1;
        if (r.status === 'mapped' && r.match_source === 'fuzzy') fuzzyMatched += 1;
      } else if (r.status === 'unmapped') {
        unmapped += 1;
        unmappedMap.set(r.normalized_name, r);
      } else if (r.status === 'non_sanbe') nonSanbe += 1;
      else if (r.status === 'ignored') ignored += 1;
    }

    const pendingToSave = [];
    const seenPending = new Set();
    for (const r of resolvedRows) {
      if (
        r.status === 'mapped' &&
        r.sanbe_product_id &&
        !r.is_saved_mapping &&
        !seenPending.has(r.normalized_name)
      ) {
        seenPending.add(r.normalized_name);
        pendingToSave.push(r);
      }
    }

    return {
      mapped,
      fuzzyMatched,
      unmapped,
      unmappedUnique: Array.from(unmappedMap.values()),
      nonSanbe,
      ignored,
      pendingToSave,
    };
  }, [resolvedRows]);

  const tableData = useMemo(() => {
    const resolvedByIdx = new Map(resolvedRows.map((r) => [r.idx, r]));
    const rows = rawRows.map((row, idx) => {
      const res = resolvedByIdx.get(idx);
      const pid = res?.sanbe_product_id || row.sanbe_product_id || null;
      let statusLabel = '';
      if (res?.status === 'mapped') {
        if (res.match_source === 'fuzzy') statusLabel = `Fuzzy ${res.fuzzy_score}%`;
        else if (res.is_saved_mapping) statusLabel = 'SANBE (OK)';
        else statusLabel = 'SANBE (Manual)';
      } else if (res?.status === 'excluded_tag') statusLabel = 'Filter Tag';
      else if (res?.status === 'ignored') statusLabel = 'Diabaikan';
      else if (res?.status === 'non_sanbe') statusLabel = 'Non-SANBE';
      else if (res?.status === 'filtered_doctor') statusLabel = 'Dokter Lain';
      else if (res?.status === 'unmapped') statusLabel = 'Perlu Mapping';

      return [
        row.hospital_item_name || '',
        row.unit ?? '',
        row.doctor_name || '',
        statusLabel,
        pid ? idToLabel.get(pid) || '' : '',
        res?.hna ? res.hna : '',
        res?.status === 'mapped' ? res.subtotal : '',
      ];
    });

    while (rows.length < MIN_ROWS) {
      rows.push(['', '', '', '', '', '', '']);
    }
    return rows;
  }, [rawRows, resolvedRows, idToLabel]);

  const handleBeforePaste = (data, coords) => {
    if (!data || data.length === 0) return;
    const maxCols = Math.max(...data.map((r) => r.length));
    const startCol = coords?.[0]?.startCol ?? 0;

    if (maxCols >= 2 && startCol === 0) {
      const { rows: parsed, detectedFormat } = parsePastedMatrix(data, selectedDoctor);
      if (parsed.length > 0) {
        const startRow = coords?.[0]?.startRow ?? 0;
        const existingNonEmpty = rawRows.filter(
          (r) => String(r.hospital_item_name || '').trim() !== ''
        );

        const nextRows =
          startRow === 0 || existingNonEmpty.length === 0
            ? parsed
            : [...existingNonEmpty, ...parsed];

        onRawRowsChange(nextRows, detectedFormat);

        const docs = Array.from(new Set(parsed.map((p) => p.doctor_name).filter(Boolean)));
        if (docs.length === 1 && !selectedDoctor) {
          onSelectedDoctorChange(docs[0]);
        }
        return false;
      }
    }
  };

  const handleAfterChange = (changes, source) => {
    if (!changes || source === 'loadData') return;
    const updated = [...rawRows];

    for (const [rowIdx, colIdx, oldVal, newVal] of changes) {
      if (oldVal === newVal) continue;
      while (updated.length <= rowIdx) {
        updated.push({
          hospital_item_name: '',
          unit: 0,
          doctor_name: selectedDoctor || '',
          supplier: '',
          sanbe_product_id: null,
        });
      }
      const target = { ...updated[rowIdx] };

      if (colIdx === 0) {
        target.hospital_item_name = String(newVal ?? '').trim();
        target.sanbe_product_id = null;
        target.is_ignored = false;
        target.disable_fuzzy = false;
      } else if (colIdx === 1) {
        target.unit = parseExcelNumber(newVal);
      } else if (colIdx === 2) {
        target.doctor_name = String(newVal ?? '').trim();
      } else if (colIdx === 4) {
        const str = String(newVal ?? '').trim();
        if (!str) {
          target.sanbe_product_id = null;
          target.disable_fuzzy = true;
        } else {
          const foundId = labelToProductId.get(str) || labelToProductId.get(normalizeName(str));
          target.sanbe_product_id = foundId || null;
          target.is_ignored = false;
          target.disable_fuzzy = false;
        }
      } else if (colIdx === 5) {
        target.custom_hna = newVal === '' || newVal === null ? null : parseExcelNumber(newVal);
      }

      updated[rowIdx] = target;
    }

    while (
      updated.length > 0 &&
      !updated[updated.length - 1].hospital_item_name &&
      !updated[updated.length - 1].unit
    ) {
      updated.pop();
    }

    onRawRowsChange(updated);
  };

  const handleAutoSuggest = () => {
    const nextRows = rawRows.map((row) => {
      if (!row.hospital_item_name || row.sanbe_product_id || row.is_ignored) return row;
      const { product, confidence } = suggestSanbeProduct(
        row.hospital_item_name,
        products,
        row.supplier
      );
      if (product && (confidence === 'high' || confidence === 'medium')) {
        return { ...row, sanbe_product_id: product.id };
      }
      return row;
    });
    onRawRowsChange(nextRows);
  };

  const handleSaveAllPendingMappings = async () => {
    if (!hospital || stats.pendingToSave.length === 0) return;
    await onSaveMappings(
      stats.pendingToSave.map((r) => ({
        hospital_id: hospital.id,
        hospital_item_name: r.hospital_item_name,
        sanbe_product_id: r.sanbe_product_id,
        is_ignored: false,
        notes: 'Disimpan dari input Handsontable',
      }))
    );
  };

  const handleIgnoreUnmapped = async () => {
    if (!hospital || stats.unmappedUnique.length === 0) return;
    await onSaveMappings(
      stats.unmappedUnique.map((r) => ({
        hospital_id: hospital.id,
        hospital_item_name: r.hospital_item_name,
        sanbe_product_id: null,
        is_ignored: true,
        notes: 'Ditandai Non-SANBE dari input Handsontable',
      }))
    );
  };

  const handleAddBlankRow = () => {
    onRawRowsChange([
      ...rawRows,
      {
        hospital_item_name: '',
        unit: 1,
        doctor_name: selectedDoctor || '',
        sanbe_product_id: null,
      },
    ]);
  };

  const handleClearGrid = () => {
    onRawRowsChange([]);
    onSelectedDoctorChange('');
  };

  const handleExportExcelTemplate = async () => {
    setExcelBusy(true);
    try {
      const safeRs = (hospital?.code || hospital?.name || 'SANBE').replace(/[^A-Z0-9_-]+/gi, '_');
      const safePeriod = (periodLabel || '').replace(/[^0-9A-Z]+/gi, '-');
      const fname = `INPUT-${safeRs}${safePeriod ? `-${safePeriod}` : ''}.xlsx`;
      await generateInputGridExcel(
        {
          rawRows,
          resolvedRows,
          hospital,
          periodLabel,
          hospitalDoctors,
          doctors,
          products,
        },
        fname
      );
      if (onNotify) {
        onNotify(`Excel input "${fname}" berhasil didownload.`);
      }
    } catch (err) {
      if (onNotify) onNotify(`Gagal export Excel: ${err.message}`, 'error');
    } finally {
      setExcelBusy(false);
    }
  };

  const handleImportExcelFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'xls') {
      if (onNotify) {
        onNotify('Format .xls lama tidak didukung langsung — silakan Save As .xlsx atau copy-paste baris dari Excel.', 'error');
      }
      return;
    }

    setExcelBusy(true);
    try {
      let result;
      if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
        const text = await file.text();
        const sep = text.includes('\t') ? '\t' : text.includes(';') ? ';' : ',';
        const matrix = text
          .split(/\r?\n/)
          .filter((line) => line.trim() !== '')
          .map((line) => line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim()));
        result = parsePastedMatrix(matrix, selectedDoctor);
      } else {
        const buf = await file.arrayBuffer();
        result = await parseInputExcelFile(buf, {
          products,
          fallbackDoctor: selectedDoctor,
        });
      }

      if (!result?.rows?.length) {
        if (onNotify) onNotify('Tidak ditemukan baris data obat yang valid di file Excel.', 'error');
        return;
      }

      onRawRowsChange(result.rows, result.detectedFormat || 'excel_import');
      const docs = Array.from(new Set(result.rows.map((p) => p.doctor_name).filter(Boolean)));
      if (docs.length === 1 && !selectedDoctor) {
        onSelectedDoctorChange(docs[0]);
      }
    } catch (err) {
      if (onNotify) onNotify(`Gagal membaca file Excel: ${err.message}`, 'error');
    } finally {
      setExcelBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-blue-600 p-2 text-white shadow-sm">
              <ClipboardPaste className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Input Data Penjualan via Copy-Paste / Excel (Handsontable)
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Copy baris dari Excel (<kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold">Ctrl+V</kbd>) atau <strong>Export Excel → isi offline → Import Excel (.xlsx)</strong>. Otomatis mencocokkan nama obat via <strong>Fuzzy Matching</strong> dan mendukung banyak dokter sekaligus.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,.tsv,.txt"
              onChange={handleImportExcelFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={excelBusy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Excel
            </button>
            <button
              type="button"
              onClick={handleExportExcelTemplate}
              disabled={excelBusy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={onLoadSamplePdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Muat Contoh PDF 10.26
            </button>
            <button
              type="button"
              onClick={handleAddBlankRow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Baris
            </button>
            <button
              type="button"
              onClick={handleClearGrid}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Bersihkan Tabel
            </button>
          </div>
        </div>
      </div>

      {/* Ringkasan Dokter & Status Mapping (hanya tampil jika ada data/dokter hasil paste/import) */}
      {(detectedDoctorInfo.list.length > 0 || rawRows.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            {detectedDoctorInfo.list.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">
                  Filter Dokter ({detectedDoctorInfo.list.length}):
                </span>
                <SearchableSelect
                  className="w-64"
                  compact={true}
                  value={selectedDoctor}
                  onChange={(val) => onSelectedDoctorChange(val)}
                  placeholder={`Semua Dokter (${detectedDoctorInfo.list.length} Dokter)`}
                  emptyOptionLabel={`Semua Dokter (${detectedDoctorInfo.list.length} Dokter)`}
                  searchPlaceholder="Cari dokter hasil input..."
                  pageSize={15}
                  allowClear={true}
                  options={detectedDoctorInfo.list.map((d) => ({
                    value: d.rawName,
                    label: d.rawName,
                    badge: d.status === 'mapped_to_hospital' ? 'Terdaftar RS' : 'Baru',
                  }))}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {stats.mapped} SANBE
            </span>
            {stats.fuzzyMatched > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 font-medium text-sky-700">
                <Sparkles className="h-3.5 w-3.5" />
                {stats.fuzzyMatched} Auto-Fuzzy
              </span>
            )}
            {stats.unmapped > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5" />
                {stats.unmapped} Obat Belum Dipetakan
              </span>
            )}
            {stats.nonSanbe + stats.ignored > 0 && (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                {stats.nonSanbe + stats.ignored} Non-SANBE/Diabaikan
              </span>
            )}
          </div>
        </div>
      )}

      {/* Banner Dokter Belum Terdaftar di Mapping RS Ini */}
      {detectedDoctorInfo.unregistered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3">
          <div className="text-xs text-indigo-900">
            Ditemukan <strong>{detectedDoctorInfo.unregistered.length}</strong> dokter di hasil paste yang belum masuk daftar dokter praktik di{' '}
            <strong>{hospital?.name}</strong> (sebagian mungkin sudah ada di Master Dokter dari RS lain).
          </div>
          <button
            type="button"
            onClick={() => onRegisterDoctorsToHospital(detectedDoctorInfo.unregistered)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Daftarkan {detectedDoctorInfo.unregistered.length} Dokter ke {hospital?.name}
          </button>
        </div>
      )}

      {/* Action Bar Mapping Obat */}
      {(stats.unmapped > 0 || stats.pendingToSave.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="text-xs text-amber-900">
            {stats.unmapped > 0 ? (
              <span>
                Ada <strong>{stats.unmappedUnique.length}</strong> nama obat unik RS belum terpetakan di{' '}
                <strong>{hospital?.name}</strong>. Pilih pada kolom <em>Master Obat SANBE</em> atau jalankan auto-saran.
              </span>
            ) : (
              <span>
                Ada <strong>{stats.pendingToSave.length}</strong> mapping obat baru yang siap disimpan permanen untuk{' '}
                <strong>{hospital?.name}</strong>.
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stats.unmapped > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleAutoSuggest}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Auto-Saran Mapping
                </button>
                <button
                  type="button"
                  onClick={handleIgnoreUnmapped}
                  disabled={savingMappings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Tandai Sisa Non-SANBE
                </button>
              </>
            )}
            {stats.pendingToSave.length > 0 && (
              <button
                type="button"
                onClick={handleSaveAllPendingMappings}
                disabled={savingMappings}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingMappings
                  ? 'Menyimpan...'
                  : `Simpan ${stats.pendingToSave.length} Mapping ke RS`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Grid Handsontable */}
      <div className="ht-wrapper overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <HotTable
          ref={hotRef}
          data={tableData}
          colHeaders={[
            'Nama Item RS (Paste di sini)',
            'Unit',
            'Dokter',
            'Status',
            'Master Obat SANBE (Mapping)',
            'HNA (Rp)',
            'Value (Rp)',
          ]}
          columns={[
            { type: 'text', width: 270 },
            { type: 'numeric', numericFormat: { pattern: '0,0.##' }, width: 85 },
            { type: 'text', width: 215 },
            {
              type: 'text',
              readOnly: true,
              width: 125,
              renderer: (instance, td, row, col, prop, value) => {
                td.innerText = value || '';
                td.style.fontWeight = '600';
                td.style.textAlign = 'center';
                if (value === 'SANBE (OK)' || value === 'SANBE (Manual)') {
                  td.style.backgroundColor = '#ecfdf5';
                  td.style.color = '#047857';
                } else if (String(value || '').startsWith('Fuzzy ')) {
                  td.style.backgroundColor = '#ecfeff';
                  td.style.color = '#0369a1';
                } else if (value === 'Perlu Mapping') {
                  td.style.backgroundColor = '#fffbeb';
                  td.style.color = '#b45309';
                } else if (value === 'Non-SANBE' || value === 'Diabaikan') {
                  td.style.backgroundColor = '#f1f5f9';
                  td.style.color = '#64748b';
                } else {
                  td.style.backgroundColor = '';
                  td.style.color = '#64748b';
                }
                return td;
              },
            },
            {
              type: 'autocomplete',
              source: productLabels,
              strict: false,
              filter: true,
              visibleRows: 10,
              width: 300,
            },
            {
              type: 'numeric',
              numericFormat: { pattern: '0,0' },
              width: 110,
            },
            {
              type: 'numeric',
              readOnly: true,
              numericFormat: { pattern: '0,0' },
              width: 125,
            },
          ]}
          rowHeaders={true}
          width="100%"
          height={430}
          stretchH="all"
          manualColumnResize={true}
          contextMenu={true}
          beforePaste={handleBeforePaste}
          afterChange={handleAfterChange}
          licenseKey="non-commercial-and-evaluation"
        />
      </div>
    </div>
  );
}
