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
  Building2,
} from 'lucide-react';
import {
  bulkUpsertMappings,
  deleteDiscount,
  deleteDoctor,
  deleteHospitalDoctor,
  deleteIgnoredMappingsByHospital,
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
  buildHospitalAllDoctorsRecap,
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
  const [guideOpen, setGuideOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // State aktif laporan per Rumah Sakit (default kosong saat awal buka tanpa parameter ?rs=)
  const [selectedHospitalId, setSelectedHospitalId] = useState('');
  const [adminHospitalId, setAdminHospitalId] = useState('');
  const [activeRecapId, setActiveRecapId] = useState(null);
  const [reportTitle, setReportTitle] = useState('MONITOR SALES APOTEK');
  const [nioHospitalCode, setNioHospitalCode] = useState('');
  const [teamCode, setTeamCode] = useState('BF1');
  const [nioStaticCode, setNioStaticCode] = useState('A/10');
  const [periodMonth, setPeriodMonth] = useState('11');
  const [periodYear, setPeriodYear] = useState('26');

  const [activeDiscountDoctorKey, setActiveDiscountDoctorKey] = useState('');
  const [discountPct, setDiscountPct] = useState(10);
  const [footerLeft, setFooterLeft] = useState('');
  const [footerRight, setFooterRight] = useState('');
  const [showDoctorFooter, setShowDoctorFooter] = useState(false);
  const [useShortPdfName, setUseShortPdfName] = useState(true);

  const [filterOptions] = useState({
    includeMi: true,
    includeRacikan: true,
    includeJkn: false,
    includeNegativeNet: false,
  });

  const [rawRows, setRawRows] = useState([]);
  const [recapOverridesByDoctor, setRecapOverridesByDoctor] = useState({});
  const [pdfDraftPagesByDoctor, setPdfDraftPagesByDoctor] = useState({});
  const [savingMappings, setSavingMappings] = useState(false);
  const [savingRecap, setSavingRecap] = useState(false);

  const periodLabel = useMemo(() => {
    const mm = String(periodMonth || '').trim().padStart(2, '0');
    const yy = String(periodYear || '').trim().slice(-2);
    return mm && yy ? `${mm}.${yy}` : `${mm}${yy}`;
  }, [periodMonth, periodYear]);

  const nioPatternPreview = useMemo(
    () =>
      buildNioString({
        hospitalCode: nioHospitalCode,
        doctorSeqCode: '[Urut Dr]',
        teamCode,
        staticCode: nioStaticCode,
        periodMonth,
        periodYear,
      }),
    [nioHospitalCode, teamCode, nioStaticCode, periodMonth, periodYear]
  );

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

      if (data.hospitals.length > 0) {
        const routeRs = readRouteFromUrl().rs;
        const routeHosp = routeRs ? data.hospitals.find((h) => h.code === routeRs) : null;
        if (!selectedHospitalId && routeHosp) {
          setSelectedHospitalId(routeHosp.id);
          setAdminHospitalId(routeHosp.id);
          setReportTitle(routeHosp.report_title);
          setNioHospitalCode(routeHosp.nio_hospital_code || '003R');
          setTeamCode(routeHosp.default_team_code || 'BF1');
          setDiscountPct(Number(routeHosp.default_user_discount_pct ?? 10));
        } else if (!adminHospitalId) {
          const defaultAdminHosp =
            data.hospitals.find((h) => h.code === 'RS_MELINDA_2') || data.hospitals[0];
          if (defaultAdminHosp) setAdminHospitalId(defaultAdminHosp.id);
        }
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
    () => hospitals.find((h) => h.id === selectedHospitalId) || null,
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
    if (!selectedHospitalId) return [];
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
    const nextId = hospitalId || '';
    const changed = nextId !== selectedHospitalId;
    setSelectedHospitalId(nextId);
    if (nextId) setAdminHospitalId(nextId);
    if (changed) {
      setRawRows([]);
      setRecapOverridesByDoctor({});
      setPdfDraftPagesByDoctor({});
      setActiveDiscountDoctorKey('');
      setActiveRecapId(null);
    }
    const hosp = hospitals.find((h) => h.id === nextId);
    if (hosp) {
      setReportTitle(hosp.report_title);
      setNioHospitalCode(hosp.nio_hospital_code || '003R');
      setTeamCode(hosp.default_team_code || 'BF1');
      setDiscountPct(Number(hosp.default_user_discount_pct ?? 10));
      setFooterLeft(hosp.footer_left_code || '');
      setFooterRight(hosp.footer_right_code || '');
    } else {
      setReportTitle('MONITOR SALES APOTEK');
      setNioHospitalCode('');
      setTeamCode('BF1');
      setDiscountPct(10);
      setFooterLeft('');
      setFooterRight('');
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
        selectedDoctor: '',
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
      filterOptions,
    ]
  );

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
        preResolvedRows: resolvedRows,
      }),
    [
      rawRows,
      resolvedRows,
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

  const handleDoctorItemsChange = (docKey, nextItems) => {
    const nextDocOverrides = { ...(recapOverridesByDoctor[docKey] || {}) };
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
      [docKey]: nextDocOverrides,
    }));
    setPdfDraftPagesByDoctor((prev) => {
      if (!prev[docKey]) return prev;
      const copy = { ...prev };
      delete copy[docKey];
      return copy;
    });
  };

  const doctorPages = useMemo(() => {
    return (hospitalSummary?.doctorRecaps || []).map((d) => {
      const basePage = {
        key: d.key,
        canonicalKey: d.canonicalKey || d.key,
        reportTitle,
        nio: d.nio,
        periodLabel,
        doctor_id: d.doctor_id,
        doctorName: d.doctor_name,
        doctor_seq_code: d.doctor_seq_code,
        showDoctorFooter,
        doctorFooterText: d.doctor_name,
        items: d.items,
        totalValue: d.totalValue,
        totalBt: d.totalBt,
        discountedBase: d.discountedBase,
        footerLeft,
        footerRight,
        hasManualEdits: false,
      };
      const draft =
        pdfDraftPagesByDoctor[d.key] ||
        (d.canonicalKey ? pdfDraftPagesByDoctor[d.canonicalKey] : null);
      return draft ? { ...draft, key: d.key, canonicalKey: d.canonicalKey || d.key, hasManualEdits: true } : basePage;
    });
  }, [
    hospitalSummary,
    pdfDraftPagesByDoctor,
    reportTitle,
    periodLabel,
    showDoctorFooter,
    footerLeft,
    footerRight,
  ]);

  const workspaceGrandTotals = useMemo(
    () => ({
      totalValue: doctorPages.reduce((s, p) => s + Number(p.totalValue || 0), 0),
      totalBt: doctorPages.reduce((s, p) => s + Number(p.totalBt || 0), 0),
    }),
    [doctorPages]
  );

  const handleRawRowsChange = (nextRows, detectedFormat) => {
    setRawRows(nextRows);
    setPdfDraftPagesByDoctor({});
    if (nextRows.length === 0) {
      setRecapOverridesByDoctor({});
      setActiveDiscountDoctorKey('');
    } else if (detectedFormat && detectedFormat !== 'empty') {
      const uniqueDocs = new Set(
        nextRows.map((r) => normalizeDoctorKey(r.doctor_name)).filter(Boolean)
      );
      const formatLabel =
        detectedFormat === 'excel_template'
          ? 'File Input Excel'
          : detectedFormat === 'excel_import'
          ? 'File Excel'
          : detectedFormat === 'melinda3_full'
          ? 'Format Excel RS Melinda 3'
          : detectedFormat === 'melinda12_full'
          ? 'Format Excel RS Melinda 1/2'
          : `Tabel ${detectedFormat.replace('_cols', ' kolom')}`;
      showToast(`Berhasil memuat ${nextRows.length} baris (${formatLabel}${uniqueDocs.size > 1 ? ` · ${uniqueDocs.size} dokter` : ''}).`);
    }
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
    showToast(`Data dokter "${saved.full_name}" disimpan.`);
    return saved;
  };

  const handleDeleteDoctor = async (id) => {
    await deleteDoctor(id);
    setDoctors((prev) => prev.filter((d) => d.id !== id));
    setHospitalDoctors((prev) => prev.filter((hd) => hd.doctor_id !== id));
    showToast('Data dokter dihapus.');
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
    if (saved.hospital_id === selectedHospitalId) {
      setPdfDraftPagesByDoctor((prev) => ({ ...prev }));
    }
    showToast('Data praktik dokter di RS disimpan.');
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

  const handleQuickAddDoctorToHospital = async ({ full_name, specialty, doctor_seq_code }) => {
    if (!selectedHospital) return null;
    const cleanName = String(full_name || '').trim();
    if (!cleanName) return null;
    const normKey = normalizeDoctorKey(cleanName);
    let doc = doctors.find((d) => normKey && d.normalized_key === normKey);
    if (!doc) {
      doc = await handleSaveDoctor({
        full_name: cleanName,
        specialty: String(specialty || '').trim(),
        normalized_key: normKey,
      });
    }
    const seqNum = doctorsInSelectedHospital.length + 1;
    const seqStr = String(doctor_seq_code || seqNum).padStart(3, '0');
    const savedLink = await handleSaveHospitalDoctor({
      hospital_id: selectedHospital.id,
      doctor_id: doc.id,
      hospital_doctor_name: cleanName,
      doctor_seq_code: seqStr,
      nio_template: `${nioHospitalCode || selectedHospital.nio_hospital_code || '003R'} ${seqStr}/${teamCode || 'BF1'}/${nioStaticCode || 'A/10'}`,
    });
    return { doctor: doc, hospitalDoctor: savedLink };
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
      showToast(`${savedList.length} penyesuaian nama obat RS berhasil disimpan.`);
    } catch (err) {
      showToast(`Gagal menyimpan penyesuaian obat: ${err.message}`, 'error');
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
      showToast(`Penyesuaian obat "${saved.hospital_item_name}" disimpan.`);
    } catch (err) {
      showToast(`Gagal menyimpan penyesuaian obat: ${err.message}`, 'error');
    }
  };

  const handleDeleteMapping = async (id) => {
    await deleteMapping(id);
    setMappings((prev) => prev.filter((m) => m.id !== id));
    showToast('Penyesuaian obat dihapus.');
  };

  const handleDeleteIgnoredMappings = async (hospitalId) => {
    if (!hospitalId) return;
    await deleteIgnoredMappingsByHospital(hospitalId);
    setMappings((prev) =>
      prev.filter((m) => !(m.hospital_id === hospitalId && Boolean(m.is_ignored)))
    );
    showToast('Semua status "Diabaikan" di RS ini berhasil dihapus.');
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
    showToast(`Data obat "${saved.nama_obat}" disimpan.`);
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

  const handleSavePagesToHistory = async (pagesToSave) => {
    const list = pagesToSave && pagesToSave.length > 0 ? pagesToSave : doctorPages;
    if (list.length === 0) return;
    setSavingRecap(true);
    try {
      const savedList = [];
      for (const page of list) {
        const pageDocKey = normalizeDoctorKey(page.doctorName);
        const docRows = rawRows.filter(
          (r) =>
            !r.doctor_name ||
            normalizeDoctorKey(r.doctor_name) === pageDocKey ||
            r.doctor_name === page.doctorName
        );
        const saved = await saveSalesRecap(
          {
            id: list.length === 1 ? activeRecapId : undefined,
            hospital_id: selectedHospitalId,
            doctor_id: page.doctor_id || null,
            doctor_name: page.doctorName || 'Dokter',
            period_label: page.periodLabel || periodLabel,
            nio: page.nio || '',
            discount_pct: discountPct,
            total_value: page.totalValue,
            total_discounted_base: page.discountedBase ?? page.totalValue,
            total_bt: page.totalBt,
            footer_left: page.footerLeft || '',
            footer_right: page.footerRight || '',
            show_doctor_footer: Boolean(page.showDoctorFooter),
            doctor_footer_text: page.doctorFooterText || page.doctorName || '',
            raw_paste_rows: docRows,
          },
          page.items || []
        );
        savedList.push(saved);
      }

      if (list.length === 1 && savedList[0]) {
        setActiveRecapId(savedList[0].id);
      }

      setRecaps((prev) => {
        const next = [...prev];
        for (const saved of savedList) {
          const idx = next.findIndex((r) => r.id === saved.id);
          if (idx >= 0) next[idx] = saved;
          else next.unshift(saved);
        }
        return next;
      });
      showToast(
        savedList.length === 1
          ? `Rekap "${savedList[0].doctor_name}" berhasil disimpan ke riwayat!`
          : `Berhasil menyimpan ${savedList.length} rekap dokter ke riwayat!`
      );
    } catch (err) {
      showToast(`Gagal menyimpan rekap: ${err.message}`, 'error');
    } finally {
      setSavingRecap(false);
    }
  };

  const handleLoadSavedRecap = (recap) => {
    handleSelectHospital(recap.hospital_id);
    setActiveRecapId(recap.id);
    const { month, year } = parsePeriodMonthYear(recap.period_label);
    if (month) setPeriodMonth(month);
    if (year) setPeriodYear(year);
    setDiscountPct(Number(recap.discount_pct ?? 10));
    setFooterLeft(recap.footer_left || '');
    setFooterRight(recap.footer_right || '');
    setShowDoctorFooter(Boolean(recap.show_doctor_footer));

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
    setActiveDiscountDoctorKey(docOverrideKey);
    setRecapOverridesByDoctor({ [docOverrideKey]: overrides });

    const targetDraftKey = recap.doctor_id || docOverrideKey;
    const loadedPage = {
      key: targetDraftKey,
      canonicalKey: docOverrideKey,
      reportTitle: hospitals.find((h) => h.id === recap.hospital_id)?.report_title || 'MONITOR SALES APOTEK',
      nio: recap.nio || '',
      periodLabel: recap.period_label || periodLabel,
      doctor_id: recap.doctor_id || null,
      doctorName: recap.doctor_name || 'Dokter',
      showDoctorFooter: Boolean(recap.show_doctor_footer),
      doctorFooterText: recap.doctor_footer_text || recap.doctor_name || '',
      items: (recap.items || []).map((it, idx) => ({
        line_no: it.line_no ?? idx + 1,
        sanbe_product_id: it.sanbe_product_id,
        item_label: it.item_label,
        hna: Number(it.hna || 0),
        unit: Number(it.unit || 0),
        value: Number(it.value || 0),
        is_discounted: Boolean(it.is_discounted),
      })),
      totalValue: Number(recap.total_value || 0),
      totalBt: Number(recap.total_bt || 0),
      discountedBase: Number(recap.total_discounted_base || 0),
      footerLeft: recap.footer_left || '',
      footerRight: recap.footer_right || '',
    };
    setPdfDraftPagesByDoctor({ [targetDraftKey]: loadedPage, [docOverrideKey]: loadedPage });
    navigateRoute('workspace', 'preview');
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
                Rekap Penjualan Obat Per Dokter &amp; Rumah Sakit · PDF &amp; Excel Otomatis
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'workspace', label: 'Buat Rekap & PDF', icon: ClipboardList },
              { id: 'history', label: `Riwayat Rekap (${recaps.length})`, icon: History },
              { id: 'doctors', label: 'Daftar Dokter & RS', icon: Stethoscope },
              { id: 'mapping', label: 'Daftar Obat RS', icon: GitMerge },
              { id: 'products', label: 'Daftar Harga SANBE', icon: Pill },
              { id: 'discounts', label: 'Daftar Diskon & RS', icon: Percent },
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

            {/* <button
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
                ? 'Supabase (Perlu Isi Data)'
                : 'Mode Offline · Atur Koneksi'}
            </button> */}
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
            Memuat daftar obat SANBE, rumah sakit, dan dokter...
          </div>
        ) : mainTab === 'workspace' ? (
          <div className="space-y-5">
            {/* Identitas Laporan Per Rumah Sakit (Default Kosong Saat Pertama Dibuka) */}
            <section className="no-print space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className={selectedHospital ? 'md:col-span-5' : 'md:col-span-12'}>
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    Rumah Sakit / Outlet yang Direkap
                    {selectedHospital
                      ? ` (${doctorsInSelectedHospital.length} dokter terdaftar)`
                      : ''}
                  </label>
                  <SearchableSelect
                    className="mt-1"
                    value={selectedHospitalId}
                    onChange={(val) => handleSelectHospital(val)}
                    placeholder="-- Pilih Rumah Sakit Terlebih Dahulu --"
                    emptyOptionLabel="-- Kosongkan Pilihan RS --"
                    searchPlaceholder="Cari rumah sakit..."
                    pageSize={10}
                    allowClear={true}
                    options={hospitals.map((h) => ({
                      value: h.id,
                      label: `${h.is_priority ? '★ ' : ''}${h.name}`,
                      sublabel: `${h.nio_hospital_code || '003R'} · Standar BT ${h.default_user_discount_pct}%`,
                    }))}
                  />
                </div>

                {selectedHospital && (
                  <>
                    <div className="md:col-span-5">
                      <label className="block text-[11px] font-semibold uppercase text-slate-600">
                        Judul Header PDF
                      </label>
                      <input
                        type="text"
                        value={reportTitle}
                        onChange={(e) => {
                          setReportTitle(e.target.value);
                          setPdfDraftPagesByDoctor({});
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold uppercase text-slate-600">
                        Diskon BT Standar (%)
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        max="100"
                        value={discountPct}
                        onChange={(e) => {
                          setDiscountPct(Number(e.target.value));
                          setPdfDraftPagesByDoctor({});
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs font-bold text-emerald-700 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Baris Parameter Otomatis NIO Per Dokter + Header Periode UNIT/VALUE */}
              {selectedHospital && (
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
                        setPdfDraftPagesByDoctor({});
                      }}
                      placeholder="003R"
                      className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900"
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
                        setPdfDraftPagesByDoctor({});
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
                        setPdfDraftPagesByDoctor({});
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
                        setPdfDraftPagesByDoctor({});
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
                        setPdfDraftPagesByDoctor({});
                      }}
                      placeholder="26"
                      className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div className="col-span-2 md:col-span-5">
                    <label className="block text-[10px] font-bold uppercase text-slate-500">
                      Format NIO Otomatis per Dokter (Periode: {periodLabel})
                    </label>
                    <div className="mt-1 flex items-center justify-between rounded border border-blue-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-blue-800">
                      <span>{nioPatternPreview}</span>
                      <span className="font-sans text-[10px] font-normal text-slate-400">
                        Urut Dr otomatis per dokter
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {!selectedHospital ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
                <Building2 className="mx-auto h-10 w-10 text-blue-500" />
                <h2 className="mt-3 text-base font-bold text-slate-900">
                  Pilih Rumah Sakit yang Akan Direkap
                </h2>
                <p className="mx-auto mt-1 max-w-lg text-xs text-slate-500">
                  Pilih rumah sakit pada kolom di atas terlebih dahulu. Setelah dipilih, daftar dokter yang praktik di rumah sakit tersebut akan muncul beserta tabel input masing-masing dokter.
                </p>
              </div>
            ) : (
              <>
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
                  1. Input Data Penjualan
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
                  2. Rekap &amp; Pilih Diskon BT ({doctorPages.length} dokter)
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
                  3. Pratinjau, Edit &amp; Cetak PDF / Excel
                </a>
              </div>

              <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs shadow-sm">
                <div>
                  <span className="text-slate-500">TOTAL RS ({doctorPages.length} dr): </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatIdNumber(workspaceGrandTotals.totalValue)}
                  </span>
                </div>
                <div className="h-4 w-px bg-slate-200" />
                <div>
                  <span className="text-slate-500">TOTAL BT ({discountPct}%): </span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatIdNumber(workspaceGrandTotals.totalBt)}
                  </span>
                </div>
              </div>
            </div>

            {workStep === 'input' && (
              <HandsontableInputGrid
                rawRows={rawRows}
                onRawRowsChange={handleRawRowsChange}
                resolvedRows={resolvedRows}
                mappings={mappings}
                products={products}
                hospital={selectedHospital}
                periodLabel={periodLabel}
                nioParams={{
                  hospitalCode: nioHospitalCode,
                  teamCode,
                  staticCode: nioStaticCode,
                  periodMonth,
                  periodYear,
                }}
                doctors={doctors}
                hospitalDoctors={hospitalDoctors}
                onSaveMappings={handleSaveMappingsBulk}
                onRegisterDoctorsToHospital={handleRegisterDoctorsToHospital}
                onQuickAddDoctorToHospital={handleQuickAddDoctorToHospital}
                onNotify={showToast}
                savingMappings={savingMappings}
              />
            )}

            {workStep === 'discount' && (
              <DiscountRecapPanel
                hospitalSummary={hospitalSummary}
                activeDoctorKey={activeDiscountDoctorKey}
                onSelectDoctorKey={setActiveDiscountDoctorKey}
                onDoctorItemsChange={handleDoctorItemsChange}
                discountPct={discountPct}
                onDiscountPctChange={(val) => {
                  setDiscountPct(val);
                  setPdfDraftPagesByDoctor({});
                }}
                useShortPdfName={useShortPdfName}
                onToggleShortPdfName={(val) => {
                  setUseShortPdfName(val);
                  setPdfDraftPagesByDoctor({});
                }}
                hospital={selectedHospital}
                periodLabel={periodLabel}
                footerLeft={footerLeft}
                footerRight={footerRight}
                onFooterLeftChange={(val) => {
                  setFooterLeft(val);
                  setPdfDraftPagesByDoctor({});
                }}
                onFooterRightChange={(val) => {
                  setFooterRight(val);
                  setPdfDraftPagesByDoctor({});
                }}
                onSaveAllHospitalRecaps={() => handleSavePagesToHistory(doctorPages)}
                savingRecap={savingRecap}
                onGoToPreview={() => navigateRoute('workspace', 'preview')}
              />
            )}

            {workStep === 'preview' && (
              <ReportPreviewPanel
                doctorPages={doctorPages}
                hospitalSummary={hospitalSummary}
                hospital={selectedHospital}
                periodLabel={periodLabel}
                discountPct={discountPct}
                showDoctorFooter={showDoctorFooter}
                onToggleDoctorFooter={(val) => {
                  setShowDoctorFooter(val);
                  setPdfDraftPagesByDoctor((prev) => {
                    const next = {};
                    for (const [k, v] of Object.entries(prev)) {
                      next[k] = { ...v, showDoctorFooter: val };
                    }
                    return next;
                  });
                }}
                onUpdateDoctorPage={(docKey, nextPage) => {
                  setPdfDraftPagesByDoctor((prev) => ({
                    ...prev,
                    [docKey]: nextPage,
                  }));
                }}
                onResetDoctorPage={(docKey) => {
                  setPdfDraftPagesByDoctor((prev) => {
                    const copy = { ...prev };
                    delete copy[docKey];
                    return copy;
                  });
                }}
                onResetAllEdits={() => setPdfDraftPagesByDoctor({})}
                onSavePagesToHistory={handleSavePagesToHistory}
                savingRecap={savingRecap}
                savedRecaps={recaps}
                hospitals={hospitals}
                onLoadSavedRecap={handleLoadSavedRecap}
                onDeleteSavedRecap={handleDeleteSavedRecap}
              />
            )}
              </>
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
            selectedHospitalId={adminHospitalId || selectedHospitalId || hospitals[0]?.id || ''}
            onSelectHospitalId={setAdminHospitalId}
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
            selectedHospitalId={adminHospitalId || selectedHospitalId || hospitals[0]?.id || ''}
            onSelectHospitalId={setAdminHospitalId}
            products={products}
            mappings={mappings}
            onSaveMapping={handleSaveSingleMapping}
            onDeleteMapping={handleDeleteMapping}
            onDeleteIgnoredMappings={handleDeleteIgnoredMappings}
          />
        ) : mainTab === 'products' ? (
          <MasterProductsManager products={products} onSaveProduct={handleSaveProduct} />
        ) : (
          <DiscountMasterManager
            hospitals={hospitals}
            selectedHospitalId={adminHospitalId || selectedHospitalId || hospitals[0]?.id || ''}
            onSelectHospitalId={setAdminHospitalId}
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
