import { Image as ImageIcon, Link2, Loader2, RotateCcw, Upload, User } from 'lucide-react';
import type { FormEvent } from 'react';
import type { SkpiSetting } from '../../../types/skpi';

interface PengaturanSistemSectionProps {
  institutionName: string;
  settings: SkpiSetting[];
  settingsDraft: Record<string, string>;
  onSettingsDraftChange: (key: string, value: string) => void;
  savingSettings: boolean;
  onSaveSettings: (e: FormEvent) => void;
  onGoToProfile: () => void;
  faviconUrl: string;
  faviconUrlDraft: string;
  onFaviconUrlDraftChange: (url: string) => void;
  faviconFile: File | null;
  onFaviconFileChange: (file: File | null) => void;
  faviconFilePreview: string | null;
  faviconPreviewFailed: boolean;
  onFaviconPreviewFailedChange: (failed: boolean) => void;
  savingFavicon: boolean;
  onSaveFaviconUrl: (e: FormEvent) => void;
  onUploadFaviconFile: (e: FormEvent) => void;
  onResetFavicon: () => void;
}

export function PengaturanSistemSection({
  institutionName,
  settings,
  settingsDraft,
  onSettingsDraftChange,
  savingSettings,
  onSaveSettings,
  onGoToProfile,
  faviconUrl,
  faviconUrlDraft,
  onFaviconUrlDraftChange,
  faviconFile,
  onFaviconFileChange,
  faviconFilePreview,
  faviconPreviewFailed,
  onFaviconPreviewFailedChange,
  savingFavicon,
  onSaveFaviconUrl,
  onUploadFaviconFile,
  onResetFavicon,
}: PengaturanSistemSectionProps) {
  const activePreview = faviconFilePreview || faviconUrlDraft.trim() || faviconUrl || '/favicon.svg';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">Pengaturan Sistem SKPI</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Konfigurasi parameter institusi dan target minimal poin SKPI mahasiswa.
        </p>

        <form onSubmit={onSaveSettings} className="mt-6 space-y-4">
          {settings
            .filter((s) => !['favicon_url', 'favicon_storage_path', 'favicon_mime_type'].includes(s.key))
            .map((s) => (
              <div key={s.key}>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                  {s.description || s.key}
                </label>
                <input
                  type={s.key === 'min_points_target' ? 'number' : 'text'}
                  value={settingsDraft[s.key] ?? ''}
                  onChange={(e) => onSettingsDraftChange(s.key, e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            ))}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
            >
              {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
              Simpan Pengaturan
            </button>
          </div>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Profil & Keamanan Akun Admin</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Lihat profil admin, ubah nama tampilan, unit kerja, email, atau password akun.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToProfile}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap self-start sm:self-auto"
          >
            <User className="w-3.5 h-3.5" />
            <span>Lihat Profil Saya</span>
          </button>
        </div>
      </section>

      {/* PENGATURAN FAVICON & ICON APLIKASI */}
      <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Favicon & Ikon Aplikasi</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Gunakan ikon kustom bawaan SKPI UMM atau perbarui favicon melalui URL maupun unggahan dari perangkat.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetFavicon}
            disabled={savingFavicon}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
            title="Kembalikan ke ikon kustom bawaan SKPI UMM"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Bawaan</span>
          </button>
        </div>

        {/* Preview Favicon Langsung */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Preview Ikon {faviconFilePreview ? '(File Siap Diunggah)' : '(Aktif / Pratinjau URL)'}
          </p>

          {/* Simulasi Tab Browser */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-2.5">
            <div className="inline-flex items-center gap-2 max-w-xs px-3 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              {!faviconPreviewFailed ? (
                <img
                  src={activePreview}
                  alt="Preview tab favicon"
                  onError={() => onFaviconPreviewFailedChange(true)}
                  className="w-4 h-4 object-contain shrink-0"
                />
              ) : (
                <ImageIcon className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                SKPI UMM — {institutionName}
              </span>
            </div>
          </div>

          {/* Preview Latar Terang & Gelap */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 overflow-hidden">
                {!faviconPreviewFailed ? (
                  <img
                    src={activePreview}
                    alt="Preview ikon mode siang"
                    onError={() => onFaviconPreviewFailedChange(true)}
                    className="w-9 h-9 object-contain"
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-slate-400" />
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">Latar Terang</p>
                <p className="text-[11px] text-slate-500">Pratinjau 36×36 px</p>
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3.5 flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg border border-slate-800 bg-slate-900 flex items-center justify-center shrink-0 overflow-hidden">
                {!faviconPreviewFailed ? (
                  <img
                    src={activePreview}
                    alt="Preview ikon mode malam"
                    onError={() => onFaviconPreviewFailedChange(true)}
                    className="w-9 h-9 object-contain"
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-slate-500" />
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-100">Latar Gelap</p>
                <p className="text-[11px] text-slate-400">Pratinjau 36×36 px</p>
              </div>
            </div>
          </div>

          {faviconPreviewFailed && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Gambar preview gagal dimuat dari URL tersebut. Pastikan URL dapat diakses publik atau unggah file langsung.
            </p>
          )}
        </div>

        {/* Form 1: Favicon via URL */}
        <form onSubmit={onSaveFaviconUrl} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <label className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
            <Link2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <span>Pasang Favicon via URL</span>
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={faviconUrlDraft}
              onChange={(e) => {
                onFaviconUrlDraftChange(e.target.value);
                onFaviconFileChange(null);
                onFaviconPreviewFailedChange(false);
              }}
              placeholder="https://contoh.ac.id/favicon.png atau /favicon.svg"
              className="flex-1 px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={savingFavicon}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              {savingFavicon && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Simpan URL</span>
            </button>
          </div>
        </form>

        {/* Form 2: Upload Favicon dari Media / Perangkat */}
        <form onSubmit={onUploadFaviconFile} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <label className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
            <Upload className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <span>Upload Favicon dari Media Perangkat</span>
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.ico,.svg,image/png,image/jpeg,image/webp,image/x-icon,image/vnd.microsoft.icon,image/svg+xml"
              onChange={(e) => onFaviconFileChange(e.target.files?.[0] ?? null)}
              className="flex-1 text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 dark:file:bg-blue-950/70 file:text-blue-700 dark:file:text-blue-300 hover:file:bg-blue-100 dark:hover:file:bg-blue-900/70"
            />
            <button
              type="submit"
              disabled={savingFavicon || !faviconFile}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-700 dark:hover:bg-blue-600 disabled:opacity-50 rounded-lg whitespace-nowrap"
            >
              {savingFavicon ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>Unggah Favicon</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Mendukung format PNG, JPG, WEBP, ICO, atau SVG aman (maks. 1 MB).
          </p>
        </form>
      </section>
    </div>
  );
}
