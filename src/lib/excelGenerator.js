import ExcelJS from 'exceljs';
import { normalizeName, parseExcelNumber, parsePastedMatrix } from './pasteParser.js';

function sanitizeSheetName(name, fallbackIdx, usedNames) {
  const cleaned = String(name || `Sheet${fallbackIdx + 1}`)
    .replace(/[\\/?*[\]:]/g, '-')
    .trim();
  let candidate = cleaned.slice(0, 31) || `Sheet${fallbackIdx + 1}`;
  let counter = 2;
  while (usedNames.has(candidate)) {
    const suffix = `_${counter++}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
  }
  usedNames.add(candidate);
  return candidate;
}

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

function appendDoctorPageSheet(wb, page, pageIdx, usedNames) {
  const sheetName = sanitizeSheetName(
    `${page.periodLabel || 'Rekap'}_${page.doctorName || ''}`.replace(/\s+/g, '_'),
    pageIdx,
    usedNames
  );

  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1 },
  });

  ws.columns = [
    { width: 7 },  // A: NO
    { width: 34 }, // B: ITEM
    { width: 16 }, // C: HNA
    { width: 11 }, // D: UNIT
    { width: 18 }, // E: VALUE
  ];

  ws.mergeCells('A1:E1');
  const r1 = ws.getCell('A1');
  r1.value = String(page.reportTitle || 'MONITOR SALES APOTEK').toUpperCase();
  r1.font = { name: 'Calibri', size: 12, bold: true };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('A2:E2');
  const r2 = ws.getCell('A2');
  r2.value = page.nio ? `NIO : ${page.nio}` : 'NIO : -';
  r2.font = { name: 'Calibri', size: 11, bold: true };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };

  if (page.showDoctorSubtitle && page.doctorName) {
    ws.mergeCells('A3:E3');
    const r3 = ws.getCell('A3');
    r3.value = `DOKTER : ${String(page.doctorName).toUpperCase()}`;
    r3.font = { name: 'Calibri', size: 10, italic: true };
    r3.alignment = { horizontal: 'center', vertical: 'middle' };
  } else {
    ws.getRow(3).height = 8;
  }

  ws.mergeCells('A4:A5');
  ws.mergeCells('B4:B5');
  ws.mergeCells('C4:C5');
  ws.mergeCells('D4:E4');

  ws.getCell('A4').value = 'NO';
  ws.getCell('B4').value = 'ITEM';
  ws.getCell('C4').value = 'HNA';
  ws.getCell('D4').value = String(page.periodLabel || '');
  ws.getCell('D5').value = 'UNIT';
  ws.getCell('E5').value = 'VALUE';

  for (const rNum of [4, 5]) {
    for (let c = 1; c <= 5; c++) {
      const cell = ws.getRow(rNum).getCell(c);
      cell.font = { name: 'Calibri', size: 11, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = THIN_BORDER;
    }
  }

  const items = page.items || [];
  const startDataRow = 6;

  items.forEach((it, idx) => {
    const rowNum = startDataRow + idx;
    const row = ws.getRow(rowNum);
    row.getCell(1).value = Number(it.line_no ?? idx + 1);
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(2).value = String(it.item_label || '').toUpperCase();
    row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };

    row.getCell(3).value = Number(it.hna || 0);
    row.getCell(3).numFmt = '#,##0';
    row.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };

    row.getCell(4).value = Number(it.unit || 0);
    row.getCell(4).numFmt = Number.isInteger(Number(it.unit)) ? '#,##0' : '#,##0.##';
    row.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };

    row.getCell(5).value = { formula: `C${rowNum}*D${rowNum}`, result: Number(it.value || 0) };
    row.getCell(5).numFmt = '#,##0';
    row.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };

    for (let c = 1; c <= 5; c++) {
      row.getCell(c).font = { name: 'Calibri', size: 11 };
      row.getCell(c).border = THIN_BORDER;
    }
  });

  const totalRowNum = startDataRow + items.length;
  const btRowNum = totalRowNum + 1;

  ws.mergeCells(`A${totalRowNum}:D${totalRowNum}`);
  ws.getCell(`A${totalRowNum}`).value = 'TOTAL';
  ws.getCell(`A${totalRowNum}`).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(`E${totalRowNum}`).value =
    items.length > 0
      ? { formula: `SUM(E${startDataRow}:E${totalRowNum - 1})`, result: Number(page.totalValue || 0) }
      : 0;
  ws.getCell(`E${totalRowNum}`).numFmt = '#,##0';
  ws.getCell(`E${totalRowNum}`).alignment = { horizontal: 'right', vertical: 'middle' };

  for (let c = 1; c <= 5; c++) {
    const cell = ws.getRow(totalRowNum).getCell(c);
    cell.font = { name: 'Calibri', size: 11, bold: true };
    cell.border = THIN_BORDER;
  }

  ws.mergeCells(`A${btRowNum}:D${btRowNum}`);
  ws.getCell(`A${btRowNum}`).value = 'TOTAL BT';
  ws.getCell(`A${btRowNum}`).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(`E${btRowNum}`).value = Number(page.totalBt || 0);
  ws.getCell(`E${btRowNum}`).numFmt = '#,##0';
  ws.getCell(`E${btRowNum}`).alignment = { horizontal: 'right', vertical: 'middle' };

  for (let c = 1; c <= 5; c++) {
    const cell = ws.getRow(btRowNum).getCell(c);
    cell.font = { name: 'Calibri', size: 11, bold: true };
    cell.border = THIN_BORDER;
  }

  if (page.footerLeft || page.footerRight) {
    const fRow = btRowNum + 2;
    if (page.footerLeft) ws.getCell(`A${fRow}`).value = String(page.footerLeft);
    if (page.footerRight) {
      ws.getCell(`E${fRow}`).value = String(page.footerRight);
      ws.getCell(`E${fRow}`).alignment = { horizontal: 'right' };
    }
  }

  const docFooterLabel = String(page.doctorFooterText || page.doctorName || '').trim();
  if (page.showDoctorFooter && docFooterLabel) {
    const dfRow = btRowNum + 3;
    ws.getCell(`A${dfRow}`).value = `Dokter : ${docFooterLabel}`;
    ws.getCell(`A${dfRow}`).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF555555' } };
  }
}

/**
 * Bangun workbook ExcelJS untuk laporan per dokter (1 atau multi-halaman).
 */
export function buildMonitorSalesWorkbook(pages) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sistem Rekap SANBE';
  wb.created = new Date();

  const usedNames = new Set();
  pages.forEach((page, pageIdx) => {
    appendDoctorPageSheet(wb, page, pageIdx, usedNames);
  });

  return wb;
}

/**
 * Bangun workbook ExcelJS lengkap untuk 1 Rumah Sakit:
 * - Sheet REKAP_PER_DOKTER (ringkasan setiap dokter di RS tsb)
 * - Sheet REKAP_OBAT_RS (total seluruh obat SANBE di RS tsb)
 * - Sheet detail tiap dokter format 003R 031
 */
export function buildHospitalBundleWorkbook({
  hospitalName,
  reportTitle,
  periodLabel,
  doctorRecaps,
  hospitalItems,
  grandTotalValue,
  grandTotalBt,
  includeSummarySheets = false,
  showDoctorSubtitle = false,
  showDoctorFooter = false,
  footerLeft = '',
  footerRight = '',
}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sistem Rekap SANBE';
  wb.created = new Date();
  const usedNames = new Set();

  if (includeSummarySheets) {
    // Sheet Ringkasan per Dokter di RS ini
    const wsSummary = wb.addWorksheet(sanitizeSheetName('REKAP_DOKTER_RS', 0, usedNames));
    wsSummary.columns = [
      { width: 6 },
      { width: 38 },
      { width: 26 },
      { width: 12 },
      { width: 18 },
      { width: 18 },
    ];
    wsSummary.mergeCells('A1:F1');
    wsSummary.getCell('A1').value = `REKAP PEMAKAIAN OBAT PER DOKTER — ${String(hospitalName || '').toUpperCase()}`;
    wsSummary.getCell('A1').font = { name: 'Calibri', size: 12, bold: true };
    wsSummary.getCell('A1').alignment = { horizontal: 'center' };

    wsSummary.mergeCells('A2:F2');
    wsSummary.getCell('A2').value = `PERIODE : ${periodLabel || '-'}`;
    wsSummary.getCell('A2').font = { name: 'Calibri', size: 11, bold: true };
    wsSummary.getCell('A2').alignment = { horizontal: 'center' };

    const hdr = wsSummary.getRow(4);
    ['NO', 'NAMA DOKTER', 'NIO', 'JML ITEM', 'TOTAL VALUE', 'TOTAL BT'].forEach((h, i) => {
      const c = hdr.getCell(i + 1);
      c.value = h;
      c.font = { bold: true };
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.border = THIN_BORDER;
    });

    (doctorRecaps || []).forEach((d, idx) => {
      const row = wsSummary.getRow(5 + idx);
      row.getCell(1).value = idx + 1;
      row.getCell(1).alignment = { horizontal: 'center' };
      row.getCell(2).value = d.doctor_name;
      row.getCell(3).value = d.nio || '-';
      row.getCell(4).value = d.items?.length || 0;
      row.getCell(4).alignment = { horizontal: 'center' };
      row.getCell(5).value = Number(d.totalValue || 0);
      row.getCell(5).numFmt = '#,##0';
      row.getCell(6).value = Number(d.totalBt || 0);
      row.getCell(6).numFmt = '#,##0';
      for (let c = 1; c <= 6; c++) row.getCell(c).border = THIN_BORDER;
    });

    const totRowNum = 5 + (doctorRecaps?.length || 0);
    wsSummary.mergeCells(`A${totRowNum}:D${totRowNum}`);
    wsSummary.getCell(`A${totRowNum}`).value = 'TOTAL RUMAH SAKIT';
    wsSummary.getCell(`A${totRowNum}`).alignment = { horizontal: 'center' };
    wsSummary.getCell(`E${totRowNum}`).value = Number(grandTotalValue || 0);
    wsSummary.getCell(`E${totRowNum}`).numFmt = '#,##0';
    wsSummary.getCell(`F${totRowNum}`).value = Number(grandTotalBt || 0);
    wsSummary.getCell(`F${totRowNum}`).numFmt = '#,##0';
    for (let c = 1; c <= 6; c++) {
      wsSummary.getRow(totRowNum).getCell(c).font = { bold: true };
      wsSummary.getRow(totRowNum).getCell(c).border = THIN_BORDER;
    }

    // Sheet Gabungan Pemakaian Obat RS
    appendDoctorPageSheet(
      wb,
      {
        reportTitle: `${reportTitle} (GABUNGAN RS)`,
        nio: `PERIODE ${periodLabel || '-'}`,
        periodLabel,
        doctorName: 'REKAP_OBAT_RS',
        showDoctorFooter: false,
        items: hospitalItems || [],
        totalValue: grandTotalValue,
        totalBt: grandTotalBt,
      },
      1,
      usedNames
    );
  }

  // Sheet Detail per Dokter (masing-masing rekap 1 sheet terpisah)
  (doctorRecaps || []).forEach((d, idx) => {
    appendDoctorPageSheet(
      wb,
      {
        reportTitle,
        nio: d.nio,
        periodLabel,
        doctorName: d.doctor_name,
        showDoctorSubtitle: d.showDoctorSubtitle ?? showDoctorSubtitle,
        showDoctorFooter: d.showDoctorFooter ?? showDoctorFooter,
        doctorFooterText: d.doctorFooterText || d.doctor_name || '',
        footerLeft: d.footerLeft ?? footerLeft,
        footerRight: d.footerRight ?? footerRight,
        items: d.items,
        totalValue: d.totalValue,
        totalBt: d.totalBt,
      },
      idx,
      usedNames
    );
  });

  return wb;
}

async function triggerWorkbookDownload(wb, filename) {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function generateMonitorSalesExcel(pages, filename = 'MONITOR-SALES-SANBE.xlsx') {
  const wb = buildMonitorSalesWorkbook(pages);
  await triggerWorkbookDownload(wb, filename);
}

export async function generateHospitalBundleExcel(bundle, filename = 'LAPORAN-RS-SANBE.xlsx') {
  const wb = buildHospitalBundleWorkbook(bundle);
  await triggerWorkbookDownload(wb, filename);
}

/**
 * Bangun file Excel (.xlsx) untuk Export data input Handsontable / Template pengisian di Excel.
 * Berisi Sheet 1 `Input Penjualan` (bisa langsung diisi lalu di-import kembali ke sistem),
 * plus Sheet referensi Dokter RS & Master Obat SANBE.
 */
export function buildInputGridWorkbook({
  rawRows = [],
  resolvedRows = [],
  hospital = null,
  periodLabel = '',
  hospitalDoctors = [],
  doctors = [],
  products = [],
}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sistem Rekap SANBE';
  wb.created = new Date();

  const ws = wb.addWorksheet('Input Penjualan');
  ws.columns = [
    { width: 6 },  // A: No
    { width: 38 }, // B: Nama Item RS
    { width: 12 }, // C: Unit
    { width: 34 }, // D: Dokter
    { width: 38 }, // E: Produk SANBE (Opsional)
    { width: 15 }, // F: HNA (Opsional)
  ];

  ws.mergeCells('A1:F1');
  ws.getCell('A1').value = `INPUT DATA PENJUALAN OBAT — ${String(hospital?.name || 'RUMAH SAKIT').toUpperCase()}${periodLabel ? ` (PERIODE ${periodLabel})` : ''}`;
  ws.getCell('A1').font = { name: 'Calibri', size: 12, bold: true };

  ws.mergeCells('A2:F2');
  ws.getCell('A2').value = 'Petunjuk: Isi kolom Nama Item RS, Unit, dan Dokter. Kolom Produk SANBE & HNA boleh dikosongkan karena akan dicocokkan otomatis saat file di-import.';
  ws.getCell('A2').font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };

  const headers = ['No', 'Nama Item RS', 'Unit', 'Dokter', 'Produk SANBE (Opsional)', 'HNA (Opsional)'];
  const hdrRow = ws.getRow(4);
  headers.forEach((h, i) => {
    const c = hdrRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
    c.alignment = { horizontal: i === 0 || i === 2 ? 'center' : 'left', vertical: 'middle' };
    c.border = THIN_BORDER;
  });

  const resolvedByIdx = new Map((resolvedRows || []).map((r) => [r.idx, r]));
  const nonEmptyRows = (rawRows || []).filter((r) => String(r.hospital_item_name || '').trim() !== '');
  const prodById = new Map((products || []).map((p) => [p.id, p]));

  if (nonEmptyRows.length > 0) {
    nonEmptyRows.forEach((row, idx) => {
      const rIdx = rawRows.indexOf(row);
      const res = resolvedByIdx.get(rIdx);
      const pid = res?.sanbe_product_id || row.sanbe_product_id || null;
      const prod = pid ? prodById.get(Number(pid)) : null;

      const excelRow = ws.getRow(5 + idx);
      excelRow.getCell(1).value = idx + 1;
      excelRow.getCell(1).alignment = { horizontal: 'center' };
      excelRow.getCell(2).value = row.hospital_item_name || '';
      excelRow.getCell(3).value = Number(row.unit || 0);
      excelRow.getCell(3).alignment = { horizontal: 'right' };
      excelRow.getCell(4).value = row.doctor_name || '';
      excelRow.getCell(5).value = prod ? `${prod.no_urut}. ${prod.nama_obat}` : '';
      excelRow.getCell(6).value = row.custom_hna != null && row.custom_hna !== '' ? Number(row.custom_hna) : '';
      for (let c = 1; c <= 6; c++) {
        excelRow.getCell(c).font = { name: 'Calibri', size: 10.5 };
        excelRow.getCell(c).border = THIN_BORDER;
      }
    });
  } else {
    // Beri 15 baris siap isi + 1 contoh baris panduan
    for (let i = 0; i < 15; i++) {
      const excelRow = ws.getRow(5 + i);
      excelRow.getCell(1).value = i + 1;
      excelRow.getCell(1).alignment = { horizontal: 'center' };
      for (let c = 1; c <= 6; c++) {
        excelRow.getCell(c).font = { name: 'Calibri', size: 10.5 };
        excelRow.getCell(c).border = THIN_BORDER;
      }
    }
  }

  // Sheet 2: Referensi Dokter RS
  if (hospital?.id && hospitalDoctors.length > 0) {
    const docById = new Map((doctors || []).map((d) => [d.id, d]));
    const hospDocs = hospitalDoctors
      .filter((hd) => hd.hospital_id === hospital.id && hd.is_active !== false)
      .sort((a, b) => String(a.doctor_seq_code || '').localeCompare(String(b.doctor_seq_code || '')));

    if (hospDocs.length > 0) {
      const wsDoc = wb.addWorksheet('Referensi Dokter RS');
      wsDoc.columns = [{ width: 10 }, { width: 38 }, { width: 22 }, { width: 22 }];
      wsDoc.getRow(1).values = ['Kode Urut', 'Nama Dokter', 'Spesialisasi', 'Format NIO'];
      for (let c = 1; c <= 4; c++) {
        wsDoc.getRow(1).getCell(c).font = { bold: true };
        wsDoc.getRow(1).getCell(c).border = THIN_BORDER;
      }
      hospDocs.forEach((hd, idx) => {
        const d = docById.get(hd.doctor_id);
        const r = wsDoc.getRow(2 + idx);
        r.values = [hd.doctor_seq_code || '', hd.hospital_doctor_name || '', d?.specialty || '', hd.nio_template || ''];
      });
    }
  }

  // Sheet 3: Referensi Master Obat SANBE
  if (products.length > 0) {
    const wsProd = wb.addWorksheet('Referensi Obat SANBE');
    wsProd.columns = [{ width: 8 }, { width: 34 }, { width: 26 }, { width: 18 }, { width: 14 }];
    wsProd.getRow(1).values = ['No', 'Nama Obat SANBE', 'Nama PDF', 'Kemasan', 'HNA'];
    for (let c = 1; c <= 5; c++) {
      wsProd.getRow(1).getCell(c).font = { bold: true };
      wsProd.getRow(1).getCell(c).border = THIN_BORDER;
    }
    products.forEach((p, idx) => {
      const r = wsProd.getRow(2 + idx);
      r.values = [p.no_urut, p.nama_obat, p.nama_pdf || '', p.kemasan || '', Number(p.hna || 0)];
      r.getCell(5).numFmt = '#,##0';
    });
  }

  return wb;
}

export async function generateInputGridExcel(params, filename = 'INPUT-SANBE.xlsx') {
  const wb = buildInputGridWorkbook(params);
  await triggerWorkbookDownload(wb, filename);
}

function unwrapExcelCell(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      return val.richText.map((t) => t.text || '').join('');
    }
    if (val.result !== undefined) return unwrapExcelCell(val.result);
    if (val.text !== undefined) return String(val.text);
    if (val instanceof Date) return val.toISOString().slice(0, 10);
  }
  return String(val);
}

/**
 * Parse file Excel (.xlsx) yang di-import (mendukung Template Sistem maupun Excel penjualan RS nov26m1/m2/m3).
 */
export async function parseInputExcelFile(arrayBuffer, { products = [], fallbackDoctor = '' } = {}) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(arrayBuffer);

  const ws =
    wb.getWorksheet('Input Penjualan') ||
    wb.worksheets.find((s) => s.rowCount > 0) ||
    wb.worksheets[0];

  if (!ws) {
    return { rows: [], detectedFormat: 'empty' };
  }

  const maxCols = Math.max(ws.columnCount || 0, 20);
  const matrix = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const arr = [];
    let hasContent = false;
    for (let c = 1; c <= maxCols; c++) {
      const txt = unwrapExcelCell(row.getCell(c).value).trim();
      if (txt !== '') hasContent = true;
      arr.push(txt);
    }
    if (hasContent) {
      // Pangkas kolom kosong di kanan agar deteksi lebar kolom akurat
      let lastNonEmpty = arr.length - 1;
      while (lastNonEmpty >= 0 && arr[lastNonEmpty] === '') lastNonEmpty--;
      matrix.push(arr.slice(0, lastNonEmpty + 1));
    }
  }

  if (matrix.length === 0) {
    return { rows: [], detectedFormat: 'empty' };
  }

  // Cek apakah file berasal dari Template Input Sistem (lebar ringkas <= 8 kolom & memakai header NAMA ITEM RS)
  const templateHdrIdx = matrix.findIndex((r) => {
    if (r.length > 8) return false;
    const lower = r.map((c) => normalizeName(c));
    return (
      lower.some((c) => c === 'NAMA ITEM RS' || (ws.name === 'Input Penjualan' && c === 'NAMA ITEM')) &&
      lower.some((c) => c === 'UNIT' || c === 'JUMLAH' || c === 'QTY')
    );
  });

  if (templateHdrIdx >= 0) {
    const hdr = matrix[templateHdrIdx].map((c) => normalizeName(c));
    const idxItem = hdr.findIndex((c) => c === 'NAMA ITEM RS' || c === 'NAMA ITEM');
    const idxUnit = hdr.findIndex((c) => c === 'UNIT' || c === 'JUMLAH' || c === 'QTY');
    const idxDoc = hdr.findIndex((c) => c === 'DOKTER' || c === 'NAMA DOKTER');
    const idxMaster = hdr.findIndex((c) => c.includes('PRODUK SANBE') || c.includes('MASTER OBAT'));
    const idxHna = hdr.findIndex((c) => c.startsWith('HNA'));

    const prodLookup = new Map();
    for (const p of products) {
      prodLookup.set(`${p.no_urut}`, p.id);
      prodLookup.set(normalizeName(`${p.no_urut}. ${p.nama_obat}`), p.id);
      prodLookup.set(normalizeName(p.nama_obat), p.id);
      if (p.nama_pdf) prodLookup.set(normalizeName(p.nama_pdf), p.id);
    }

    const parsed = [];
    for (let i = templateHdrIdx + 1; i < matrix.length; i++) {
      const r = matrix[i];
      const item = String(r[idxItem] || '').trim();
      if (!item) continue;

      const masterStr = idxMaster >= 0 ? normalizeName(r[idxMaster] || '') : '';
      let mappedId = null;
      if (masterStr) {
        mappedId = prodLookup.get(masterStr) || null;
        if (!mappedId) {
          const numMatch = masterStr.match(/^(\d+)\./);
          if (numMatch) mappedId = prodLookup.get(numMatch[1]) || null;
        }
      }

      const rawHna = idxHna >= 0 ? String(r[idxHna] || '').trim() : '';
      const customHna = rawHna !== '' ? parseExcelNumber(rawHna) : null;

      parsed.push({
        hospital_item_name: item,
        satuan_rs: '',
        unit: idxUnit >= 0 ? parseExcelNumber(r[idxUnit]) : 0,
        doctor_name: (idxDoc >= 0 ? r[idxDoc] : '') || fallbackDoctor || '',
        supplier: '',
        sanbe_product_id: mappedId,
        custom_hna: customHna && customHna > 0 ? customHna : null,
      });
    }

    return { rows: parsed, detectedFormat: 'excel_template' };
  }

  // Fallback: file Excel laporan RS langsung (misal nov26m1 / nov26m2 / nov26m3 atau bebas 2-4 kolom)
  return parsePastedMatrix(matrix, fallbackDoctor);
}
