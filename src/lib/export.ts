import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SkpiActivity, StudentRecord } from '../types/skpi';
import { formatDateId, LEVEL_LABELS, STATUS_LABELS } from './api';

export function exportStudentSkpiPdf(
  student: StudentRecord,
  activities: SkpiActivity[],
  minPointsTarget: number,
  institutionName = 'Universitas Muhammadiyah Malang'
): void {
  const approved = activities.filter((a) => a.status === 'approved');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(institutionName.toUpperCase(), 14, 12);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Rekap Resmi Poin Surat Keterangan Pendamping Ijazah (SKPI)', 14, 19);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  const infoRows = [
    ['Nama Mahasiswa', student.full_name, 'Program Studi', student.study_program],
    ['NIM', student.nim, 'Fakultas', student.faculty],
    ['Angkatan', String(student.cohort_year), 'Total Poin SKPI', `${student.total_points} Poin (Target Min. ${minPointsTarget})`],
  ];

  autoTable(doc, {
    startY: 34,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.5, textColor: [15, 23, 42] },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 34, fillColor: [248, 250, 252] },
      1: { cellWidth: 58 },
      2: { fontStyle: 'bold', cellWidth: 32, fillColor: [248, 250, 252] },
      3: { cellWidth: 58 },
    },
    body: infoRows,
  });

  // Category summary
  const catTotals = new Map<string, { count: number; points: number }>();
  for (const act of approved) {
    const key = act.category_name || 'Lainnya';
    const cur = catTotals.get(key) ?? { count: 0, points: 0 };
    cur.count += 1;
    cur.points += act.awarded_points;
    catTotals.set(key, cur);
  }

  const afterInfoY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 64;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Ringkasan Poin per Kategori', 14, afterInfoY + 8);

  autoTable(doc, {
    startY: afterInfoY + 11,
    head: [['Kategori Aktivitas', 'Jumlah Disetujui', 'Total Poin']],
    body:
      catTotals.size > 0
        ? Array.from(catTotals.entries()).map(([name, val]) => [name, String(val.count), String(val.points)])
        : [['Belum ada aktivitas yang disetujui', '0', '0']],
    headStyles: { fillColor: [30, 64, 175], textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    columnStyles: {
      1: { halign: 'right', cellWidth: 36 },
      2: { halign: 'right', cellWidth: 30 },
    },
  });

  const afterCatY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Daftar Aktivitas Terverifikasi', 14, afterCatY + 9);

  autoTable(doc, {
    startY: afterCatY + 12,
    head: [['No', 'Kategori', 'Nama Kegiatan', 'Penyelenggara', 'Tingkat', 'Tanggal', 'No. Sertifikat', 'Poin']],
    body:
      approved.length > 0
        ? approved.map((a, idx) => [
            String(idx + 1),
            a.category_name || '-',
            a.title,
            a.organizer,
            LEVEL_LABELS[a.level],
            formatDateId(a.activity_date),
            a.certificate_number,
            String(a.awarded_points),
          ])
        : [['-', '-', 'Belum ada aktivitas yang disetujui', '-', '-', '-', '-', '0']],
    headStyles: { fillColor: [30, 64, 175], textColor: 255, fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      7: { halign: 'right', cellWidth: 14 },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 160;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Dicetak melalui Sistem Informasi SKPI ${institutionName} pada ${formatDateId(new Date().toISOString())}.`, 14, finalY + 10);

  doc.save(`Rekap_SKPI_${student.nim}.pdf`);
}

export function exportAdminReportPdf(
  activities: SkpiActivity[],
  filterSummary: string,
  institutionName = 'Universitas Muhammadiyah Malang'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, 297, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`LAPORAN REKAPITULASI SKPI — ${institutionName.toUpperCase()}`, 14, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Filter: ${filterSummary} | Dicetak: ${formatDateId(new Date().toISOString())}`, 14, 18);

  autoTable(doc, {
    startY: 30,
    head: [['No', 'NIM', 'Nama Mahasiswa', 'Prodi', 'Kategori', 'Kegiatan', 'Tingkat', 'Status', 'Poin']],
    body:
      activities.length > 0
        ? activities.map((a, idx) => [
            String(idx + 1),
            a.student_nim || '-',
            a.student_name || '-',
            a.student_prodi || '-',
            a.category_name || '-',
            a.title,
            LEVEL_LABELS[a.level],
            STATUS_LABELS[a.status],
            String(a.awarded_points),
          ])
        : [['-', '-', 'Tidak ada data aktivitas sesuai filter', '-', '-', '-', '-', '-', '0']],
    headStyles: { fillColor: [30, 64, 175], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      8: { halign: 'right', cellWidth: 16 },
    },
  });

  doc.save(`Laporan_SKPI_UMM_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportAdminReportExcel(activities: SkpiActivity[], students: StudentRecord[]): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistem Informasi SKPI UMM';
  workbook.created = new Date();

  const actSheet = workbook.addWorksheet('Aktivitas SKPI');
  actSheet.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'NIM', key: 'nim', width: 18 },
    { header: 'Nama Mahasiswa', key: 'nama', width: 28 },
    { header: 'Fakultas', key: 'fakultas', width: 24 },
    { header: 'Program Studi', key: 'prodi', width: 24 },
    { header: 'Angkatan', key: 'angkatan', width: 10 },
    { header: 'Kategori', key: 'kategori', width: 26 },
    { header: 'Nama Kegiatan', key: 'kegiatan', width: 34 },
    { header: 'Penyelenggara', key: 'penyelenggara', width: 24 },
    { header: 'Tingkat', key: 'tingkat', width: 14 },
    { header: 'Tanggal', key: 'tanggal', width: 14 },
    { header: 'No. Sertifikat', key: 'sertifikat', width: 22 },
    { header: 'Status', key: 'status', width: 18 },
    { header: 'Poin', key: 'poin', width: 10 },
  ];

  actSheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  });

  activities.forEach((a, idx) => {
    actSheet.addRow({
      no: idx + 1,
      nim: a.student_nim || '-',
      nama: a.student_name || '-',
      fakultas: a.student_faculty || '-',
      prodi: a.student_prodi || '-',
      angkatan: a.student_cohort ?? '-',
      kategori: a.category_name || '-',
      kegiatan: a.title,
      penyelenggara: a.organizer,
      tingkat: LEVEL_LABELS[a.level],
      tanggal: a.activity_date,
      sertifikat: a.certificate_number,
      status: STATUS_LABELS[a.status],
      poin: a.awarded_points,
    });
  });

  const stuSheet = workbook.addWorksheet('Rekap Mahasiswa');
  stuSheet.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'NIM', key: 'nim', width: 18 },
    { header: 'Nama Mahasiswa', key: 'nama', width: 28 },
    { header: 'Fakultas', key: 'fakultas', width: 24 },
    { header: 'Program Studi', key: 'prodi', width: 24 },
    { header: 'Angkatan', key: 'angkatan', width: 10 },
    { header: 'Disetujui', key: 'approved', width: 12 },
    { header: 'Menunggu', key: 'pending', width: 12 },
    { header: 'Total Poin SKPI', key: 'total_points', width: 16 },
  ];

  stuSheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  });

  students.forEach((s, idx) => {
    stuSheet.addRow({
      no: idx + 1,
      nim: s.nim,
      nama: s.full_name,
      fakultas: s.faculty,
      prodi: s.study_program,
      angkatan: s.cohort_year,
      approved: s.stats?.approved ?? 0,
      pending: s.stats?.pending ?? 0,
      total_points: s.total_points,
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Laporan_SKPI_UMM_${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
