import { FolderPlus } from 'lucide-react';
import { formatDateId, LEVEL_LABELS } from '../../../lib/api';
import type { SkpiActivity } from '../../../types/skpi';
import { StatusLabel } from '../../StatusLabel';

interface BerandaSectionProps {
  stats: {
    total: number;
    approved: number;
    pending: number;
    rejectedOrRevision: number;
    revisionCount: number;
    totalPoints: number;
  };
  activities: SkpiActivity[];
  onGoToRevision: () => void;
  onGoToAllActivities: () => void;
  onStartCreateNew: () => void;
}

export function BerandaSection({
  stats,
  activities,
  onGoToRevision,
  onGoToAllActivities,
  onStartCreateNew,
}: BerandaSectionProps) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Poin SKPI</p>
          <p className="mt-2 text-2xl font-bold text-blue-800 dark:text-blue-400 font-mono tabular-nums">{stats.totalPoints}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Dari aktivitas disetujui</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Aktivitas Diajukan</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">{stats.total}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Seluruh riwayat pengajuan</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Disetujui</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">{stats.approved}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Menunggu: {stats.pending}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ditolak / Perlu Perbaikan</p>
          <p className="mt-2 text-2xl font-bold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
            {stats.rejectedOrRevision}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Perlu revisi: {stats.revisionCount}</p>
        </div>
      </div>

      {stats.revisionCount > 0 && (
        <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/70 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-blue-950 dark:text-blue-200">
              Ada {stats.revisionCount} aktivitas yang memerlukan perbaikan dari verifikator.
            </p>
            <p className="text-xs text-blue-800 dark:text-blue-300 mt-0.5">
              Periksa catatan admin dan unggah ulang bukti dokumen yang sesuai pada menu Data Aktivitas.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToRevision}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap self-start sm:self-auto"
          >
            Lihat Aktivitas Revisi
          </button>
        </div>
      )}

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Pengajuan Aktivitas Terbaru</h2>
          <button
            type="button"
            onClick={onGoToAllActivities}
            className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            Lihat Semua
          </button>
        </div>
        {activities.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Belum ada aktivitas SKPI yang diajukan.</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Mulai ajukan sertifikat seminar, organisasi, prestasi, atau kegiatan kemahasiswaan Anda.
            </p>
            <button
              type="button"
              onClick={onStartCreateNew}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Ajukan Aktivitas Pertama
            </button>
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
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {activities.slice(0, 5).map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{act.title}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{act.category_name}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{LEVEL_LABELS[act.level]}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateId(act.activity_date)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={act.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {act.awarded_points}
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
