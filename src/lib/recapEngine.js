import {
  buildNioString,
  normalizeDoctorKey,
  normalizeName,
  parsePeriodMonthYear,
  stringSimilarity,
  stripVariantTags,
  suggestSanbeProduct,
} from './pasteParser.js';

/**
 * Cari kecocokan aturan diskon di REKAP DISCOUNT BF1-1 untuk rumah sakit & produk SANBE.
 */
export function findHospitalDiscountMatch(hospitalId, product, discounts) {
  if (!hospitalId || !product) return null;
  const hospDiscounts = discounts.filter((d) => d.hospital_id === hospitalId);

  const byId = hospDiscounts.filter((d) => d.sanbe_product_id === product.id);
  if (byId.length > 0) {
    const withUser = byId.filter((d) => Number(d.user_pct) > 0);
    return withUser.length > 0 ? withUser[withUser.length - 1] : byId[byId.length - 1];
  }

  const targetPdf = normalizeName(product.nama_pdf || '');
  const targetMaster = normalizeName(product.nama_obat || '');
  const byName = hospDiscounts.find((d) => {
    const dn = normalizeName(d.discount_item_name);
    return dn === targetPdf || dn === targetMaster;
  });
  return byName || null;
}

/**
 * Cocokkan nama dokter dari Excel terhadap mapping Rumah Sakit <-> Dokter (hospital_doctors)
 * dan Master Dokter (doctors).
 */
export function resolveDoctorForHospital(
  rawDoctorName,
  hospitalId,
  doctors = [],
  hospitalDoctors = []
) {
  const raw = String(rawDoctorName || '').trim();
  if (!raw) {
    return { doctor: null, hospitalDoctor: null, doctorStatus: 'empty', canonicalKey: '' };
  }

  const normRaw = normalizeName(raw);
  const key = normalizeDoctorKey(raw);
  const docById = new Map(doctors.map((d) => [d.id, d]));

  const linksForHospital = hospitalDoctors.filter((hd) => hd.hospital_id === hospitalId);

  // 1. Exact alias pada hospital_doctors RS ini
  for (const hd of linksForHospital) {
    const aliases = hd.normalized_aliases || [];
    if (normalizeName(hd.hospital_doctor_name) === normRaw || aliases.includes(normRaw)) {
      const doc = docById.get(hd.doctor_id) || null;
      return {
        doctor: doc,
        hospitalDoctor: hd,
        doctorStatus: 'mapped_to_hospital',
        canonicalKey: doc?.normalized_key || key,
      };
    }
  }

  // 2. Match berdasarkan canonical key pada dokter yang sudah terdaftar di RS ini
  if (key) {
    for (const hd of linksForHospital) {
      const doc = docById.get(hd.doctor_id);
      if (doc && doc.normalized_key === key) {
        return {
          doctor: doc,
          hospitalDoctor: hd,
          doctorStatus: 'mapped_to_hospital',
          canonicalKey: key,
        };
      }
    }

    // 2b. Fuzzy token/ejaan dokter di RS ini (mis. ejaan gelar/singkatan sedikit berbeda)
    let bestHd = null;
    let bestDoc = null;
    let bestSim = 0;
    for (const hd of linksForHospital) {
      const doc = docById.get(hd.doctor_id);
      if (!doc?.normalized_key) continue;
      const sim = stringSimilarity(key, doc.normalized_key);
      if (sim >= 0.86 && sim > bestSim) {
        bestSim = sim;
        bestHd = hd;
        bestDoc = doc;
      }
    }
    if (bestHd && bestDoc) {
      return {
        doctor: bestDoc,
        hospitalDoctor: bestHd,
        doctorStatus: 'mapped_to_hospital',
        canonicalKey: bestDoc.normalized_key,
      };
    }
  }

  // 3. Cek apakah dokter sudah ada di Master Dokter (praktik di RS lain!)
  const globalDoc = key
    ? doctors.find((d) => d.normalized_key === key)
    : doctors.find((d) => normalizeName(d.full_name) === normRaw);

  if (globalDoc) {
    return {
      doctor: globalDoc,
      hospitalDoctor: null,
      doctorStatus: 'exists_other_hospital',
      canonicalKey: globalDoc.normalized_key,
    };
  }

  return {
    doctor: null,
    hospitalDoctor: null,
    doctorStatus: 'new_doctor',
    canonicalKey: key || normRaw,
  };
}

/**
 * Resolusi setiap baris dari input Handsontable terhadap mapping Obat RS + mapping Dokter RS.
 */
