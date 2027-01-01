import { formatDateId, LEVEL_LABELS } from '../../../lib/api';
import type { AdminDashboardSummary, SkpiActivity } from '../../../types/skpi';

interface RingkasanSectionProps {
  institutionName: string;
  unitName: string;
  summary: AdminDashboardSummary;
  pendingActivities: SkpiActivity[];
  onGoToRecoveryRequests: () => void;
  onGoToPendingVerification: () => void;
  onOpenVerifyModal: (act: SkpiActivity) => void;
}

export function RingkasanSection({
  institutionName,
  unitName,
  summary,
  pendingActivities,
  onGoToRecoveryRequests,
  onGoToPendingVerification,
  onOpenVerifyModal,
}: RingkasanSectionProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">Dashboard Administrator SKPI</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          {institutionName} · {unitName}
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Mahasiswa Terdaftar</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">{summary.totalStudents}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Aktivitas</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">{summary.totalActivities}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Menunggu Verifikasi</p>
          <p className="mt-2 text-2xl font-bold text-amber-700 dark:text-amber-400 font-mono tabular-nums">{summary.pendingActivities}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Aktivitas Disetujui</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">{summary.approvedActivities}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 col-span-2 md:col-span-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ditolak / Revisi</p>
          <p className="mt-2 text-2xl font-bold text-red-700 dark:text-red-400 font-mono tabular-nums">
            {summary.rejectedOrRevisionActivities}
          </p>
        </div>
      </div>

      {summary.recoveryRequestsCount > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-amber-950 dark:text-amber-200">
              Terdapat {summary.recoveryRequestsCount} permintaan pemulihan PIC dari mahasiswa.
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
              Buka Data Mahasiswa untuk menetapkan PIC baru bagi mahasiswa yang mengajukan lupa PIC.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToRecoveryRequests}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg whitespace-nowrap self-start sm:self-auto"
          >
            Tinjau Permintaan PIC
          </button>
        </div>
      )}

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Antrean Menunggu Verifikasi</h2>
          <button
            type="button"
            onClick={onGoToPendingVerification}
            className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            Kelola Verifikasi
          </button>
        </div>
        {pendingActivities.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Tidak ada pengajuan aktivitas yang menunggu verifikasi saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Mahasiswa</th>
                  <th className="py-3 px-4">Kegiatan</th>
                  <th className="py-3 px-4">Kategori & Tingkat</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {pendingActivities.slice(0, 6).map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{act.student_name}</p>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{act.student_nim}</p>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">{act.title}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {act.category_name} · {LEVEL_LABELS[act.level]}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDateId(act.activity_date)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenVerifyModal(act)}
                        className="px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg whitespace-nowrap"
                      >
                        Periksa
                      </button>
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
