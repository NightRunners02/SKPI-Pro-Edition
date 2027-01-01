import { FileText, Search } from 'lucide-react';
import { formatDateId, LEVEL_LABELS } from '../../../lib/api';
import type { ActivityStatus, SkpiActivity, SkpiDocument } from '../../../types/skpi';
import { StatusLabel } from '../../StatusLabel';

interface VerifikasiAktivitasSectionProps {
  verifStatusFilter: 'all' | ActivityStatus;
  onStatusFilterChange: (status: 'all' | ActivityStatus) => void;
  verifSearch: string;
  onSearchChange: (val: string) => void;
  filteredActivities: SkpiActivity[];
  onViewDocument: (doc: SkpiDocument) => void;
  onOpenVerifyModal: (act: SkpiActivity) => void;
}

export function VerifikasiAktivitasSection({
  verifStatusFilter,
  onStatusFilterChange,
  verifSearch,
  onSearchChange,
  filteredActivities,
  onViewDocument,
  onOpenVerifyModal,
}: VerifikasiAktivitasSectionProps) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Verifikasi Aktivitas Mahasiswa</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Periksa dokumen sertifikat, tentukan poin sesuai aturan universitas, dan berikan catatan verifikasi.
        </p>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
            {(
              [
                { id: 'pending', label: 'Menunggu' },
                { id: 'revision_required', label: 'Perlu Perbaikan' },
                { id: 'approved', label: 'Disetujui' },
                { id: 'rejected', label: 'Ditolak' },
                { id: 'all', label: 'Semua' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onStatusFilterChange(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  verifStatusFilter === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={verifSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari NIM, nama, atau kegiatan..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {filteredActivities.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Tidak ada pengajuan aktivitas pada filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Mahasiswa</th>
                  <th className="py-3 px-4">Kegiatan & Penyelenggara</th>
                  <th className="py-3 px-4">Kategori & Tingkat</th>
                  <th className="py-3 px-4">Bukti</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Poin</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredActivities.map((act) => {
                  const doc = act.documents?.[0] ?? null;
                  return (
                    <tr key={act.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{act.student_name}</p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{act.student_nim}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{act.student_prodi}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{act.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {act.organizer} · {formatDateId(act.activity_date)}
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{act.certificate_number}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-slate-800 dark:text-slate-200">{act.category_name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {LEVEL_LABELS[act.level]} · {act.achievement_type}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        {doc ? (
                          <button
                            type="button"
                            onClick={() => onViewDocument(doc)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Buka File
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500">Tidak ada</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusLabel status={act.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {act.awarded_points}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenVerifyModal(act)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap"
                        >
                          Verifikasi
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