export function resolveGridRows({
  gridRows,
  hospitalId,
  mappings,
  products,
  doctors = [],
  hospitalDoctors = [],
  selectedDoctor = '',
  selectedDoctorId = '',
  includeMi = true,
  includeJkn = false,
  includeRacikan = true,
}) {
  const mappingByNorm = new Map();
  for (const m of mappings) {
    if (m.hospital_id === hospitalId) {
      mappingByNorm.set(normalizeName(m.hospital_item_name), m);
    }
  }
  const productById = new Map(products.map((p) => [p.id, p]));
  const selectedDocObj = selectedDoctorId
    ? doctors.find((d) => d.id === selectedDoctorId)
    : null;
  const selectedKey = selectedDocObj?.normalized_key || normalizeDoctorKey(selectedDoctor);
  const docResCache = new Map();
  const fuzzyCache = new Map();

  return gridRows.map((row, idx) => {
    const rawName = String(row.hospital_item_name || '').trim();
    const norm = normalizeName(rawName);
    const unit = Number(row.unit || 0);
    const doctor = String(row.doctor_name || '').trim();
    const supplier = String(row.supplier || '').trim();

    if (!rawName) {
      return { ...row, idx, status: 'empty' };
    }

    let docRes = docResCache.get(doctor);
    if (!docRes) {
      docRes = resolveDoctorForHospital(doctor, hospitalId, doctors, hospitalDoctors);
      docResCache.set(doctor, docRes);
    }

    // Filter dokter jika user memilih dokter spesifik
    if ((selectedDoctorId || selectedDoctor) && doctor) {
      const sameById =
        selectedDoctorId && docRes.doctor?.id && docRes.doctor.id === selectedDoctorId;
      const sameByKey =
        selectedKey && docRes.canonicalKey && docRes.canonicalKey === selectedKey;
      const sameByName =
        selectedDoctor && normalizeName(doctor) === normalizeName(selectedDoctor);

      if (!sameById && !sameByKey && !sameByName) {
        return {
          ...row,
          idx,
          doctor_id: docRes.doctor?.id || null,
          doctor_status: docRes.doctorStatus,
          hospital_doctor: docRes.hospitalDoctor,
          status: 'filtered_doctor',
        };
      }
    }

    const stripped = stripVariantTags(rawName);
    const mapping = mappingByNorm.get(norm) || mappingByNorm.get(stripped);
    const manualProduct = row.sanbe_product_id
      ? productById.get(Number(row.sanbe_product_id))
      : null;
    const mappedProduct = mapping?.sanbe_product_id
      ? productById.get(Number(mapping.sanbe_product_id))
      : null;

    let fuzzyResult = null;
    if (
      !manualProduct &&
      !mappedProduct &&
      !row.is_ignored &&
      !mapping?.is_ignored &&
      !row.disable_fuzzy &&
      !row._fuzzy_checked
    ) {
      const cacheKey = `${norm}|${supplier}`;
      if (fuzzyCache.has(cacheKey)) {
        fuzzyResult = fuzzyCache.get(cacheKey);
      } else {
        fuzzyResult = suggestSanbeProduct(rawName, products, supplier);
        fuzzyCache.set(cacheKey, fuzzyResult);
      }
    }
    const fuzzyProduct =
      fuzzyResult?.product && (fuzzyResult.confidence === 'high' || fuzzyResult.confidence === 'medium')
        ? fuzzyResult.product
        : null;

    const product = manualProduct || mappedProduct || fuzzyProduct || null;
    const matchSource = manualProduct
      ? row.match_source === 'fuzzy'
        ? 'fuzzy'
        : 'manual'
      : mappedProduct
      ? 'saved_mapping'
      : fuzzyProduct
      ? 'fuzzy'
      : 'unmapped';
    const fuzzyScore =
      row.fuzzy_score ?? (fuzzyProduct ? fuzzyResult.score : mappedProduct || manualProduct ? 100 : 0);

    let status = 'unmapped';
    if (row.is_ignored || mapping?.is_ignored) {
      status = 'ignored';
    } else if (supplier && supplier !== '-' && supplier.toUpperCase() !== 'SANBE') {
      status = 'non_sanbe';
    } else if (product) {
      const isMi = /\(\s*MI\s*\)/i.test(rawName);
      const isJkn = /\(\s*J\s*\)/i.test(rawName);
      const isRac = /\[dari\s*racikan\]/i.test(rawName);

      if ((isMi && !includeMi) || (isJkn && !includeJkn) || (isRac && !includeRacikan)) {
        status = 'excluded_tag';
      } else {
        status = 'mapped';
      }
    }

    const effectiveHna =
      row.custom_hna !== undefined && row.custom_hna !== null && row.custom_hna !== ''
        ? Number(row.custom_hna)
        : product
        ? Number(product.hna)
        : 0;

    return {
      ...row,
      idx,
      hospital_item_name: rawName,
      normalized_name: norm,
      stripped_name: stripVariantTags(rawName),
      unit,
      doctor_name: doctor,
      doctor_id: docRes.doctor?.id || null,
      doctor_canonical_name:
        docRes.hospitalDoctor?.hospital_doctor_name ||
        docRes.doctor?.full_name ||
        doctor,
      doctor_status: docRes.doctorStatus,
      doctor_canonical_key: docRes.canonicalKey,
      hospital_doctor: docRes.hospitalDoctor,
      supplier,
      sanbe_product_id: product ? product.id : row.sanbe_product_id || null,
      product,
      hna: effectiveHna,
      subtotal: unit * effectiveHna,
      status,
      match_source: matchSource,
      fuzzy_score: fuzzyScore,
      fuzzy_confidence: fuzzyResult?.confidence || (fuzzyScore >= 76 ? 'high' : fuzzyScore >= 58 ? 'medium' : 'none'),
      is_saved_mapping: Boolean(mapping && !mapping.is_ignored && mapping.sanbe_product_id),
    };
  });
}

