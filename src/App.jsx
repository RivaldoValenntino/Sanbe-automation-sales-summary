import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Database,
  GitMerge,
  Pill,
  Percent,
  ClipboardList,
  Eye,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Stethoscope,
  History,
  ExternalLink,
} from 'lucide-react';
import {
  bulkUpsertMappings,
  deleteDiscount,
  deleteDoctor,
  deleteHospitalDoctor,
  deleteMapping,
  deleteSalesRecap,
  fetchAllData,
  saveSalesRecap,
  seedSupabaseFromApp,
  upsertDiscount,
  upsertDoctor,
  upsertHospital,
  upsertHospitalDoctor,
  upsertMapping,
  upsertProduct,
} from './lib/dataStore.js';
import {
  buildNioString,
  formatIdNumber,
  normalizeDoctorKey,
  parsePeriodMonthYear,
} from './lib/pasteParser.js';
import {
  buildDoctorRecapItems,
  buildHospitalAllDoctorsRecap,
  calculateRecapTotals,
  resolveGridRows,
} from './lib/recapEngine.js';
import HandsontableInputGrid from './components/HandsontableInputGrid.jsx';
import DiscountRecapPanel from './components/DiscountRecapPanel.jsx';
import ReportPreviewPanel from './components/ReportPreviewPanel.jsx';
import DoctorMappingManager from './components/DoctorMappingManager.jsx';
import MappingManager from './components/MappingManager.jsx';
import MasterProductsManager from './components/MasterProductsManager.jsx';
import DiscountMasterManager from './components/DiscountMasterManager.jsx';
import HistoryManager from './components/HistoryManager.jsx';
import SupabaseGuideModal from './components/SupabaseGuideModal.jsx';
import SearchableSelect from './components/SearchableSelect.jsx';

const SAMPLE_PDF_10_26_ROWS = [
  { hospital_item_name: 'AMOXSAN DROP', satuan_rs: 'BOTOL', unit: 1, doctor_name: 'Sindy Atmadja., dr. M.Ked(Ped), Sp.A', supplier: 'SANBE' },
  { hospital_item_name: 'CINAM 1.5 GRAM INJ', satuan_rs: 'VIAL', unit: 43, doctor_name: 'Sindy Atmadja., dr. M.Ked(Ped), Sp.A', supplier: 'SANBE' },
  { hospital_item_name: 'PUMPITOR 40MG INJ', satuan_rs: 'VIAL', unit: 20, doctor_name: 'Sindy Atmadja., dr. M.Ked(Ped), Sp.A', supplier: 'SANBE' },
  { hospital_item_name: 'SANMOL 500 MG TAB', satuan_rs: 'TABLET', unit: 67, doctor_name: 'Sindy Atmadja., dr. M.Ked(Ped), Sp.A', supplier: 'SANBE' },
  { hospital_item_name: 'SPORETIK 200MG KAPSUL', satuan_rs: 'KAPSUL', unit: 101, doctor_name: 'Sindy Atmadja., dr. M.Ked(Ped), Sp.A', supplier: 'SANBE' },
  { hospital_item_name: 'SPORETIK 100 MG/5 ML DRY SIRUP', satuan_rs: 'BOTOL', unit: 47, doctor_name: 'Sindy Atmadja., dr. M.Ked(Ped), Sp.A', supplier: 'SANBE' },
  { hospital_item_name: 'SANPRIMA SIRUP', satuan_rs: 'BOTOL', unit: 9, doctor_name: 'Sindy Atmadja., dr. M.Ked(Ped), Sp.A', supplier: 'SANBE' },
  { hospital_item_name: 'TREMENZA TABLET', satuan_rs: 'TABLET', unit: 162, doctor_name: 'Sindy Atmadja., dr. M.Ked(Ped), Sp.A', supplier: 'SANBE' },
];

const VALID_TABS = ['workspace', 'history', 'doctors', 'mapping', 'products', 'discounts'];
const VALID_STEPS = ['input', 'discount', 'preview'];

function readRouteFromUrl() {
  if (typeof window === 'undefined') {
    return { tab: 'workspace', step: 'input', rs: '' };
  }
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get('tab') || 'workspace';
  const rawStep = params.get('step') || 'input';
  return {
    tab: VALID_TABS.includes(rawTab) ? rawTab : 'workspace',
    step: VALID_STEPS.includes(rawStep) ? rawStep : 'input',
    rs: params.get('rs') || '',
  };
}

function buildRouteHref(tab, step = '', rs = '') {
  const params = new URLSearchParams();
  if (tab && tab !== 'workspace') params.set('tab', tab);
  else if (tab === 'workspace') params.set('tab', 'workspace');
  if (tab === 'workspace' && step && step !== 'input') params.set('step', step);
  if (rs) params.set('rs', rs);
  const qs = params.toString();
  return qs ? `?${qs}` : '?tab=workspace';
}

