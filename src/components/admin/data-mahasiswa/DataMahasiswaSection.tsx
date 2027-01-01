import { Edit3, Eye, Search, Trash2, User, UserPlus } from 'lucide-react';
import type { StudentRecord } from '../../../types/skpi';

interface DataMahasiswaSectionProps {
  studentSearch: string;
  onStudentSearchChange: (val: string) => void;
  studentRecoveryOnly: boolean;
  onStudentRecoveryOnlyChange: (checked: boolean) => void;
  recoveryRequestsCount: number;
  filteredStudents: StudentRecord[];
  onOpenNewStudentModal: () => void;
  onOpenStudentDetail: (student: StudentRecord) => void;
  onOpenEditStudentModal: (student: StudentRecord) => void;
  onDeleteStudentTarget: (student: StudentRecord) => void;
}

export function DataMahasiswaSection({
  studentSearch,
  onStudentSearchChange,
  studentRecoveryOnly,
  onStudentRecoveryOnlyChange,
  recoveryRequestsCount,
  filteredStudents,
  onOpenNewStudentModal,
  onOpenStudentDetail,
  onOpenEditStudentModal,
  onDeleteStudentTarget,
}: DataMahasiswaSectionProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Data Mahasiswa</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">Kelola akun mahasiswa, PIC login, dan pantau total poin SKPI.</p>
        </div>
        <button
          type="button"
          onClick={onOpenNewStudentModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg self-start sm:self-auto whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4" />
          Tambah Mahasiswa
        </button>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={studentSearch}
              onChange={(e) => onStudentSearchChange(e.target.value)}
              placeholder="Cari NIM, nama, atau prodi..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={studentRecoveryOnly}
              onChange={(e) => onStudentRecoveryOnlyChange(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600"
            />
            <span>Hanya permintaan reset PIC ({recoveryRequestsCount})</span>
          </label>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Belum ada data mahasiswa yang cocok.</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Tambahkan mahasiswa baru dengan NIM dan PIC agar mahasiswa dapat login dan mengajukan SKPI.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">NIM</th>
                  <th className="py-3 px-4">Nama Mahasiswa</th>
                  <th className="py-3 px-4">Fakultas & Prodi</th>
                  <th className="py-3 px-4">Angkatan</th>
                  <th className="py-3 px-4 text-right">Disetujui / Total</th>
                  <th className="py-3 px-4 text-right">Poin SKPI</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {s.nim}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                          {s.avatar_url ? (
                            <img
                              src={s.avatar_url}
                              alt={s.full_name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : (
                            <User className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{s.full_name}</p>
                          {s.recovery_requested_at && (
                            <p className="text-xs text-amber-700 dark:text-amber-400 font-medium mt-0.5">
                              Minta reset PIC · {s.recovery_note}
                            </p>
                          )}
                          {s.is_active === false && (
                            <p className="text-xs text-red-700 dark:text-red-400 mt-0.5">Akun nonaktif</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-800 dark:text-slate-200">{s.study_program}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{s.faculty}</p>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-700 dark:text-slate-300">{s.cohort_year}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {s.stats?.approved ?? 0} / {s.stats?.total ?? 0}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-blue-800 dark:text-blue-400">
                      {s.total_points}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenStudentDetail(s)}
                          title="Lihat Rekap Aktivitas"
                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEditStudentModal(s)}
                          title="Ubah Data / Reset PIC"
                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteStudentTarget(s)}
                          title="Hapus Mahasiswa"
                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-md"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
