/**
 * Utilitas normalisasi nama obat, parser angka Excel, Smart Paste Handsontable,
 * dan pencocokan cerdas ke Master Obat SANBE.
 */

export function normalizeName(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

/**
 * Normalisasi kunci nama inti dokter (tanpa gelar depan/belakang) untuk mencocokkan
 * dokter yang sama meski ejaan gelar berbeda antar RS (mis. Melinda 1 vs Melinda 2 vs Melinda 3).
 */
export function normalizeDoctorKey(name) {
  let s = String(name || '').toUpperCase();
  s = s.replace(/[.,]+/g, ' ');
  s = s.replace(/^(\s*(PROF|DR)\b)+/g, '');
  s = s.split(
    /\b(DR|SP\s*[A-Z]*|SPA|SPB|SPD|SPM|SPOG|SPPD|SPJP|SPU|SPKFR|SPKJ|SPAN|SPBS|SPBTKV|M\s*KES|MKES|M\s*KED|MKED|MMRS|MM|MH|FINASIM|FIHA|FINSDV|FAADV|FINACS|FICS|SUBSP|K)\b/
  )[0];
  s = s.replace(/[^A-Z0-9\s]/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

export function stripVariantTags(value) {
  return normalizeName(value)
    .replace(/\[DARI RACIKAN\]/g, '')
    .replace(/\(\s*(MI|J)\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasMiTag(value) {
  return /\(\s*MI\s*\)/i.test(String(value || ''));
}

export function hasJknTag(value) {
  return /\(\s*J\s*\)/i.test(String(value || ''));
}

export function hasRacikanTag(value) {
  return /\[dari\s*racikan\]/i.test(String(value || ''));
}

/**
 * Parse angka dari clipboard Excel (mendukung format 1.500, 1,500, -1, 1.5, dll)
 */
export function parseExcelNumber(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  let s = String(raw ?? '').trim();
  if (!s || s === '-') return 0;

  // Hilangkan spasi dan prefix Rp
  s = s.replace(/Rp\.?\s*/gi, '').replace(/\s+/g, '');

  // Format ribuan Indonesia: 1.500 atau 19.100.150
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    // Format ribuan US/Excel EN: 1,500.50
    s = s.replace(/,/g, '');
  } else if (/^-?\d+,\d+$/.test(s)) {
    // Desimal koma Indonesia: 12,5
    s = s.replace(',', '.');
  }

  const num = Number(s);
  return Number.isFinite(num) ? num : 0;
}

export function formatIdNumber(value, decimals = 0) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

/**
 * Parse teks periode seperti "10.26" atau "10/26" menjadi { month: "10", year: "26" }.
 */
export function parsePeriodMonthYear(periodStr) {
  const s = String(periodStr || '').trim();
  const m = s.match(/^(\d{1,2})\s*[./-]\s*(\d{2,4})$/);
  if (!m) return { month: '', year: '' };
  return {
    month: m[1].padStart(2, '0'),
    year: m[2].slice(-2),
  };
}

/**
 * Bangun string NIO otomatis:
 * [Kode RS] [Urut Dokter]/[Kode Tim]/[Statis A/10]/[Bulan]/[Tahun]
 * Contoh: "003R 031/BF1/A/10/10/26"
 */
export function buildNioString({
  hospitalCode = '003R',
  doctorSeqCode = '031',
  teamCode = 'BF1',
  staticCode = 'A/10',
  periodMonth = '10',
  periodYear = '26',
}) {
  const h = String(hospitalCode || '').trim().toUpperCase();
  const d = String(doctorSeqCode || '').trim().toUpperCase();
  const left = [h, d].filter(Boolean).join(' ');
  const team = String(teamCode || 'BF1').trim().toUpperCase();
  const stat = String(staticCode || 'A/10').trim().toUpperCase();
  const mm = String(periodMonth || '').trim().padStart(2, '0');
  const yy = String(periodYear || '').trim().slice(-2);
  return [left, team, stat, mm, yy].filter(Boolean).join('/');
}

/**
 * Deteksi apakah baris yang di-paste merupakan baris header/footer laporan RS
 * sehingga otomatis dilewati.
 */
function isReportBoilerplateRow(cells) {
  const joined = cells.map((c) => String(c || '').trim()).join(' ').toUpperCase();
  if (!joined) return true;
  if (
    joined.startsWith('LAPORAN PENJUALAN OBAT') ||
    joined.startsWith('TANGGAL :') ||
    joined.startsWith('PERIODE :') ||
    joined.startsWith('TOTAL :') ||
    joined.startsWith('NO REG') ||
    joined.startsWith('BANDUNG,') ||
    joined.startsWith('PENANGGUNG JAWAB') ||
    joined === 'APOTEKER' ||
    joined === 'KA. INSTALASI FARMASI' ||
    joined === '-'
  ) {
    return true;
  }
  const c0 = normalizeName(cells[0]);
  const c4 = normalizeName(cells[4]);
  const c6 = normalizeName(cells[6]);
  if (c0 === 'TANGGAL' && c4 === 'NAMA ITEM') return true;
  if (c0 === 'NO' && c6 === 'NAMAITEM') return true;
  if (c0 === 'NAMA ITEM' || c0 === 'ITEM') return true;
  return false;
}

/**
 * Smart Paste Parser: mengubah matriks 2D dari clipboard Excel menjadi baris terstruktur.
 * Mendukung:
 * 1) Full row nov26m1 / nov26m2 (>= 15 kolom: E=Nama Item, F=Satuan, G=Jumlah, O=Dokter, Q=Supplier)
 * 2) Full row nov26m3 (>= 17 kolom: F=Kode Item, G=NamaItem, H=Satuan, I=Jumlah, P=Dokter, S=Pabrik)
 * 3) Copy 4 kolom: Nama Item | Satuan | Jumlah | Dokter
 * 4) Copy 3 kolom: Nama Item | Satuan | Jumlah (atau Nama Item | Jumlah | Dokter)
 * 5) Copy 2 kolom: Nama Item | Jumlah
 */
export function parsePastedMatrix(matrix, fallbackDoctor = '') {
  if (!Array.isArray(matrix) || matrix.length === 0) {
    return { rows: [], detectedFormat: 'empty' };
  }

  const maxCols = Math.max(...matrix.map((r) => (Array.isArray(r) ? r.length : 0)));
  if (maxCols <= 1) {
    return { rows: [], detectedFormat: 'single_col' };
  }

  // Deteksi apakah format Melinda 3 (ada Kode Item OBT/ALK/BHP di col 5 atau Pabrik di col 18)
  const looksLikeM3 =
    maxCols >= 17 &&
    matrix.some((r) => {
      const f = String(r?.[5] || '').trim().toUpperCase();
      const s = String(r?.[18] || '').trim().toUpperCase();
      const a = String(r?.[0] || '').trim().toUpperCase();
      return (
        /^(OBT|ALK|BHP|BHK)\d+/.test(f) ||
        s === 'SANBE' ||
        (a === 'NO' && normalizeName(r?.[6]) === 'NAMAITEM')
      );
    });

  const looksLikeM12 = !looksLikeM3 && maxCols >= 14;

  let detectedFormat = '2_cols';
  if (looksLikeM3) detectedFormat = 'melinda3_full';
  else if (looksLikeM12) detectedFormat = 'melinda12_full';
  else if (maxCols >= 4) detectedFormat = '4_cols';
  else if (maxCols === 3) detectedFormat = '3_cols';

  const parsed = [];
  let currentDoctorHeader = fallbackDoctor || '';

  for (const rawRow of matrix) {
    if (!Array.isArray(rawRow)) continue;
    const cells = rawRow.map((c) => String(c ?? '').trim());
    if (isReportBoilerplateRow(cells)) continue;

    if (looksLikeM3) {
      const item = cells[6] || '';
      const col0 = cells[0] || '';
      // Section header dokter: item kosong dan kolom A berisi nama dokter
      if (!item && col0 && !/^\d+$/.test(col0)) {
        currentDoctorHeader = col0;
        continue;
      }
      if (!item) continue;
      parsed.push({
        hospital_item_name: item,
        satuan_rs: cells[7] || '',
        unit: parseExcelNumber(cells[8]),
        doctor_name: cells[15] || currentDoctorHeader || fallbackDoctor || 'Tanpa Nama Dokter',
        supplier: cells[18] || '',
      });
    } else if (looksLikeM12) {
      const item = cells[4] || '';
      const col0 = cells[0] || '';
      if (!item && col0) {
        currentDoctorHeader = col0;
        continue;
      }
      if (!item) continue;
      parsed.push({
        hospital_item_name: item,
        satuan_rs: cells[5] || '',
        unit: parseExcelNumber(cells[6]),
        doctor_name: cells[14] || currentDoctorHeader || fallbackDoctor || 'Tanpa Nama Dokter',
        supplier: cells[16] || '',
      });
    } else if (maxCols >= 4) {
      const item = cells[0];
      if (!item) continue;
      const c1Num = /^-?[\d.,]+$/.test(cells[1]);
      if (c1Num) {
        // Format tanpa Satuan RS (mis. copas balik dari Handsontable / 3+ kolom: Item | Unit | Dokter ...)
        parsed.push({
          hospital_item_name: item,
          satuan_rs: '',
          unit: parseExcelNumber(cells[1]),
          doctor_name: cells[2] || fallbackDoctor || '',
          supplier: '',
        });
      } else {
        parsed.push({
          hospital_item_name: item,
          satuan_rs: cells[1] || '',
          unit: parseExcelNumber(cells[2]),
          doctor_name: cells[3] || fallbackDoctor || '',
          supplier: cells[4] || '',
        });
      }
    } else if (maxCols === 3) {
      const item = cells[0];
      if (!item) continue;
      // Cek apakah kolom 1 angka atau satuan teks
      const c1Num = /^-?[\d.,]+$/.test(cells[1]);
      if (c1Num) {
        parsed.push({
          hospital_item_name: item,
          satuan_rs: '',
          unit: parseExcelNumber(cells[1]),
          doctor_name: cells[2] || fallbackDoctor || '',
          supplier: '',
        });
      } else {
        parsed.push({
          hospital_item_name: item,
          satuan_rs: cells[1] || '',
          unit: parseExcelNumber(cells[2]),
          doctor_name: fallbackDoctor || '',
          supplier: '',
        });
      }
    } else {
      const item = cells[0];
      if (!item) continue;
      parsed.push({
        hospital_item_name: item,
        satuan_rs: '',
        unit: parseExcelNumber(cells[1]),
        doctor_name: fallbackDoctor || '',
        supplier: '',
      });
    }
  }

  return { rows: parsed, detectedFormat };
}

// Daftar kata umum yang tidak boleh dijadikan dasar pencocokan merek tunggal
const GENERIC_WORDS = new Set([
  'ASAM',
  'CALCIUM',
  'WATER',
  'ORAL',
  'OBAT',
  'INJEKSI',
  'INJ',
  'TAB',
  'TABLET',
  'CAP',
  'CAPS',
  'KAPSUL',
  'SYR',
  'SYRUP',
  'SIRUP',
  'DROP',
  'DROPS',
  'CREAM',
  'OINT',
  'GEL',
  'INFUS',
  'DRY',
  'FORTE',
  'PLUS',
  'EXTRA',
  'NEO',
  'MG',
  'ML',
  'GRAM',
  'GR',
  'SOFT',
  'POT',
]);

const NON_SANBE_LOOKALIKES = [
  'CURCUMA FORCE',
  'CURCUMA PLUS',
  'AMOXYCILLIN',
  'AMOXICILLIN',
  'CEFTRIAXONE',
  'KETOROLAC',
  'OMEPRAZOLE',
  'LANSOPRAZOLE',
  'PARACETAMOL',
  'LEVOFLOXACIN',
  'CIPROFLOXACIN',
  'CEFADROXIL',
  'CEFIXIME',
  'RANITIDINE',
  'DEXAMETHASONE',
  'MELOXICAM',
  'METHYL',
  'ONDANSETRON',
  'TRAMADOL',
  'CITICOLINE',
  'PIRACETAM',
  'ACYCLOVIR',
  'VALACYCLOVIR',
  'AZITHROMYCIN',
];

export function tokenizeDrug(str) {
  let s = stripVariantTags(str)
    .replace(/,/g, '.')
    .replace(/(\d)([A-Z])/g, '$1 $2')
    .replace(/([A-Z])(\d)/g, '$1 $2')
    .replace(/DUARATUS/g, '200')
    .replace(/SERATUS/g, '100')
    .replace(/LIMA\s*RATUS/g, '500')
    .replace(/\b(SYRUP|SIRUP|SYR)\b/g, 'SYR')
    .replace(/\b(TABLET|TAB|TBL)\b/g, 'TAB')
    .replace(/\b(KAPLET|KAPL|CAPL|CPT)\b/g, 'CPT')
    .replace(/\b(KAPSUL|KAPS|CAPSUL|CAPS|CAP)\b/g, 'CAP')
    .replace(/\b(INJEKSI|INJECTION|INJ)\b/g, 'INJ')
    .replace(/\b(DROPS|DROP)\b/g, 'DROP')
    .replace(/\b(SUSPENSI|SUSP|SUS)\b/g, 'SUSP')
    .replace(/\b(EMULGEL|GEL)\b/g, 'GEL')
    .replace(/\b(OINTMENT|OINT)\b/g, 'OINT')
    .replace(/\b(CREAM|GREAM|CR)\b/g, 'CR')
    .replace(/\b(GRAM|GR|G)\b/g, 'GR')
    .replace(/\bF\s*-?\s*C\b/g, 'FC')
    .replace(/\bS\s*-?\s*C\b/g, 'SC')
    .replace(/\bE\s*-?\s*C\b/g, 'EC')
    .replace(/[^A-Z0-9.]+/g, ' ')
    .trim();

  // Normalisasi sinonim DS = DRY SYR
  s = s.replace(/\bDS\b/g, 'DRY SYR').replace(/\bFDS\b/g, 'FORTE DRY SYR');

  return s.split(/\s+/).filter(Boolean);
}

export function levenshteinDistance(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  const m = s1.length;
  const n = s2.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

export function stringSimilarity(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  const maxLen = Math.max(s1.length, s2.length);
  return 1 - levenshteinDistance(s1, s2) / maxLen;
}

function diceSimilarity(a, b) {
  const s1 = String(a || '').replace(/\s+/g, '');
  const s2 = String(b || '').replace(/\s+/g, '');
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) return 0;
  const bigrams = new Map();
  for (let i = 0; i < s1.length - 1; i++) {
    const bg = s1.slice(i, i + 2);
    bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
  }
  let matches = 0;
  for (let i = 0; i < s2.length - 1; i++) {
    const bg = s2.slice(i, i + 2);
    const cnt = bigrams.get(bg) || 0;
    if (cnt > 0) {
      bigrams.set(bg, cnt - 1);
      matches++;
    }
  }
  return (2 * matches) / (s1.length + s2.length - 2);
}

const DOSE_NOISE_TOKENS = new Set(['60', '120', '30', '15', '10', '20', '100S', '24S']);
const DOSAGE_FORMS = ['INJ', 'TAB', 'CPT', 'CAP', 'SYR', 'DROP', 'SUSP', 'CR', 'OINT', 'GEL', 'INFUS', 'SUPP', 'EFF', 'POWDER'];

function scoreCandidateProduct(itemTokens, cleanedNorm, p) {
  const pTokens = tokenizeDrug(p.nama_obat);
  const pPdfTokens = p.nama_pdf ? tokenizeDrug(p.nama_pdf) : [];
  if (pTokens.length === 0 || itemTokens.length === 0) return 0;

  const firstWord = itemTokens[0];
  const rootSim = Math.max(
    stringSimilarity(firstWord, pTokens[0]),
    pPdfTokens[0] ? stringSimilarity(firstWord, pPdfTokens[0]) : 0
  );

  const pNormStr = pTokens.join(' ');
  const iNormStr = itemTokens.join(' ');
  const fullDice = Math.max(diceSimilarity(iNormStr, pNormStr), diceSimilarity(cleanedNorm, p.nama_obat));

  // Harus punya kemiripan root kata merek >= 0.68 atau overall bigram >= 0.72
  if (rootSim < 0.68 && fullDice < 0.72) return 0;

  let score = rootSim === 1 ? 48 : Math.round(rootSim * 44);

  const pAll = new Set([...pTokens, ...pPdfTokens]);
  const iSet = new Set(itemTokens);

  // Token overlap (exact or fuzzy >= 0.8)
  let tokenMatches = 0;
  for (const tok of iSet) {
    if (pAll.has(tok)) {
      tokenMatches += /^\d+(\.\d+)?$/.test(tok) ? 1.5 : 1;
    } else if (tok.length >= 4) {
      for (const pt of pAll) {
        if (stringSimilarity(tok, pt) >= 0.8) {
          tokenMatches += 0.75;
          break;
        }
      }
    }
  }
  const unionSize = Math.max(1, iSet.size);
  score += Math.round((tokenMatches / unionSize) * 26);

  // Cek angka dosis (misal 100 vs 200, 5 vs 10, 450 vs 600)
  const itemNums = itemTokens.filter(
    (t) => /^\d+(\.\d+)?$/.test(t) && !DOSE_NOISE_TOKENS.has(t)
  );
  const prodNums = pTokens.filter(
    (t) => /^\d+(\.\d+)?$/.test(t) && !DOSE_NOISE_TOKENS.has(t)
  );
  if (itemNums.length > 0 && prodNums.length > 0) {
    const numMatch = itemNums.some((n) => prodNums.includes(n));
    score += numMatch ? 18 : -32;
  } else if (itemNums.length > 0 && prodNums.length === 0) {
    // Jika input punya angka spesifik (misal 500) tapi produk tidak punya varian dosis
    score -= 6;
  }

  // Cek kompatibilitas bentuk sediaan (INJ vs TAB vs SYR vs DROP)
  const iForms = DOSAGE_FORMS.filter((f) => iSet.has(f));
  const pForms = DOSAGE_FORMS.filter((f) => pAll.has(f));
  if (iForms.length > 0 && pForms.length > 0) {
    const isSolid = (f) => f === 'TAB' || f === 'CPT' || f === 'CAP';
    const isLiq = (f) => f === 'SYR' || f === 'SUSP';
    const formCompatible = iForms.some(
      (f) =>
        pForms.includes(f) ||
        (isSolid(f) && pForms.some(isSolid)) ||
        (isLiq(f) && pForms.some(isLiq))
    );
    score += formCompatible ? 12 : -28;
  } else if (iForms.length === 0 && pForms.length > 0) {
    // Jika input tanpa keterangan bentuk sediaan, prioritaskan tablet/kaplet/kapsul standar
    if (pForms.some((pf) => pf === 'TAB' || pf === 'CPT' || pf === 'CAP')) {
      score += 2;
    }
  }

  // Boost kecocokan string penuh
  score += Math.round(fullDice * 14);

  return Math.max(0, Math.min(99, score));
}

/**
 * Cari daftar kandidat teratas berdasarkan Fuzzy Matching untuk autocomplete / bantuan mapping.
 */
export function rankFuzzyProducts(hospitalItemName, products, limit = 5) {
  const cleaned = stripVariantTags(hospitalItemName);
  if (!cleaned) return [];
  for (const bad of NON_SANBE_LOOKALIKES) {
    if (cleaned.startsWith(bad)) return [];
  }
  const itemTokens = tokenizeDrug(cleaned);
  if (itemTokens.length === 0) return [];
  if (GENERIC_WORDS.has(itemTokens[0]) || itemTokens[0].length < 3) return [];

  const ranked = [];
  for (const p of products) {
    if (normalizeName(p.nama_obat) === cleaned || normalizeName(p.nama_pdf) === cleaned) {
      ranked.push({ product: p, score: 100 });
      continue;
    }
    const sc = scoreCandidateProduct(itemTokens, cleaned, p);
    if (sc >= 52) ranked.push({ product: p, score: sc });
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, limit);
}

/**
 * Cari saran obat Master SANBE untuk nama item RS via Fuzzy Matching (Levenshtein + Bigram Dice + Token Dosis).
 */
export function suggestSanbeProduct(hospitalItemName, products, supplierHint = '') {
  const cleaned = stripVariantTags(hospitalItemName);
  if (!cleaned) return { product: null, confidence: 'none', score: 0 };

  const supUpper = normalizeName(supplierHint);
  if (supUpper && supUpper !== '-' && supUpper !== 'SANBE') {
    return { product: null, confidence: 'non_sanbe_supplier', score: 0 };
  }

  for (const bad of NON_SANBE_LOOKALIKES) {
    if (cleaned.startsWith(bad)) {
      return { product: null, confidence: 'none', score: 0 };
    }
  }

  // 1. Exact match nama_obat atau nama_pdf
  for (const p of products) {
    if (normalizeName(p.nama_obat) === cleaned || normalizeName(p.nama_pdf) === cleaned) {
      return { product: p, confidence: 'high', score: 100 };
    }
  }

  // 2. Multi-signal Fuzzy Matching (mengakomodasi typo 1-2 huruf & variasi format Excel RS)
  const itemTokens = tokenizeDrug(cleaned);
  if (itemTokens.length === 0) return { product: null, confidence: 'none', score: 0 };
  const firstWord = itemTokens[0];
  if (GENERIC_WORDS.has(firstWord) || firstWord.length < 3) {
    return { product: null, confidence: 'none', score: 0 };
  }

  let best = null;
  let bestScore = 0;
  for (const p of products) {
    const sc = scoreCandidateProduct(itemTokens, cleaned, p);
    if (sc > bestScore) {
      bestScore = sc;
      best = p;
    }
  }

  if (best && bestScore >= 76) {
    return { product: best, confidence: 'high', score: bestScore };
  }
  if (best && bestScore >= 58) {
    return { product: best, confidence: 'medium', score: bestScore };
  }
  return { product: null, confidence: 'none', score: bestScore };
}