/**
 * Agregasi baris-baris SANBE yang sudah terpetakan menjadi rekap tabel PDF per Dokter:
 * NO | ITEM | HNA | UNIT | VALUE
 */
export function buildDoctorRecapItems({
  resolvedRows,
  hospitalId,
  discounts,
  useShortPdfName = true,
  previousDiscountSelections = {},
  includeNegativeNet = false,
}) {
  const grouped = new Map();

  for (const r of resolvedRows) {
    if (r.status !== 'mapped' || !r.product) continue;
    const pid = r.product.id;
    const existing = grouped.get(pid);
    if (existing) {
      existing.unit += Number(r.unit || 0);
      if (!existing.source_items.includes(r.hospital_item_name)) {
        existing.source_items.push(r.hospital_item_name);
      }
    } else {
      const discRule = findHospitalDiscountMatch(hospitalId, r.product, discounts);
      const label = useShortPdfName
        ? (r.product.nama_pdf || r.product.nama_obat).toUpperCase()
        : r.product.nama_obat.toUpperCase();

      const prevChecked = previousDiscountSelections[pid];
      const defaultChecked =
        prevChecked !== undefined
          ? prevChecked
          : discRule
          ? Number(discRule.user_pct) > 0
          : false;

      grouped.set(pid, {
        sanbe_product_id: pid,
        item_label: label,
        nama_obat: r.product.nama_obat,
        nama_pdf: r.product.nama_pdf || r.product.nama_obat,
        hna: Number(r.hna || r.product.hna || 0),
        unit: Number(r.unit || 0),
        is_included: true,
        is_discounted: defaultChecked,
        discount_rule: discRule,
        user_pct_ref: discRule ? Number(discRule.user_pct || 0) : 0,
        source_items: [r.hospital_item_name],
      });
    }
  }

  const items = Array.from(grouped.values())
    .filter((it) => (includeNegativeNet ? it.unit !== 0 : it.unit > 0))
    .map((it) => ({
      ...it,
      value: Math.round(it.unit * it.hna),
    }))
    .sort((a, b) => a.item_label.localeCompare(b.item_label, 'id'));

  return items.map((it, idx) => ({
    ...it,
    line_no: idx + 1,
  }));
}

/**
 * Hitung TOTAL dan TOTAL BT sesuai aturan bisnis RS Melinda:
 * - TOTAL = jumlah VALUE semua baris yang tampil di tabel
 * - TOTAL BT = persentase BT (mis. 10%) × jumlah VALUE obat yang dicentang diskon
 */
export function calculateRecapTotals(recapItems, discountPct = 10) {
  const visibleItems = recapItems.filter((it) => it.is_included !== false);
  const totalValue = visibleItems.reduce((sum, it) => sum + Number(it.value || 0), 0);
  const discountedBase = visibleItems
    .filter((it) => it.is_discounted)
    .reduce((sum, it) => sum + Number(it.value || 0), 0);
  const totalBt = Math.round(discountedBase * (Number(discountPct || 0) / 100));

  return {
    visibleCount: visibleItems.length,
    discountedCount: visibleItems.filter((it) => it.is_discounted).length,
    totalValue,
    discountedBase,
    totalBt,
  };
}

/**
 * Bangun Rekap Gabungan Seluruh Dokter di 1 Rumah Sakit (per Dokter + total pemakaian obat RS).
 */
