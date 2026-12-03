import { jsPDF } from 'jspdf';
import autoTableImport from 'jspdf-autotable';
import { formatIdNumber } from './pasteParser.js';

const autoTable =
  typeof autoTableImport === 'function' ? autoTableImport : autoTableImport?.default;

/**
 * Render satu halaman detail per dokter identik dengan 003R 031 09.26-10.26.pdf.
 */
function drawDoctorDetailPage(doc, page) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 18;
  const tableWidth = pageWidth - marginX * 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(0, 0, 0);
  doc.text(String(page.reportTitle || 'MONITOR SALES APOTEK').toUpperCase(), pageWidth / 2, 26, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  const nioText = page.nio ? `NIO : ${page.nio}` : 'NIO : -';
  doc.text(nioText, pageWidth / 2, 32, { align: 'center' });

  let startY = 38;
  if (page.showDoctorSubtitle && page.doctorName) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`DOKTER : ${String(page.doctorName).toUpperCase()}`, pageWidth / 2, 37.5, {
      align: 'center',
    });
    startY = 42;
  }

  const visibleItems = page.items || [];

  const head = [
    [
      { content: 'NO', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
      { content: 'ITEM', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
      { content: 'HNA', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
      {
        content: String(page.periodLabel || ''),
        colSpan: 2,
        styles: { halign: 'center', valign: 'middle' },
      },
    ],
    [
      { content: 'UNIT', styles: { halign: 'center', valign: 'middle' } },
      { content: 'VALUE', styles: { halign: 'center', valign: 'middle' } },
    ],
  ];

  const body = visibleItems.map((it, idx) => [
    { content: String(it.line_no ?? idx + 1), styles: { halign: 'center' } },
    { content: String(it.item_label || '').toUpperCase(), styles: { halign: 'left' } },
    { content: formatIdNumber(it.hna, 0), styles: { halign: 'right' } },
    {
      content: formatIdNumber(it.unit, Number.isInteger(Number(it.unit)) ? 0 : 2),
      styles: { halign: 'right' },
    },
    { content: formatIdNumber(it.value, 0), styles: { halign: 'right' } },
  ]);

  body.push([
    { content: 'TOTAL', colSpan: 4, styles: { halign: 'center', fontStyle: 'bold' } },
    { content: formatIdNumber(page.totalValue, 0), styles: { halign: 'right', fontStyle: 'bold' } },
  ]);

  body.push([
    { content: 'TOTAL BT', colSpan: 4, styles: { halign: 'center', fontStyle: 'bold' } },
    { content: formatIdNumber(page.totalBt, 0), styles: { halign: 'right', fontStyle: 'bold' } },
  ]);

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX },
    tableWidth,
    head,
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.35,
      cellPadding: { top: 1.6, right: 2.5, bottom: 1.6, left: 2.5 },
      fillColor: [255, 255, 255],
    },
    headStyles: {
      font: 'helvetica',
      fontStyle: 'bold',
      fontSize: 9.5,
      textColor: [0, 0, 0],
      fillColor: [255, 255, 255],
      lineColor: [0, 0, 0],
      lineWidth: 0.35,
    },
    columnStyles: {
      0: { cellWidth: 13 },
      1: { cellWidth: 71 },
      2: { cellWidth: 32 },
      3: { cellWidth: 20 },
      4: { cellWidth: 38 },
    },
  });

  const finalY = doc.lastAutoTable?.finalY || 120;
  if (page.footerLeft || page.footerRight) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    if (page.footerLeft) {
      doc.text(String(page.footerLeft), marginX, finalY + 12, { align: 'left' });
    }
    if (page.footerRight) {
      doc.text(String(page.footerRight), pageWidth - marginX, finalY + 12, { align: 'right' });
    }
  }

  // Footer bawah halaman: nama dokter opsional sebagai pengingat pemilik rekap
  const docFooterLabel = String(page.doctorFooterText || page.doctorName || '').trim();
  if (page.showDoctorFooter && docFooterLabel) {
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(90, 90, 90);
    doc.text(`Dokter : ${docFooterLabel}`, marginX, pageHeight - 12, { align: 'left' });
    doc.setTextColor(0, 0, 0);
  }
}

/**
 * Render halaman Ringkasan Rumah Sakit (Rekap per Dokter di RS tersebut + Total Gabungan RS).
 */