export default function App() {
  const initialRoute = useMemo(() => readRouteFromUrl(), []);
  const [loading, setLoading] = useState(true);
  const [dbMode, setDbMode] = useState('local');
  const [products, setProducts] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [mappings, setMappings] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [hospitalDoctors, setHospitalDoctors] = useState([]);
  const [recaps, setRecaps] = useState([]);

  const [mainTab, setMainTab] = useState(initialRoute.tab);
  const [workStep, setWorkStep] = useState(initialRoute.step);
  const [previewMode, setPreviewMode] = useState('single');
  const [guideOpen, setGuideOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // State aktif laporan & komponen concat NIO
  const [selectedHospitalId, setSelectedHospitalId] = useState('');
  const [activeRecapId, setActiveRecapId] = useState(null);
  const [reportTitle, setReportTitle] = useState('MONITOR SALES APOTEK RS MELINDA 2');
  const [nioHospitalCode, setNioHospitalCode] = useState('003R');
  const [doctorSeqCode, setDoctorSeqCode] = useState('031');
  const [teamCode, setTeamCode] = useState('BF1');
  const [nioStaticCode, setNioStaticCode] = useState('A/10');
  const [periodMonth, setPeriodMonth] = useState('11');
  const [periodYear, setPeriodYear] = useState('26');
  const [manualNioOverride, setManualNioOverride] = useState('');

  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [selectedDoctorFilter, setSelectedDoctorFilter] = useState('');
  const [discountPct, setDiscountPct] = useState(10);
  const [footerLeft, setFooterLeft] = useState('');
  const [footerRight, setFooterRight] = useState('');
  const [showDoctorFooter, setShowDoctorFooter] = useState(true);
  const [useShortPdfName, setUseShortPdfName] = useState(true);

  const [filterOptions, setFilterOptions] = useState({
    includeMi: true,
    includeRacikan: true,
    includeJkn: false,
    includeNegativeNet: false,
  });

  const [rawRows, setRawRows] = useState([]);
  const [recapOverridesByDoctor, setRecapOverridesByDoctor] = useState({});
  const [pdfDraftPage, setPdfDraftPage] = useState(null);
  const [savingMappings, setSavingMappings] = useState(false);
  const [savingRecap, setSavingRecap] = useState(false);

  const periodLabel = useMemo(() => {
    const mm = String(periodMonth || '').trim().padStart(2, '0');
    const yy = String(periodYear || '').trim().slice(-2);
    return mm && yy ? `${mm}.${yy}` : `${mm}${yy}`;
  }, [periodMonth, periodYear]);

  const computedNio = useMemo(
    () =>
      buildNioString({
        hospitalCode: nioHospitalCode,
        doctorSeqCode,
        teamCode,
        staticCode: nioStaticCode,
        periodMonth,
        periodYear,
      }),
    [nioHospitalCode, doctorSeqCode, teamCode, nioStaticCode, periodMonth, periodYear]
  );

  const nio = manualNioOverride !== '' ? manualNioOverride : computedNio;

  const showToast = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  const reloadAll = async () => {
    setLoading(true);
    try {
      const data = await fetchAllData();
      setDbMode(data.mode);
      setProducts(data.products);
      setHospitals(data.hospitals);
      setMappings(data.mappings);
      setDiscounts(data.discounts);
      setDoctors(data.doctors || []);
      setHospitalDoctors(data.hospitalDoctors || []);
      setRecaps(data.recaps || []);

      if (!selectedHospitalId && data.hospitals.length > 0) {
        const routeRs = readRouteFromUrl().rs;
        const m2 =
          (routeRs && data.hospitals.find((h) => h.code === routeRs)) ||
          data.hospitals.find((h) => h.code === 'RS_MELINDA_2') ||
          data.hospitals[0];
        setSelectedHospitalId(m2.id);
        setReportTitle(m2.report_title);
        setNioHospitalCode(m2.nio_hospital_code || '003R');
        setTeamCode(m2.default_team_code || 'BF1');
        setDiscountPct(Number(m2.default_user_discount_pct ?? 10));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reloadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const r = readRouteFromUrl();
      setMainTab(r.tab);
      setWorkStep(r.step);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const selectedHospital = useMemo(
    () => hospitals.find((h) => h.id === selectedHospitalId) || hospitals[0] || null,
    [hospitals, selectedHospitalId]
  );

  const navigateRoute = (nextTab, nextStep = workStep, nextRsCode = selectedHospital?.code || '') => {
    setMainTab(nextTab);
    if (nextTab === 'workspace' && nextStep) setWorkStep(nextStep);
    if (typeof window !== 'undefined') {
      const href = buildRouteHref(nextTab, nextStep, nextRsCode);
      if (window.location.search !== href) {
        window.history.pushState(null, '', href);
      }
    }
  };

  const doctorsInSelectedHospital = useMemo(() => {
    const docById = new Map(doctors.map((d) => [d.id, d]));
    const hospCountByDoc = new Map();
    for (const hd of hospitalDoctors) {
      hospCountByDoc.set(hd.doctor_id, (hospCountByDoc.get(hd.doctor_id) || 0) + 1);
    }
    return hospitalDoctors
      .filter((hd) => hd.hospital_id === selectedHospitalId && hd.is_active !== false)
      .map((hd) => ({
        ...hd,
        doctor: docById.get(hd.doctor_id),
        practiceCount: hospCountByDoc.get(hd.doctor_id) || 1,
      }))
      .sort((a, b) =>
        a.hospital_doctor_name.localeCompare(b.hospital_doctor_name, 'id')
      );
  }, [doctors, hospitalDoctors, selectedHospitalId]);

  const handleSelectHospital = (hospitalId) => {
    setSelectedHospitalId(hospitalId);
    setSelectedDoctorId('');
    setSelectedDoctorFilter('');
    setManualNioOverride('');
    setPdfDraftPage(null);
    const hosp = hospitals.find((h) => h.id === hospitalId);
    if (hosp) {
      setReportTitle(hosp.report_title);
      setNioHospitalCode(hosp.nio_hospital_code || '003R');
      setTeamCode(hosp.default_team_code || 'BF1');
      setDiscountPct(Number(hosp.default_user_discount_pct ?? 10));
      setFooterLeft(hosp.footer_left_code || '');
      setFooterRight(hosp.footer_right_code || '');
    }
  };

  const handleSelectMappedDoctor = (doctorId) => {
    setSelectedDoctorId(doctorId);
    setManualNioOverride('');
    setPdfDraftPage(null);
    if (!doctorId) {
      setSelectedDoctorFilter('');
      return;
    }
    const link = doctorsInSelectedHospital.find((hd) => hd.doctor_id === doctorId);
    if (link) {
      setDoctorName(link.hospital_doctor_name);
      setSelectedDoctorFilter(link.hospital_doctor_name);
      setDoctorSeqCode(link.doctor_seq_code || '001');
    }
  };

  const resolvedRows = useMemo(
    () =>
      resolveGridRows({
        gridRows: rawRows,
        hospitalId: selectedHospitalId,
        mappings,
        products,
        doctors,
        hospitalDoctors,
        selectedDoctor: selectedDoctorFilter,
        selectedDoctorId,
        includeMi: filterOptions.includeMi,
        includeJkn: filterOptions.includeJkn,
        includeRacikan: filterOptions.includeRacikan,
      }),
    [
      rawRows,
      selectedHospitalId,
      mappings,
      products,
      doctors,
      hospitalDoctors,
      selectedDoctorFilter,
      selectedDoctorId,
      filterOptions,
    ]
  );

  const activeOverrideKey = useMemo(
    () => normalizeDoctorKey(selectedDoctorFilter || doctorName) || '__DEFAULT__',
    [selectedDoctorFilter, doctorName]
  );

  const recapOverrides = useMemo(
    () => recapOverridesByDoctor[activeOverrideKey] || {},
    [recapOverridesByDoctor, activeOverrideKey]
  );

  const baseRecapItems = useMemo(() => {
    const prevDiscounts = {};
    for (const [pid, ov] of Object.entries(recapOverrides)) {
      if (ov.is_discounted !== undefined) prevDiscounts[pid] = ov.is_discounted;
    }
    return buildDoctorRecapItems({
      resolvedRows,
      hospitalId: selectedHospitalId,
      discounts,
      useShortPdfName,
      previousDiscountSelections: prevDiscounts,
      includeNegativeNet: filterOptions.includeNegativeNet,
    });
  }, [
    resolvedRows,
    selectedHospitalId,
    discounts,
    useShortPdfName,
    recapOverrides,
    filterOptions.includeNegativeNet,
  ]);

  const recapItems = useMemo(() => {
    return baseRecapItems.map((it, idx) => {
      const ov = recapOverrides[it.sanbe_product_id];
      if (!ov) return { ...it, line_no: idx + 1 };
      const hna = ov.hna !== undefined ? Number(ov.hna) : it.hna;
      const unit = ov.unit !== undefined ? Number(ov.unit) : it.unit;
      return {
        ...it,
        line_no: idx + 1,
        item_label: ov.item_label !== undefined ? ov.item_label : it.item_label,
        hna,
        unit,
        value: Math.round(unit * hna),
        is_included: ov.is_included !== undefined ? ov.is_included : it.is_included,
        is_discounted:
          ov.is_discounted !== undefined ? ov.is_discounted : it.is_discounted,
      };
    });
  }, [baseRecapItems, recapOverrides]);

  const hospitalSummary = useMemo(
    () =>
      buildHospitalAllDoctorsRecap({
        gridRows: rawRows,
        hospitalId: selectedHospitalId,
        hospital: selectedHospital,
        mappings,
        products,
        doctors,
        hospitalDoctors,
        discounts,
        discountPct,
        periodLabel,
        teamCode,
        staticCode: nioStaticCode,
        showDoctorFooter,
        useShortPdfName,
        includeMi: filterOptions.includeMi,
        includeJkn: filterOptions.includeJkn,
        includeRacikan: filterOptions.includeRacikan,
        includeNegativeNet: filterOptions.includeNegativeNet,
        perDoctorOverrides: recapOverridesByDoctor,
      }),
    [
      rawRows,
      selectedHospitalId,
      selectedHospital,
      mappings,
      products,
      doctors,
      hospitalDoctors,
      discounts,
      discountPct,
      periodLabel,
      teamCode,
      nioStaticCode,
      showDoctorFooter,
      useShortPdfName,
      filterOptions,
      recapOverridesByDoctor,
    ]
  );

  const handleRecapItemsChange = (nextItems) => {
    const nextDocOverrides = { ...(recapOverridesByDoctor[activeOverrideKey] || {}) };
    for (const it of nextItems) {
      nextDocOverrides[it.sanbe_product_id] = {
        item_label: it.item_label,
        hna: it.hna,
        unit: it.unit,
        is_included: it.is_included,
        is_discounted: it.is_discounted,
      };
    }
    setRecapOverridesByDoctor((prev) => ({
      ...prev,
      [activeOverrideKey]: nextDocOverrides,
    }));
    setPdfDraftPage(null);
  };

  const totals = useMemo(
    () => calculateRecapTotals(recapItems, discountPct),
    [recapItems, discountPct]
  );

  const generatedPage = useMemo(() => {
    const visible = recapItems
      .filter((it) => it.is_included !== false)
      .map((it, idx) => ({ ...it, line_no: idx + 1 }));
    const effectiveDoctor = doctorName || selectedDoctorFilter || 'Dokter';
    return {
      reportTitle,
      nio,
      periodLabel,
      doctorName: effectiveDoctor,
      showDoctorFooter,
      doctorFooterText: effectiveDoctor,
      items: visible,
      totalValue: totals.totalValue,
      totalBt: totals.totalBt,
      footerLeft,
      footerRight,
    };
  }, [
    recapItems,
    reportTitle,
    nio,
    periodLabel,
    doctorName,
    selectedDoctorFilter,
    showDoctorFooter,
    totals,
    footerLeft,
    footerRight,
  ]);

  const activePdfPage = pdfDraftPage || generatedPage;

  const handleRawRowsChange = (nextRows, detectedFormat) => {
    setRawRows(nextRows);
    setPdfDraftPage(null);
    if (nextRows.length === 0) {
      setRecapOverridesByDoctor({});
    } else if (detectedFormat && detectedFormat !== 'empty') {
      const uniqueDocs = new Set(
        nextRows.map((r) => normalizeDoctorKey(r.doctor_name)).filter(Boolean)
      );
      if (uniqueDocs.size > 1) {
        setPreviewMode('hospital');
      }
      const formatLabel =
        detectedFormat === 'excel_template'
          ? 'Template Input Excel'
          : detectedFormat === 'excel_import'
          ? 'Import File Excel'
          : detectedFormat === 'melinda3_full'
          ? 'Format Excel Melinda 3 (full baris)'
          : detectedFormat === 'melinda12_full'
          ? 'Format Excel Melinda 1/2 (full baris)'
          : `Tabel ${detectedFormat.replace('_cols', ' kolom')}`;
      showToast(`Berhasil memuat ${nextRows.length} baris (${formatLabel}${uniqueDocs.size > 1 ? ` · ${uniqueDocs.size} dokter` : ''}).`);
    }
  };

  const handleLoadSamplePdf = () => {
    const m2 = hospitals.find((h) => h.code === 'RS_MELINDA_2') || hospitals[0];
    if (m2) {
      setSelectedHospitalId(m2.id);
      setReportTitle(m2.report_title);
      setNioHospitalCode(m2.nio_hospital_code || '003R');
      setTeamCode(m2.default_team_code || 'BF1');
    }
    const sindyLink = hospitalDoctors.find(
      (hd) =>
        hd.hospital_id === m2?.id &&
        normalizeDoctorKey(hd.hospital_doctor_name) === 'SINDY ATMADJA'
    );
    setActiveRecapId(null);
    setPeriodMonth('10');
    setPeriodYear('26');
    setDoctorSeqCode(sindyLink?.doctor_seq_code || '031');
    setNioStaticCode('A/10');
    setManualNioOverride('');
    setSelectedDoctorId(sindyLink?.doctor_id || '');
    setDoctorName(sindyLink?.hospital_doctor_name || 'Sindy Atmadja., dr. M.Ked(Ped), Sp.A');
    setSelectedDoctorFilter('');
    setDiscountPct(10);
    setShowDoctorFooter(true);
    setPreviewMode('single');
    setPdfDraftPage(null);
    setRawRows(SAMPLE_PDF_10_26_ROWS);
    setRecapOverridesByDoctor({
      'SINDY ATMADJA': {
        18: { is_discounted: true },
        65: { is_discounted: true },
        189: { is_discounted: true },
        248: { is_discounted: true },
        287: { is_discounted: true },
        289: { is_discounted: true },
        260: { is_discounted: true },
        308: { is_discounted: true },
      },
    });
    showToast('Contoh data 003R 031/BF1/A/10/10/26 dimuat — siap cek Step 2 & Preview PDF!');
  };

  const handleSaveDoctor = async (doc) => {
    const saved = await upsertDoctor(doc);
    setDoctors((prev) => {
      const idx = prev.findIndex((d) => d.id === saved.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [...prev, saved];
    });
    showToast(`Master dokter "${saved.full_name}" disimpan.`);
    return saved;
  };

  const handleDeleteDoctor = async (id) => {
    await deleteDoctor(id);
    setDoctors((prev) => prev.filter((d) => d.id !== id));
    setHospitalDoctors((prev) => prev.filter((hd) => hd.doctor_id !== id));
    showToast('Dokter dihapus dari master.');
  };

  const handleSaveHospitalDoctor = async (link) => {
    const saved = await upsertHospitalDoctor(link);
    setHospitalDoctors((prev) => {
      const idx = prev.findIndex(
        (hd) => hd.hospital_id === saved.hospital_id && hd.doctor_id === saved.doctor_id
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [...prev, saved];
    });
    if (saved.hospital_id === selectedHospitalId && saved.doctor_id === selectedDoctorId) {
      setDoctorSeqCode(saved.doctor_seq_code || '001');
    }
    showToast(`Mapping dokter di RS disimpan.`);
    return saved;
  };

  const handleDeleteHospitalDoctor = async (id) => {
    await deleteHospitalDoctor(id);
    setHospitalDoctors((prev) => prev.filter((hd) => hd.id !== id));
    showToast('Dokter dilepas dari RS.');
  };

  const handleRegisterDoctorsToHospital = async (unregisteredList) => {
    if (!selectedHospital) return;
    let nextSeq = doctorsInSelectedHospital.length + 1;
    let count = 0;
    for (const item of unregisteredList) {
      let doc = item.doctor;
      if (!doc) {
        doc = await handleSaveDoctor({
          full_name: item.rawName,
          normalized_key: item.canonicalKey,
        });
      }
      const seqStr = String(nextSeq++).padStart(3, '0');
      await handleSaveHospitalDoctor({
        hospital_id: selectedHospital.id,
        doctor_id: doc.id,
        hospital_doctor_name: item.rawName,
        doctor_seq_code: seqStr,
        nio_template: `${selectedHospital.nio_hospital_code || '003R'} ${seqStr}/${teamCode || 'BF1'}/${nioStaticCode || 'A/10'}`,
      });
      count += 1;
    }
    showToast(`${count} dokter berhasil didaftarkan ke ${selectedHospital.name}.`);
  };

  const handleSaveMappingsBulk = async (items) => {
    setSavingMappings(true);
    try {
      const savedList = await bulkUpsertMappings(items);
      setMappings((prev) => {
        const next = [...prev];
        for (const s of savedList) {
          const idx = next.findIndex(
            (x) =>
              x.hospital_id === s.hospital_id &&
              x.normalized_name === s.normalized_name
          );
          if (idx >= 0) next[idx] = s;
          else next.push(s);
        }
        return next;
      });
      showToast(`${savedList.length} mapping obat RS berhasil disimpan.`);
    } catch (err) {
      showToast(`Gagal menyimpan mapping: ${err.message}`, 'error');
    } finally {
      setSavingMappings(false);
    }
  };

  const handleSaveSingleMapping = async (payload) => {
    try {
      const saved = await upsertMapping(payload);
      setMappings((prev) => {
        const idx = prev.findIndex(
          (x) =>
            x.hospital_id === saved.hospital_id &&
            x.normalized_name === saved.normalized_name
        );
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [...prev, saved];
      });
      showToast(`Mapping "${saved.hospital_item_name}" disimpan.`);
    } catch (err) {
      showToast(`Gagal menyimpan mapping: ${err.message}`, 'error');
    }
  };

  const handleDeleteMapping = async (id) => {
    await deleteMapping(id);
    setMappings((prev) => prev.filter((m) => m.id !== id));
    showToast('Mapping dihapus.');
  };

  const handleSaveProduct = async (prod) => {
    const saved = await upsertProduct(prod);
    setProducts((prev) => {
      const idx = prev.findIndex((p) => p.id === saved.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [...prev, saved].sort((a, b) => a.no_urut - b.no_urut);
    });
    showToast(`Master obat "${saved.nama_obat}" disimpan.`);
  };

  const handleSaveHospital = async (hosp) => {
    const saved = await upsertHospital(hosp);
    setHospitals((prev) => {
      const idx = prev.findIndex((h) => h.id === saved.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [...prev, saved];
    });
    if (saved.id === selectedHospitalId) {
      setReportTitle(saved.report_title);
      setNioHospitalCode(saved.nio_hospital_code || '003R');
      setTeamCode(saved.default_team_code || 'BF1');
      setDiscountPct(Number(saved.default_user_discount_pct ?? 10));
    }
    showToast(`Data RS "${saved.name}" disimpan.`);
    return saved;
  };

  const handleSaveDiscount = async (disc) => {
    const saved = await upsertDiscount(disc);
    setDiscounts((prev) => {
      const idx = prev.findIndex((d) => d.id === saved.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [...prev, saved];
    });
    showToast(`Aturan diskon "${saved.discount_item_name}" disimpan.`);
  };

  const handleDeleteDiscount = async (id) => {
    await deleteDiscount(id);
    setDiscounts((prev) => prev.filter((d) => d.id !== id));
    showToast('Aturan diskon dihapus.');
  };

  const handleSaveRecapFromActivePage = async (pageToSave) => {
    const targetPage = pageToSave || activePdfPage;
    if (!targetPage?.items?.length) return;
    setSavingRecap(true);
    try {
      const saved = await saveSalesRecap(
        {
          id: activeRecapId,
          hospital_id: selectedHospitalId,
          doctor_id: selectedDoctorId || null,
          doctor_name: targetPage.doctorName || doctorName || 'Dokter',
          period_label: targetPage.periodLabel || periodLabel,
          nio: targetPage.nio || nio,
          discount_pct: discountPct,
          total_value: targetPage.totalValue,
          total_discounted_base: totals.discountedBase,
          total_bt: targetPage.totalBt,
          footer_left: targetPage.footerLeft || '',
          footer_right: targetPage.footerRight || '',
          show_doctor_footer: targetPage.showDoctorFooter !== false,
          doctor_footer_text: targetPage.doctorFooterText || targetPage.doctorName || '',
          raw_paste_rows: rawRows,
        },
        targetPage.items
      );
      setActiveRecapId(saved.id);
      setRecaps((prev) => {
        const idx = prev.findIndex((r) => r.id === saved.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [saved, ...prev];
      });
      showToast('Rekap & hasil edit PDF berhasil disimpan ke riwayat!');
    } catch (err) {
      showToast(`Gagal menyimpan rekap: ${err.message}`, 'error');
    } finally {
      setSavingRecap(false);
    }
  };

  const handleSaveAllHospitalRecaps = async () => {
    const list = hospitalSummary?.doctorRecaps || [];
    if (list.length === 0) return;
    setSavingRecap(true);
    try {
      const savedList = [];
      for (const d of list) {
        const docRows = rawRows.filter(
          (r) =>
            !r.doctor_name ||
            normalizeDoctorKey(r.doctor_name) === normalizeDoctorKey(d.doctor_name) ||
            r.doctor_name === d.doctor_name
        );
        const saved = await saveSalesRecap(
          {
            hospital_id: selectedHospitalId,
            doctor_id: d.doctor_id || null,
            doctor_name: d.doctor_name,
            period_label: periodLabel,
            nio: d.nio || nio,
            discount_pct: discountPct,
            total_value: d.totalValue,
            total_discounted_base: d.discountedBase,
            total_bt: d.totalBt,
            footer_left: footerLeft,
            footer_right: footerRight,
            show_doctor_footer: showDoctorFooter,
            doctor_footer_text: d.doctor_name,
            raw_paste_rows: docRows,
          },
          d.items
        );
        savedList.push(saved);
      }
      setRecaps((prev) => [...savedList, ...prev]);
      showToast(`Berhasil menyimpan ${savedList.length} rekap dokter untuk ${selectedHospital?.name}!`);
    } catch (err) {
      showToast(`Gagal menyimpan batch rekap: ${err.message}`, 'error');
    } finally {
      setSavingRecap(false);
    }
  };

  const handleLoadSavedRecap = (recap) => {
    setActiveRecapId(recap.id);
    handleSelectHospital(recap.hospital_id);
    setSelectedDoctorId(recap.doctor_id || '');
    setDoctorName(recap.doctor_name || '');
    setSelectedDoctorFilter('');
    const { month, year } = parsePeriodMonthYear(recap.period_label);
    if (month) setPeriodMonth(month);
    if (year) setPeriodYear(year);
    setManualNioOverride(recap.nio || '');
    setDiscountPct(Number(recap.discount_pct ?? 10));
    setFooterLeft(recap.footer_left || '');
    setFooterRight(recap.footer_right || '');
    setShowDoctorFooter(recap.show_doctor_footer !== false);

    if (Array.isArray(recap.raw_paste_rows) && recap.raw_paste_rows.length > 0) {
      setRawRows(recap.raw_paste_rows);
    } else {
      setRawRows(
        (recap.items || []).map((it) => ({
          hospital_item_name: it.source_items?.[0] || it.item_label,
          satuan_rs: '',
          unit: Number(it.unit || 0),
          doctor_name: recap.doctor_name || '',
          supplier: 'SANBE',
          sanbe_product_id: it.sanbe_product_id,
        }))
      );
    }

    const overrides = {};
    for (const it of recap.items || []) {
      if (it.sanbe_product_id) {
        overrides[it.sanbe_product_id] = {
          item_label: it.item_label,
          hna: Number(it.hna || 0),
          unit: Number(it.unit || 0),
          is_included: true,
          is_discounted: Boolean(it.is_discounted),
        };
      }
    }
    const docOverrideKey = normalizeDoctorKey(recap.doctor_name) || '__DEFAULT__';
    setRecapOverridesByDoctor({ [docOverrideKey]: overrides });
    setPdfDraftPage(null);
    setMainTab('workspace');
    setPreviewMode('single');
    setWorkStep('preview');
    showToast(`Rekap "${recap.doctor_name} (${recap.period_label})" dimuat.`);
  };

  const handleDeleteSavedRecap = async (id) => {
    await deleteSalesRecap(id);
    setRecaps((prev) => prev.filter((r) => r.id !== id));
    if (activeRecapId === id) setActiveRecapId(null);
    showToast('Rekap tersimpan dihapus.');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                SANBE Monitor Sales &amp; Rekap BT
              </h1>
              <p className="text-[11px] text-slate-500">
                NIO Otomatis · Mapping RS–Dokter · Handsontable · Editable PDF &amp; Excel
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'workspace', label: 'Rekap & Generate PDF', icon: ClipboardList },
              { id: 'history', label: `Riwayat Rekap (${recaps.length})`, icon: History },
              { id: 'doctors', label: 'Mapping Dokter & RS', icon: Stethoscope },
              { id: 'mapping', label: 'Mapping Obat RS', icon: GitMerge },
              { id: 'products', label: 'Master Obat SANBE', icon: Pill },
              { id: 'discounts', label: 'Master Diskon & RS', icon: Percent },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = mainTab === tab.id;
              const rsParam = selectedHospital?.code || '';
              const href = buildRouteHref(tab.id, tab.id === 'workspace' ? workStep : '', rsParam);
              return (
                <div
                  key={tab.id}
                  className={`inline-flex items-center rounded-lg transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <a
                    href={href}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                        e.preventDefault();
                        navigateRoute(tab.id);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 py-2 pl-3 pr-1.5 text-xs font-semibold"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </a>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Buka "${tab.label}" di Tab Baru`}
                    className={`rounded-r-lg py-2 pl-1 pr-2 transition ${
                      active
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className={`ml-1 inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
                dbMode === 'supabase'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              {dbMode === 'supabase'
                ? 'Supabase Terhubung'
                : dbMode === 'supabase_unseeded'
                ? 'Supabase (Belum Seed)'
                : 'Mode Lokal · Setup Supabase'}
            </button>
          </nav>
        </div>
      </header>

      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg">
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Memuat master data SANBE, rumah sakit, dan dokter...
          </div>
        ) : mainTab === 'workspace' ? (
          <div className="space-y-5">
            {/* Identitas Laporan & Otomatisasi Concat NIO */}
            <section className="no-print space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    Rumah Sakit
                  </label>
                  <SearchableSelect
                    className="mt-1"
                    value={selectedHospitalId}
                    onChange={(val) => handleSelectHospital(val)}
                    placeholder="-- Pilih Rumah Sakit --"
                    searchPlaceholder="Cari rumah sakit..."
                    pageSize={10}
                    options={hospitals.map((h) => ({
                      value: h.id,
                      label: `${h.is_priority ? '★ ' : ''}${h.name}`,
                      sublabel: `${h.nio_hospital_code || '003R'} · Default BT ${h.default_user_discount_pct}%`,
                    }))}
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    Dokter Praktik di RS Ini ({doctorsInSelectedHospital.length})
                  </label>
                  <SearchableSelect
                    className="mt-1"
                    value={selectedDoctorId}
                    onChange={(val) => handleSelectMappedDoctor(val)}
                    placeholder="-- Pilih / Input Manual di Bawah --"
                    emptyOptionLabel="-- Input Manual di Bawah --"
                    searchPlaceholder="Cari nama dokter atau kode urut..."
                    pageSize={15}
                    allowClear={true}
                    options={doctorsInSelectedHospital.map((hd) => ({
                      value: hd.doctor_id,
                      label: hd.hospital_doctor_name,
                      sublabel: hd.doctor?.specialty || '',
                      badge: `${hd.doctor_seq_code || '001'}${hd.practiceCount > 1 ? ` · ${hd.practiceCount} RS` : ''}`,
                    }))}
                  />
                  <input
                    type="text"
                    value={doctorName}
                    onChange={(e) => {
                      setDoctorName(e.target.value);
                      setSelectedDoctorId('');
                      setPdfDraftPage(null);
                    }}
                    placeholder="Atau ketik nama dokter..."
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="md:col-span-5">
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    Judul Header PDF
                  </label>
                  <input
                    type="text"
                    value={reportTitle}
                    onChange={(e) => {
                      setReportTitle(e.target.value);
                      setPdfDraftPage(null);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Baris Generator Otomatis NIO + Header Periode UNIT/VALUE */}
              <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3 md:grid-cols-12">
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">
                    Kode RS
                  </label>
                  <input
                    type="text"
                    value={nioHospitalCode}
                    onChange={(e) => {
                      setNioHospitalCode(e.target.value.toUpperCase());
                      setManualNioOverride('');
                      setPdfDraftPage(null);
                    }}
                    placeholder="003R"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900"
                  />
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">
                    Urut Dr
                  </label>
                  <input
                    type="text"
                    value={doctorSeqCode}
                    onChange={(e) => {
                      setDoctorSeqCode(e.target.value.toUpperCase());
                      setManualNioOverride('');
                      setPdfDraftPage(null);
                    }}
                    placeholder="031"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs font-bold text-blue-700"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">
                    Kode Tim
                  </label>
                  <input
                    type="text"
                    value={teamCode}
                    onChange={(e) => {
                      setTeamCode(e.target.value.toUpperCase());
                      setManualNioOverride('');
                      setPdfDraftPage(null);
                    }}
                    placeholder="BF1"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900"
                  />
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">
                    Statis
                  </label>
                  <input
                    type="text"
                    value={nioStaticCode}
                    onChange={(e) => {
                      setNioStaticCode(e.target.value.toUpperCase());
                      setManualNioOverride('');
                      setPdfDraftPage(null);
                    }}
                    placeholder="A/10"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs font-semibold text-slate-700"
                  />
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">
                    Bulan
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    value={periodMonth}
                    onChange={(e) => {
                      setPeriodMonth(e.target.value);
                      setManualNioOverride('');
                      setPdfDraftPage(null);
                    }}
                    placeholder="10"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs font-bold text-slate-900"
                  />
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">
                    Tahun
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    value={periodYear}
                    onChange={(e) => {
                      setPeriodYear(e.target.value);
                      setManualNioOverride('');
                      setPdfDraftPage(null);
                    }}
                    placeholder="26"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs font-bold text-slate-900"
                  />
                </div>
                <div className="col-span-2 md:col-span-4">
                  <label className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-500">
                    <span>NIO Otomatis (Header: {periodLabel})</span>
                    {manualNioOverride !== '' && (
                      <button
                        type="button"
                        onClick={() => setManualNioOverride('')}
                        className="text-blue-600 hover:underline"
                      >
                        Reset Auto
                      </button>
                    )}
                  </label>
                  <input
                    type="text"
                    value={nio}
                    onChange={(e) => {
                      setManualNioOverride(e.target.value);
                      setPdfDraftPage(null);
                    }}
                    className="mt-1 w-full rounded border border-blue-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Step Tabs */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                <a
                  href={buildRouteHref('workspace', 'input', selectedHospital?.code || '')}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      e.preventDefault();
                      navigateRoute('workspace', 'input');
                    }
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                    workStep === 'input'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <ClipboardList className="h-4 w-4" />
                  1. Paste / Import Excel (Handsontable)
                </a>
                <a
                  href={buildRouteHref('workspace', 'discount', selectedHospital?.code || '')}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      e.preventDefault();
                      navigateRoute('workspace', 'discount');
                    }
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                    workStep === 'discount'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Calculator className="h-4 w-4" />
                  2. Rekap &amp; Pilih Diskon BT ({recapItems.length} item)
                </a>
                <a
                  href={buildRouteHref('workspace', 'preview', selectedHospital?.code || '')}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      e.preventDefault();
                      navigateRoute('workspace', 'preview');
                    }
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                    workStep === 'preview'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Eye className="h-4 w-4" />
                  3. Web Preview (Editable), PDF &amp; Excel
                </a>
              </div>

              <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs shadow-sm">
                <div>
                  <span className="text-slate-500">TOTAL: </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatIdNumber(activePdfPage.totalValue)}
                  </span>
                </div>
                <div className="h-4 w-px bg-slate-200" />
                <div>
                  <span className="text-slate-500">TOTAL BT ({discountPct}%): </span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatIdNumber(activePdfPage.totalBt)}
                  </span>
                </div>
              </div>
            </div>

            {workStep === 'input' && (
              <HandsontableInputGrid
                rawRows={rawRows}
                onRawRowsChange={handleRawRowsChange}
                resolvedRows={resolvedRows}
                products={products}
                hospital={selectedHospital}
                periodLabel={periodLabel}
                doctors={doctors}
                hospitalDoctors={hospitalDoctors}
                selectedDoctor={selectedDoctorFilter}
                onSelectedDoctorChange={(doc) => {
                  setSelectedDoctorFilter(doc);
                  setPdfDraftPage(null);
                  if (doc) {
                    setDoctorName(doc);
                    const matchedLink = doctorsInSelectedHospital.find(
                      (hd) =>
                        normalizeDoctorKey(hd.hospital_doctor_name) === normalizeDoctorKey(doc) ||
                        (hd.normalized_aliases || []).includes(doc.toUpperCase())
                    );
                    if (matchedLink) {
                      setSelectedDoctorId(matchedLink.doctor_id);
                      setDoctorSeqCode(matchedLink.doctor_seq_code || '001');
                    } else {
                      setSelectedDoctorId('');
                    }
                  } else {
                    setSelectedDoctorId('');
                  }
                }}
                onSaveMappings={handleSaveMappingsBulk}
                onRegisterDoctorsToHospital={handleRegisterDoctorsToHospital}
                onLoadSamplePdf={handleLoadSamplePdf}
                onNotify={showToast}
                savingMappings={savingMappings}
              />
            )}

            {workStep === 'discount' && (
              <DiscountRecapPanel
                recapItems={recapItems}
                onRecapItemsChange={handleRecapItemsChange}
                hospitalSummary={hospitalSummary}
                discountPct={discountPct}
                onDiscountPctChange={(val) => {
                  setDiscountPct(val);
                  setPdfDraftPage(null);
                }}
                useShortPdfName={useShortPdfName}
                onToggleShortPdfName={(val) => {
                  setUseShortPdfName(val);
                  setPdfDraftPage(null);
                }}
                hospital={selectedHospital}
                doctorName={doctorName || selectedDoctorFilter || 'Dokter'}
                periodLabel={periodLabel}
                footerLeft={footerLeft}
                footerRight={footerRight}
                onFooterLeftChange={(val) => {
                  setFooterLeft(val);
                  setPdfDraftPage(null);
                }}
                onFooterRightChange={(val) => {
                  setFooterRight(val);
                  setPdfDraftPage(null);
                }}
                onSelectDoctorForDetail={(d) => {
                  setSelectedDoctorId(d.doctor_id || '');
                  setDoctorName(d.doctor_name);
                  setSelectedDoctorFilter(d.doctor_name);
                  if (d.doctor_seq_code) setDoctorSeqCode(d.doctor_seq_code);
                  setManualNioOverride('');
                  setPdfDraftPage(null);
                }}
                onSaveRecap={() => handleSaveRecapFromActivePage(generatedPage)}
                onSaveAllHospitalRecaps={handleSaveAllHospitalRecaps}
                savingRecap={savingRecap}
                onGoToPreview={(mode) => {
                  setPreviewMode(mode || 'single');
                  setWorkStep('preview');
                }}
              />
            )}

            {workStep === 'preview' && (
              <ReportPreviewPanel
                previewMode={previewMode}
                onPreviewModeChange={setPreviewMode}
                currentPage={activePdfPage}
                hasManualPdfEdits={Boolean(pdfDraftPage)}
                onUpdatePdfPage={(nextPage) => setPdfDraftPage(nextPage)}
                onResetPdfEdits={() => setPdfDraftPage(null)}
                onSaveEditedPdfToHistory={() => handleSaveRecapFromActivePage(activePdfPage)}
                onSaveAllHospitalRecaps={handleSaveAllHospitalRecaps}
                savingRecap={savingRecap}
                discountPct={discountPct}
                hospitalSummary={hospitalSummary}
                hospital={selectedHospital}
                periodLabel={periodLabel}
                showDoctorFooter={showDoctorFooter}
                onToggleDoctorFooter={(val) => {
                  setShowDoctorFooter(val);
                  setPdfDraftPage(null);
                }}
                footerLeft={footerLeft}
                footerRight={footerRight}
                savedRecaps={recaps}
                hospitals={hospitals}
                onLoadSavedRecap={handleLoadSavedRecap}
                onDeleteSavedRecap={handleDeleteSavedRecap}
              />
            )}
          </div>
        ) : mainTab === 'history' ? (
          <HistoryManager
            savedRecaps={recaps}
            hospitals={hospitals}
            onLoadSavedRecap={handleLoadSavedRecap}
            onDeleteSavedRecap={handleDeleteSavedRecap}
          />
        ) : mainTab === 'doctors' ? (
          <DoctorMappingManager
            hospitals={hospitals}
            selectedHospitalId={selectedHospitalId}
            onSelectHospitalId={handleSelectHospital}
            doctors={doctors}
            hospitalDoctors={hospitalDoctors}
            onSaveDoctor={handleSaveDoctor}
            onDeleteDoctor={handleDeleteDoctor}
            onSaveHospitalDoctor={handleSaveHospitalDoctor}
            onDeleteHospitalDoctor={handleDeleteHospitalDoctor}
          />
        ) : mainTab === 'mapping' ? (
          <MappingManager
            hospitals={hospitals}
            selectedHospitalId={selectedHospitalId}
            onSelectHospitalId={handleSelectHospital}
            products={products}
            mappings={mappings}
            onSaveMapping={handleSaveSingleMapping}
            onDeleteMapping={handleDeleteMapping}
          />
        ) : mainTab === 'products' ? (
          <MasterProductsManager products={products} onSaveProduct={handleSaveProduct} />
        ) : (
          <DiscountMasterManager
            hospitals={hospitals}
            selectedHospitalId={selectedHospitalId}
            onSelectHospitalId={handleSelectHospital}
            discounts={discounts}
            products={products}
            onSaveHospital={handleSaveHospital}
            onSaveDiscount={handleSaveDiscount}
            onDeleteDiscount={handleDeleteDiscount}
          />
        )}
      </main>

      <SupabaseGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        dbMode={dbMode}
        onSeedSupabase={async () => {
          await seedSupabaseFromApp();
          await reloadAll();
        }}
      />
    </div>
  );
}