export function buildHospitalAllDoctorsRecap({
  gridRows,
  hospitalId,
  hospital,
  mappings,
  products,
  doctors,
  hospitalDoctors,
  discounts,
  discountPct = 10,
  periodLabel = '',
  teamCode = '',
  staticCode = 'A/10',
  showDoctorFooter = false,
  useShortPdfName = true,
  includeMi = true,
  includeJkn = false,
  includeRacikan = true,
  includeNegativeNet = false,
  autoSelectAllForMelinda = true,
  perDoctorOverrides = {},
  preResolvedRows = null,
}) {
  // Resolusi TANPA filter dokter agar seluruh dokter dalam paste ikut terekap
  const allResolved =
    preResolvedRows ||
    resolveGridRows({
      gridRows,
      hospitalId,
      mappings,
      products,
      doctors,
      hospitalDoctors,
      selectedDoctor: '',
      selectedDoctorId: '',
      includeMi,
      includeJkn,
      includeRacikan,
    });

  const rowsByDoctorKey = new Map();
  for (const r of allResolved) {
    if (r.status !== 'mapped' || !r.product) continue;
    const key =
      r.doctor_id || r.doctor_canonical_key || normalizeName(r.doctor_name) || 'TANPA_DOKTER';
    if (!rowsByDoctorKey.has(key)) {
      rowsByDoctorKey.set(key, {
        key,
        canonicalKey: r.doctor_canonical_key || normalizeDoctorKey(r.doctor_name) || key,
        doctor_id: r.doctor_id || null,
        doctor_name: r.doctor_canonical_name || r.doctor_name || 'Tanpa Nama Dokter',
        doctor_status: r.doctor_status,
        hospital_doctor: r.hospital_doctor,
        rows: [],
      });
    }
    rowsByDoctorKey.get(key).rows.push(r);
  }

  const doctorRecaps = [];
  const hospitalDrugMap = new Map();

  for (const group of rowsByDoctorKey.values()) {
    const docOv = perDoctorOverrides[group.key] || perDoctorOverrides[group.canonicalKey] || {};
    const itemsRaw = buildDoctorRecapItems({
      resolvedRows: group.rows,
      hospitalId,
      discounts,
      useShortPdfName,
      includeNegativeNet,
    }).map((it) => {
      const ov = docOv[it.sanbe_product_id];
      const hna = ov?.hna !== undefined ? Number(ov.hna) : it.hna;
      const unit = ov?.unit !== undefined ? Number(ov.unit) : it.unit;
      const isDisc =
        ov?.is_discounted !== undefined
          ? ov.is_discounted
          : it.is_discounted || (autoSelectAllForMelinda && Number(discountPct) > 0);
      return {
        ...it,
        item_label: ov?.item_label !== undefined ? ov.item_label : it.item_label,
        hna,
        unit,
        value: Math.round(unit * hna),
        is_included: ov?.is_included !== undefined ? ov.is_included : it.is_included,
        is_discounted: isDisc,
      };
    });

    const items = itemsRaw
      .filter((it) => it.is_included !== false)
      .map((it, idx) => ({ ...it, line_no: idx + 1 }));

    if (itemsRaw.length === 0) continue;

    const totals = calculateRecapTotals(items, discountPct);
    const { month, year } = parsePeriodMonthYear(periodLabel);
    const hospCode = hospital?.nio_hospital_code || '003R';
    const effTeam = teamCode || hospital?.default_team_code || 'BF1';
    const docSeq = group.hospital_doctor?.doctor_seq_code || '001';
    const nio =
      month && year
        ? buildNioString({
            hospitalCode: hospCode,
            doctorSeqCode: docSeq,
            teamCode: effTeam,
            staticCode,
            periodMonth: month,
            periodYear: year,
          })
        : group.hospital_doctor?.nio_template || hospital?.default_nio_prefix || '';

    doctorRecaps.push({
      key: group.key,
      canonicalKey: group.canonicalKey,
      doctor_id: group.doctor_id,
      doctor_name: group.doctor_name,
      doctor_status: group.doctor_status,
      doctor_seq_code: docSeq,
      nio,
      showDoctorFooter,
      doctorFooterText: group.doctor_name,
      items,
      rawItems: itemsRaw,
      ...totals,
    });

    for (const it of items) {
      const existing = hospitalDrugMap.get(it.sanbe_product_id);
      if (existing) {
        existing.unit += it.unit;
        existing.value += it.value;
      } else {
        hospitalDrugMap.set(it.sanbe_product_id, {
          sanbe_product_id: it.sanbe_product_id,
          item_label: it.item_label,
          hna: it.hna,
          unit: it.unit,
          value: it.value,
          is_discounted: it.is_discounted,
        });
      }
    }
  }

  doctorRecaps.sort((a, b) => a.doctor_name.localeCompare(b.doctor_name, 'id'));

  const hospitalItems = Array.from(hospitalDrugMap.values())
    .sort((a, b) => a.item_label.localeCompare(b.item_label, 'id'))
    .map((it, idx) => ({ ...it, line_no: idx + 1 }));

  const grandTotalValue = doctorRecaps.reduce((s, d) => s + d.totalValue, 0);
  const grandTotalBt = doctorRecaps.reduce((s, d) => s + d.totalBt, 0);

  return {
    doctorRecaps,
    hospitalItems,
    grandTotalValue,
    grandTotalBt,
  };
}
