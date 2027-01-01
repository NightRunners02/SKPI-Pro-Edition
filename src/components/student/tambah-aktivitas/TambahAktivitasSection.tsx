import { FileText, Loader2, Upload } from 'lucide-react';
import type { FormEvent } from 'react';
import type { ActivityLevel, SkpiActivity, SkpiCategory, SkpiDocument, SkpiPointRule } from '../../../types/skpi';

interface TambahAktivitasSectionProps {
  editingActivity: SkpiActivity | null;
  categories: SkpiCategory[];
  matchingRules: SkpiPointRule[];
  categoryId: string;
  onCategoryIdChange: (val: string) => void;
  level: ActivityLevel;
  onLevelChange: (val: ActivityLevel) => void;
  title: string;
  onTitleChange: (val: string) => void;
  organizer: string;
  onOrganizerChange: (val: string) => void;
  achievementType: string;
  onAchievementTypeChange: (val: string) => void;
  activityDate: string;
  onActivityDateChange: (val: string) => void;
  certificateNumber: string;
  onCertificateNumberChange: (val: string) => void;
  description: string;
  onDescriptionChange: (val: string) => void;
  selectedFile: File | null;
  onSelectedFileChange: (file: File | null) => void;
  submitting: boolean;
  formError: string | null;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  onViewDocument: (doc: SkpiDocument) => void;
  onRemoveDocument: (docId: string) => void;
}

export function TambahAktivitasSection({
  editingActivity,
  categories,
  matchingRules,
  categoryId,
  onCategoryIdChange,
  level,
  onLevelChange,
  title,
  onTitleChange,
  organizer,
  onOrganizerChange,
  achievementType,
  onAchievementTypeChange,
  activityDate,
  onActivityDateChange,
  certificateNumber,
  onCertificateNumberChange,
  description,
  onDescriptionChange,
  selectedFile,
  onSelectedFileChange,
  submitting,
  formError,
  onSubmit,
  onCancel,
  onViewDocument,
  onRemoveDocument,
}: TambahAktivitasSectionProps) {
  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-7">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {editingActivity ? 'Perbarui Pengajuan Aktivitas' : 'Formulir Pengajuan Aktivitas SKPI'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            {editingActivity
              ? 'Perbaiki data atau unggah ulang dokumen sertifikat sesuai catatan admin.'
              : 'Lengkapi data kegiatan beserta dokumen bukti resmi untuk diverifikasi.'}
          </p>
        </div>
        {editingActivity && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
          >
            Batal Edit
          </button>
        )}
      </div>

      {editingActivity?.latest_admin_note && (
        <div className="mt-5 p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 text-sm text-amber-900 dark:text-amber-200">
          <p className="font-semibold">Catatan Revisi dari Admin:</p>
          <p className="mt-0.5">{editingActivity.latest_admin_note}</p>
        </div>
      )}

      {formError && (
        <div className="mt-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-800 dark:text-red-300">
          {formError}
        </div>
      )}

      <form onSubmit={onSubmit} className="mt-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Kategori Aktivitas *</label>
            <select
              value={categoryId}
              onChange={(e) => onCategoryIdChange(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.code} — {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Tingkat Kegiatan *</label>
            <select
              value={level}
              onChange={(e) => onLevelChange(e.target.value as ActivityLevel)}
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            >
              <option value="universitas">Universitas</option>
              <option value="regional">Regional</option>
              <option value="nasional">Nasional</option>
              <option value="internasional">Internasional</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              Nama Kegiatan atau Prestasi *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="Contoh: Lomba Karya Tulis Ilmiah Nasional (LKTIN) 2026"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Penyelenggara *</label>
            <input
              type="text"
              value={organizer}
              onChange={(e) => onOrganizerChange(e.target.value)}
              placeholder="Contoh: Kemendikbudristek / BEM UMM"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Peran / Jenis Prestasi *</label>
            {matchingRules.length > 0 ? (
              <div className="space-y-1.5">
                <select
                  value={
                    matchingRules.some((r) => r.achievement_type === achievementType)
                      ? achievementType
                      : '__custom__'
                  }
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      onAchievementTypeChange(e.target.value);
                    } else {
                      onAchievementTypeChange('');
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {matchingRules.map((r) => (
                    <option key={r.id} value={r.achievement_type}>
                      {r.achievement_type} (Acuan {r.base_points} poin)
                    </option>
                  ))}
                  <option value="__custom__">Lainnya (isi manual)</option>
                </select>
                {!matchingRules.some((r) => r.achievement_type === achievementType) && (
                  <input
                    type="text"
                    value={achievementType}
                    onChange={(e) => onAchievementTypeChange(e.target.value)}
                    placeholder="Tuliskan peran/capaian Anda"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                )}
              </div>
            ) : (
              <input
                type="text"
                value={achievementType}
                onChange={(e) => onAchievementTypeChange(e.target.value)}
                placeholder="Contoh: Peserta / Ketua Panitia / Juara 1"
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                required
              />
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Tanggal Pelaksanaan *</label>
            <input
              type="date"
              value={activityDate}
              onChange={(e) => onActivityDateChange(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              Nomor Sertifikat / Surat Keterangan *
            </label>
            <input
              type="text"
              value={certificateNumber}
              onChange={(e) => onCertificateNumberChange(e.target.value)}
              placeholder="Contoh: 042/SK-BKA/UMM/2026"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
              required
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Deskripsi Aktivitas</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Jelaskan kontribusi, ruang lingkup kegiatan, atau capaian Anda secara singkat..."
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              Upload Sertifikat / Bukti Kegiatan {editingActivity ? '(Opsional jika tidak mengganti)' : '*'}
            </label>
            <label className="flex flex-col items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 rounded-xl p-6 bg-slate-50/70 dark:bg-slate-950/60 cursor-pointer transition-colors">
              <Upload className="w-6 h-6 text-blue-700 dark:text-blue-400 mb-2" />
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {selectedFile ? selectedFile.name : 'Pilih file PDF, JPG, PNG, atau WEBP (Maks. 5 MB)'}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {selectedFile
                  ? `${(selectedFile.size / 1024).toFixed(1)} KB siap diunggah`
                  : 'Pastikan scan sertifikat atau surat tugas terbaca dengan jelas'}
              </span>
              <input
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => onSelectedFileChange(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            {editingActivity && (editingActivity.documents?.length ?? 0) > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Dokumen terunggah saat ini:</p>
                {editingActivity.documents!.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">{doc.file_name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onViewDocument(doc)}
                        className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                      >
                        Lihat
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveDocument(doc.id)}
                        className="text-red-700 dark:text-red-400 hover:underline font-medium"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{editingActivity ? 'Simpan & Kirim Ulang' : 'Kirim Pengajuan Aktivitas'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
