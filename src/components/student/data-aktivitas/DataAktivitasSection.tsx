import { Edit3, Eye, MessageSquare, Search, Trash2 } from 'lucide-react';
import { formatDateId, LEVEL_LABELS } from '../../../lib/api';
import type { ActivityStatus, SkpiActivity, SkpiDocument } from '../../../types/skpi';
import { StatusLabel } from '../../StatusLabel';

interface DataAktivitasSectionProps {
  statusFilter: 'all' | ActivityStatus;
  onStatusFilterChange: (status: 'all' | ActivityStatus) => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  filteredActivities: SkpiActivity[];
  onViewDocument: (doc: SkpiDocument) => void;
  onViewDetail: (act: SkpiActivity) => void;
  onEditActivity: (act: SkpiActivity) => void;
  onDeleteTarget: (act: SkpiActivity) => void;
}

export function DataAktivitasSection({
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchQueryChange,
  filteredActivities,
  onViewDocument,
  onViewDetail,
  onEditActivity,
  onDeleteTarget,
}: DataAktivitasSectionProps) {
  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'pending', label: 'Menunggu' },
              { id: 'approved', label: 'Disetujui' },
              { id: 'revision_required', label: 'Perlu Perbaikan' },
              { id: 'rejected', label: 'Ditolak' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onStatusFilterChange(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab.id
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
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Cari kegiatan atau no. sertifikat..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {filteredActivities.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Tidak ada data aktivitas yang sesuai.</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Ubah kata kunci pencarian/filter atau ajukan aktivitas SKPI baru.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 px-4">Kegiatan & Penyelenggara</th>
                <th className="py-3 px-4">Kategori & Tingkat</th>
                <th className="py-3 px-4">Tanggal / Sertifikat</th>
                <th className="py-3 px-4">Status & Catatan</th>
                <th className="py-3 px-4 text-right">Poin</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredActivities.map((act) => {
                const canModify = act.status === 'pending' || act.status === 'revision_required';
                const primaryDoc = act.documents?.[0] ?? null;
                return (
                  <tr key={act.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{act.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{act.organizer}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-slate-800 dark:text-slate-200">{act.category_name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {LEVEL_LABELS[act.level]} · {act.achievement_type}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="tabular-nums text-slate-800 dark:text-slate-200">{formatDateId(act.activity_date)}</p>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">{act.certificate_number}</p>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <StatusLabel status={act.status} />
                      {act.latest_admin_note && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{act.latest_admin_note}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {act.awarded_points}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {primaryDoc && (
                          <button
                            type="button"
                            onClick={() => onViewDocument(primaryDoc)}
                            title="Lihat Dokumen Bukti"
                            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onViewDetail(act)}
                          title="Detail & Riwayat Verifikasi"
                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        {canModify && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditActivity(act)}
                              title="Ubah / Unggah Ulang Bukti"
                              className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md transition-colors"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTarget(act)}
                              title="Hapus Pengajuan"
                              className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-md transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
