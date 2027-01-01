import { Download, FileSpreadsheet, Loader2, Search } from 'lucide-react';
import { LEVEL_LABELS } from '../../../lib/api';
import type { ActivityStatus, SkpiActivity, StudentRecord } from '../../../types/skpi';
import { StatusLabel } from '../../StatusLabel';

interface LaporanSkpiSectionProps {
  facultyOptions: string[];
  prodiOptions: string[];
  cohortOptions: number[];
  repFaculty: string;
  onRepFacultyChange: (val: string) => void;
  repProdi: string;
  onRepProdiChange: (val: string) => void;
  repCohort: string;
  onRepCohortChange: (val: string) => void;
  repStatus: 'all' | ActivityStatus;
  onRepStatusChange: (val: 'all' | ActivityStatus) => void;
  repSearch: string;
  onRepSearchChange: (val: string) => void;
  reportStudents: StudentRecord[];
  reportActivities: SkpiActivity[];
  exportingExcel: boolean;
  onExportPdf: () => void;
  onExportExcel: () => void;
}

export function LaporanSkpiSection({
  facultyOptions,
  prodiOptions,
  cohortOptions,
  repFaculty,
  onRepFacultyChange,
  repProdi,
  onRepProdiChange,
  repCohort,
  onRepCohortChange,
  repStatus,
  onRepStatusChange,
  repSearch,
  onRepSearchChange,
  reportStudents,
  reportActivities,
  exportingExcel,
  onExportPdf,
  onExportExcel,
}: LaporanSkpiSectionProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Laporan Rekapitulasi SKPI</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Filter aktivitas dan total poin mahasiswa berdasarkan fakultas, prodi, angkatan, atau status.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-red-600 dark:text-red-400" />
            Unduh PDF
          </button>
          <button
            type="button"
            disabled={exportingExcel}
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
          >
            {exportingExcel ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            Unduh Excel (.xlsx)
          </button>
        </div>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <select
          value={repFaculty}
          onChange={(e) => onRepFacultyChange(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="all">Semua Fakultas</option>
          {facultyOptions.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>

        <select
          value={repProdi}
          onChange={(e) => onRepProdiChange(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="all">Semua Program Studi</option>
          {prodiOptions.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          value={repCohort}
          onChange={(e) => onRepCohortChange(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="all">Semua Angkatan</option>
          {cohortOptions.map((c) => (
            <option key={c} value={String(c)}>
              Angkatan {c}
            </option>
          ))}
        </select>

        <select
          value={repStatus}
          onChange={(e) => onRepStatusChange(e.target.value as 'all' | ActivityStatus)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="all">Semua Status</option>
          <option value="approved">Disetujui</option>
          <option value="pending">Menunggu Verifikasi</option>
          <option value="revision_required">Perlu Perbaikan</option>
          <option value="rejected">Ditolak</option>
        </select>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={repSearch}
            onChange={(e) => onRepSearchChange(e.target.value)}
            placeholder="Cari mahasiswa/kegiatan..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </section>

      {/* Rekap Poin per Mahasiswa (Filtered) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Rekap Total Poin Mahasiswa ({reportStudents.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-4">NIM</th>
                <th className="py-2.5 px-4">Nama Mahasiswa</th>
                <th className="py-2.5 px-4">Fakultas / Prodi</th>
                <th className="py-2.5 px-4">Angkatan</th>
                <th className="py-2.5 px-4 text-right">Disetujui</th>
                <th className="py-2.5 px-4 text-right">Total Poin SKPI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {reportStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-slate-500 dark:text-slate-400">
                    Tidak ada data mahasiswa sesuai filter.
                  </td>
                </tr>
              ) : (
                reportStudents.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800 dark:text-slate-200">{s.nim}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">{s.full_name}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {s.faculty} · {s.study_program}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-slate-700 dark:text-slate-300">{s.cohort_year}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {s.stats?.approved ?? 0}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-blue-800 dark:text-blue-400">
                      {s.total_points}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Detail Aktivitas Terfilter */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Daftar Aktivitas Sesuai Filter ({reportActivities.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-4">NIM / Mahasiswa</th>
                <th className="py-2.5 px-4">Kategori</th>
                <th className="py-2.5 px-4">Kegiatan</th>
                <th className="py-2.5 px-4">Tingkat</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Poin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {reportActivities.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-slate-500 dark:text-slate-400">
                    Tidak ada aktivitas sesuai filter.
                  </td>
                </tr>
              ) : (
                reportActivities.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 px-4">
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 block">{a.student_nim}</span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">{a.student_name}</span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{a.category_name}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-800 dark:text-slate-200">{a.title}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{LEVEL_LABELS[a.level]}</td>
                    <td className="py-2.5 px-4">
                      <StatusLabel status={a.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {a.awarded_points}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
