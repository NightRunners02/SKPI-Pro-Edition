import { Download } from 'lucide-react';
import { formatDateId, LEVEL_LABELS } from '../../../lib/api';
import type { SkpiActivity } from '../../../types/skpi';

interface RekapSkpiSectionProps {
  categoryRecap: { name: string; count: number; points: number }[];
  approvedActivities: SkpiActivity[];
  totalPoints: number;
  onExportPdf: () => void;
}

export function RekapSkpiSection({
  categoryRecap,
  approvedActivities,
  totalPoints,
  onExportPdf,
}: RekapSkpiSectionProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Rekapitulasi Poin SKPI Mahasiswa</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Hanya aktivitas dengan status{' '}
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">Disetujui</span> yang dihitung ke total poin SKPI.
          </p>
        </div>
        <button
          type="button"
          onClick={onExportPdf}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Unduh Rekap PDF</span>
        </button>
      </div>

      {/* Category Breakdown */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Rekap Berdasarkan Kategori</h3>
        </div>
        {categoryRecap.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada aktivitas yang disetujui pada kategori mana pun.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Kategori Aktivitas</th>
                  <th className="py-3 px-4 text-right">Aktivitas Disetujui</th>
                  <th className="py-3 px-4 text-right">Total Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {categoryRecap.map((cat) => (
                  <tr key={cat.name}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{cat.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">{cat.count}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-blue-800 dark:text-blue-400">
                      {cat.points}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50 dark:bg-slate-950/60 font-semibold">
                  <td className="py-3 px-4 text-slate-900 dark:text-slate-100">Total Keseluruhan</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {approvedActivities.length}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-800 dark:text-blue-400">
                    {totalPoints}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Approved List */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Daftar Aktivitas Terverifikasi</h3>
        </div>
        {approvedActivities.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Aktivitas yang telah disetujui oleh administrator akan muncul pada tabel ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Nama Kegiatan</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Tingkat</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">No. Sertifikat</th>
                  <th className="py-3 px-4 text-right">Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {approvedActivities.map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                      <div>{act.title}</div>
                      <div className="text-xs font-normal text-slate-500 dark:text-slate-400">{act.organizer}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{act.category_name}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{LEVEL_LABELS[act.level]}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDateId(act.activity_date)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">{act.certificate_number}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      +{act.awarded_points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