function drawHospitalSummaryPage(doc, summary) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 15;
  const tableWidth = pageWidth - marginX * 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(0, 0, 0);
  doc.text(
    `REKAP PEMAKAIAN OBAT PER DOKTER — ${String(summary.hospitalName || 'RUMAH SAKIT').toUpperCase()}`,
    pageWidth / 2,
    22,
    { align: 'center' }
  );

  doc.setFontSize(10.5);
  doc.text(`PERIODE : ${summary.periodLabel || '-'}`, pageWidth / 2, 28, {
    align: 'center',
  });

  const rows = (summary.doctorRecaps || []).map((d, idx) => [
    { content: String(idx + 1), styles: { halign: 'center' } },
    { content: String(d.doctor_name || ''), styles: { halign: 'left' } },
    { content: String(d.nio || '-'), styles: { halign: 'left' } },
    { content: String(d.items?.length || 0), styles: { halign: 'center' } },
    { content: formatIdNumber(d.totalValue, 0), styles: { halign: 'right' } },
    { content: formatIdNumber(d.totalBt, 0), styles: { halign: 'right' } },
  ]);

  rows.push([
    { content: 'TOTAL RUMAH SAKIT', colSpan: 4, styles: { halign: 'center', fontStyle: 'bold' } },
    {
      content: formatIdNumber(summary.grandTotalValue, 0),
      styles: { halign: 'right', fontStyle: 'bold' },
    },
    {
      content: formatIdNumber(summary.grandTotalBt, 0),
      styles: { halign: 'right', fontStyle: 'bold' },
    },
  ]);

  autoTable(doc, {
    startY: 34,
    margin: { left: marginX, right: marginX },
    tableWidth,
    head: [['NO', 'NAMA DOKTER', 'NIO', 'ITEM', 'TOTAL VALUE', 'TOTAL BT']],
    body: rows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      cellPadding: 1.8,
      fillColor: [255, 255, 255],
    },
    headStyles: {
      fontStyle: 'bold',
      textColor: [0, 0, 0],
      fillColor: [241, 245, 249],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 66 },
      2: { cellWidth: 38 },
      3: { cellWidth: 12 },
      4: { cellWidth: 28 },
      5: { cellWidth: 26 },
    },
  });
}

/**
 * Generate PDF Per Dokter (single atau multi-periode, identik format 003R 031 09.26-10.26.pdf).
 */
export function generateMonitorSalesPdf(pages, filename = 'MONITOR-SALES-SANBE.pdf', options = {}) {
  const { download = true, openPreview = false } = options;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  pages.forEach((page, pageIndex) => {
    if (pageIndex > 0) doc.addPage();
    drawDoctorDetailPage(doc, page);
  });

  if (openPreview) {
    window.open(doc.output('bloburl'), '_blank', 'noopener,noreferrer');
  }
  if (download) {
    doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
  }
  return doc;
}

/**
 * Generate PDF Laporan Lengkap Per Rumah Sakit:
 * - Halaman 1 (opsional): Rekap Pemakaian Obat per Dokter di RS tersebut
 * - Halaman 2..N: Halaman detail masing-masing dokter format MONITOR SALES APOTEK <RS>
 */
export function generateHospitalBundlePdf(
  {
    hospitalName,
    reportTitle,
    periodLabel,
    doctorRecaps,
    grandTotalValue,
    grandTotalBt,
    includeSummaryPage = false,
    includeDoctorPages = true,
    showDoctorSubtitle = false,
    showDoctorFooter = true,
    footerLeft = '',
    footerRight = '',
  },
  filename = 'LAPORAN-RS-SANBE.pdf',
  options = {}
) {
  const { download = true, openPreview = false } = options;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let hasPage = false;

  if (includeSummaryPage) {
    drawHospitalSummaryPage(doc, {
      hospitalName,
      periodLabel,
      doctorRecaps,
      grandTotalValue,
      grandTotalBt,
    });
    hasPage = true;
  }

  if (includeDoctorPages) {
    for (const d of doctorRecaps || []) {
      if (hasPage) doc.addPage();
      drawDoctorDetailPage(doc, {
        reportTitle,
        nio: d.nio,
        periodLabel,
        doctorName: d.doctor_name,
        showDoctorSubtitle,
        showDoctorFooter: d.showDoctorFooter ?? showDoctorFooter,
        doctorFooterText: d.doctorFooterText || d.doctor_name || '',
        footerLeft: d.footerLeft ?? footerLeft,
        footerRight: d.footerRight ?? footerRight,
        items: d.items,
        totalValue: d.totalValue,
        totalBt: d.totalBt,
      });
      hasPage = true;
    }
  }

  if (openPreview) {
    window.open(doc.output('bloburl'), '_blank', 'noopener,noreferrer');
  }
  if (download) {
    doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
  }
  return doc;
}
