import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck, UserCheck, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, setAuthToken } from '../lib/api';
import type { AuthUser, SystemBootstrapStatus } from '../types/skpi';
import { ThemeToggle, type ThemeMode } from './ThemeToggle';

interface LoginPageProps {
  bootstrap: SystemBootstrapStatus;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser) => void;
  onBootstrapComplete: () => Promise<void>;
}

export function LoginPage({ bootstrap, theme, onToggleTheme, onAuthenticated, onBootstrapComplete }: LoginPageProps) {
  const [loginType, setLoginType] = useState<'student' | 'admin'>('student');
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Recovery views: null | 'student_recovery' | 'admin_recovery'
  const [recoveryMode, setRecoveryMode] = useState<'student_recovery' | 'admin_recovery' | null>(null);
  const [recIdentifier, setRecIdentifier] = useState('');
  const [recNote, setRecNote] = useState('');

  // Student self-registration view
  const [registerMode, setRegisterMode] = useState(false);
  const [regNim, setRegNim] = useState('');
  const [regName, setRegName] = useState('');
  const [regFaculty, setRegFaculty] = useState('');
  const [regProdi, setRegProdi] = useState('');
  const [regCohort, setRegCohort] = useState('2024');
  const [regEmail, setRegEmail] = useState('');
  const [regPic, setRegPic] = useState('');
  const [regConfirmPic, setRegConfirmPic] = useState('');
  const [showRegPic, setShowRegPic] = useState(false);
  const [showRegConfirmPic, setShowRegConfirmPic] = useState(false);

  // First-run admin setup
  const [setupNidn, setSetupNidn] = useState('');
  const [setupName, setSetupName] = useState('');
  const [setupUnit, setSetupUnit] = useState('Biro Kemahasiswaan dan Alumni (BKA) UMM');
  const [setupPassword, setSetupPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    if (!identifier.trim() || !secret) {
      setError(loginType === 'student' ? 'NIM dan PIC wajib diisi.' : 'NIDN/NIP dan password wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.login({ loginType, identifier: identifier.trim(), secret });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal. Periksa kembali kredensial Anda.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetupAdmin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!setupNidn.trim() || !setupName.trim() || setupPassword.length < 8) {
      setError('NIDN/NIP, nama lengkap, dan password minimal 8 karakter wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.setupFirstAdmin({
        nidnNip: setupNidn.trim(),
        fullName: setupName.trim(),
        unitName: setupUnit.trim(),
        password: setupPassword,
      });
      setAuthToken(res.token);
      await onBootstrapComplete();
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktifkan akun administrator.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStudentRecovery(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    if (!recIdentifier.trim()) {
      setError('Masukkan NIM Anda terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.requestStudentRecovery({
        nim: recIdentifier.trim(),
        note: recNote.trim() || 'Lupa PIC akun mahasiswa SKPI',
      });
      setInfoMessage(res.message);
      setRecoveryMode(null);
      setRecIdentifier('');
      setRecNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim permintaan pemulihan PIC.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStudentRegister(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    const cleanNim = regNim.trim();
    const cleanName = regName.trim();
    const cleanFaculty = regFaculty.trim();
    const cleanProdi = regProdi.trim();
    const cleanEmail = regEmail.trim();
    const cohortNum = Number(regCohort);

    if (cleanNim.length < 5 || !/^[a-zA-Z0-9._-]+$/.test(cleanNim)) {
      setError('NIM minimal 5 karakter dan hanya boleh berisi huruf, angka, titik, atau tanda hubung.');
      return;
    }
    if (cleanName.length < 3 || cleanFaculty.length < 2 || cleanProdi.length < 2) {
      setError('Nama lengkap, fakultas, dan program studi wajib diisi dengan lengkap.');
      return;
    }
    if (!Number.isInteger(cohortNum) || cohortNum < 2000 || cohortNum > 2100) {
      setError('Tahun angkatan tidak valid (2000–2100).');
      return;
    }
    if (regPic.length < 4 || regPic.length > 60) {
      setError('PIC minimal 4 karakter dan maksimal 60 karakter.');
      return;
    }
    if (regPic !== regConfirmPic) {
      setError('Konfirmasi PIC tidak cocok. Periksa kembali PIC Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.registerStudent({
        nim: cleanNim,
        fullName: cleanName,
        faculty: cleanFaculty,
        studyProgram: cleanProdi,
        cohortYear: cohortNum,
        email: cleanEmail || undefined,
        pic: regPic,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftarkan akun mahasiswa.');
    } finally {
      setSubmitting(false);
    }
  }


  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Institutional Panel */}
      <div className="relative lg:col-span-6 xl:col-span-7 bg-blue-950 text-white flex flex-col justify-between overflow-hidden min-h-[260px] lg:min-h-screen">
        {!imgFailed ? (
          <img
            src="/src/assets/images/umm_academic_campus_1795863837564.jpg"
            alt="Gedung Kampus Universitas Muhammadiyah Malang"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-blue-950/55 to-slate-950/35" />

        <div className="relative z-10 p-6 sm:p-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src={bootstrap.faviconUrl || '/favicon.svg'}
              alt="Logo SKPI UMM"
              className="w-7 h-7 object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">SKPI UMM</p>
            <p className="text-xs text-blue-100/90">{bootstrap.institutionName}</p>
          </div>
        </div>

        <div className="relative z-10 p-6 sm:p-10 max-w-xl">
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
            Sistem Informasi Surat Keterangan Pendamping Ijazah
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed">
            Portal terpadu untuk pengajuan kegiatan, prestasi, sertifikat kompetensi, verifikasi dokumen oleh tim BKA, dan penerbitan rekap poin SKPI mahasiswa.
          </p>
          <div className="mt-6 pt-5 border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-blue-100">
            <div>
              <p className="font-semibold text-white">Mahasiswa</p>
              <p className="mt-0.5 text-slate-300">Ajukan aktivitas, unggah bukti, dan unduh rekap PDF.</p>
            </div>
            <div>
              <p className="font-semibold text-white">Verifikator</p>
              <p className="mt-0.5 text-slate-300">Validasi sertifikat dan tetapkan poin sesuai aturan.</p>
            </div>
            <div>
              <p className="font-semibold text-white">Transparan</p>
              <p className="mt-0.5 text-slate-300">Riwayat catatan revisi dan poin tercatat otomatis.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-6 xl:col-span-5 relative flex items-center justify-center p-6 sm:p-10 bg-white dark:bg-slate-950">
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-10">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
        <div className="w-full max-w-md pt-6 sm:pt-0">
          {bootstrap.needsAdminSetup ? (
            <div>
              <div className="mb-6">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">Aktivasi Sistem Awal</p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  Buat Akun Administrator Utama
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Belum ada akun administrator di database. Silakan tetapkan akun admin pertama untuk mulai mendaftarkan mahasiswa dan mengelola verifikasi SKPI.
                </p>
              </div>

              {error && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-800 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSetupAdmin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">NIDN / NIP Administrator</label>
                  <input
                    type="text"
                    value={setupNidn}
                    onChange={(e) => setSetupNidn(e.target.value)}
                    placeholder="Contoh: 0712048901"
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Nama Lengkap & Gelar</label>
                  <input
                    type="text"
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    placeholder="Contoh: Dr. Ahmad Fauzi, M.Pd."
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Unit Verifikator</label>
                  <input
                    type="text"
                    value={setupUnit}
                    onChange={(e) => setSetupUnit(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Password (minimal 8 karakter)</label>
                  <div className="relative">
                    <input
                      type={showSetupPassword ? 'text' : 'password'}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Masukkan password admin"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      required
                      minLength={8}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSetupPassword((v) => !v)}
                      aria-label={showSetupPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {showSetupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Aktifkan & Masuk Dashboard Admin
                </button>
              </form>
            </div>
          ) : recoveryMode === 'student_recovery' ? (
            <div>
              <button
                type="button"
                onClick={() => {
                  setRecoveryMode(null);
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 mb-5"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Halaman Login
              </button>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Pemulihan PIC Mahasiswa</h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Ajukan permintaan reset PIC jika Anda lupa kode autentikasi. Administrator BKA akan menerbitkan PIC baru untuk NIM Anda.
              </p>

              {error && (
                <div className="mt-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-800 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleStudentRecovery} className="mt-5 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">NIM Mahasiswa</label>
                  <input
                    type="text"
                    value={recIdentifier}
                    onChange={(e) => setRecIdentifier(e.target.value)}
                    placeholder="Masukkan NIM Anda"
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Alasan / Kontak Konfirmasi</label>
                  <textarea
                    rows={3}
                    value={recNote}
                    onChange={(e) => setRecNote(e.target.value)}
                    placeholder="Contoh: Lupa PIC login, mohon reset. Email aktif: nama@webmail.umm.ac.id"
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Kirim Permintaan Pemulihan PIC
                </button>
              </form>
            </div>
          ) : recoveryMode === 'admin_recovery' ? (
            <div>
              <button
                type="button"
                onClick={() => {
                  setRecoveryMode(null);
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 mb-5"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Halaman Login
              </button>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Prosedur Pemulihan Password Admin</h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Demi keamanan akses verifikator SKPI, pemulihan password admin dilakukan melalui prosedur resmi universitas:
              </p>
              <div className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">1. Melalui Pengelola TI / BKA UMM:</strong> Hubungi administrator utama atau pengelola basis data proyek Supabase SKPI UMM untuk verifikasi identitas NIDN/NIP Anda.
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">2. Pembaruan Mandiri Saat Masuk:</strong> Jika Anda masih dapat login, password dapat diubah langsung melalui menu <strong>Profil Saya</strong> pada Dashboard Admin.
                </p>
              </div>
            </div>
          ) : registerMode ? (
            <div>
              <button
                type="button"
                onClick={() => {
                  setRegisterMode(false);
                  setError(null);
                  setInfoMessage(null);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 mb-4"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Masuk Portal SKPI
              </button>

              <div className="mb-5">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">Daftar Mahasiswa</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Daftarkan akun mahasiswa Anda sebelum masuk ke Portal SKPI UMM.
                </p>
              </div>

              {error && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-800 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleStudentRegister} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">NIM</label>
                    <input
                      type="text"
                      value={regNim}
                      onChange={(e) => setRegNim(e.target.value)}
                      placeholder="202210370311001"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Angkatan</label>
                    <input
                      type="number"
                      min={2000}
                      max={2100}
                      value={regCohort}
                      onChange={(e) => setRegCohort(e.target.value)}
                      placeholder="2024"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Nama Lengkap Mahasiswa</label>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Contoh: Muhammad Rizky Pratama"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Fakultas</label>
                    <input
                      type="text"
                      value={regFaculty}
                      onChange={(e) => setRegFaculty(e.target.value)}
                      placeholder="Contoh: Teknik"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Program Studi</label>
                    <input
                      type="text"
                      value={regProdi}
                      onChange={(e) => setRegProdi(e.target.value)}
                      placeholder="Contoh: Informatika"
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Email Aktif (Opsional)</label>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="nama@webmail.umm.ac.id"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Buat PIC (min. 4 karakter)</label>
                    <div className="relative">
                      <input
                        type={showRegPic ? 'text' : 'password'}
                        value={regPic}
                        onChange={(e) => setRegPic(e.target.value)}
                        placeholder="Buat kode PIC"
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2 pr-10 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        required
                        minLength={4}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPic((v) => !v)}
                        aria-label={showRegPic ? 'Sembunyikan PIC' : 'Tampilkan PIC'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        {showRegPic ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Konfirmasi PIC</label>
                    <div className="relative">
                      <input
                        type={showRegConfirmPic ? 'text' : 'password'}
                        value={regConfirmPic}
                        onChange={(e) => setRegConfirmPic(e.target.value)}
                        placeholder="Ulangi kode PIC"
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2 pr-10 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        required
                        minLength={4}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirmPic((v) => !v)}
                        aria-label={showRegConfirmPic ? 'Sembunyikan konfirmasi PIC' : 'Tampilkan konfirmasi PIC'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        {showRegConfirmPic ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  <span>Daftar & Masuk Portal SKPI</span>
                </button>
              </form>
            </div>
          ) : (
            <div>
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">Masuk ke Portal SKPI</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Pilih jenis pengguna dan masukkan kredensial resmi Anda.
                </p>
              </div>

              {/* Segmented Role Tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg mb-6" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginType === 'student'}
                  onClick={() => {
                    setLoginType('student');
                    setError(null);
                    setIdentifier('');
                    setSecret('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    loginType === 'student'
                      ? 'bg-white dark:bg-slate-800 text-blue-800 dark:text-blue-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>Mahasiswa</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginType === 'admin'}
                  onClick={() => {
                    setLoginType('admin');
                    setError(null);
                    setIdentifier('');
                    setSecret('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    loginType === 'admin'
                      ? 'bg-white dark:bg-slate-800 text-blue-800 dark:text-blue-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Admin</span>
                </button>
              </div>

              {infoMessage && (
                <div className="mb-4 p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900/70 text-sm text-blue-900 dark:text-blue-200">
                  {infoMessage}
                </div>
              )}

              {error && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-800 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                    {loginType === 'student' ? 'NIM (Nomor Induk Mahasiswa)' : 'NIDN / NIP'}
                  </label>
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={loginType === 'student' ? 'Contoh: 202210370311001' : 'Contoh: 0712048901'}
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 font-mono"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                      {loginType === 'student' ? 'PIC (Personal Identification Code)' : 'Password'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setInfoMessage(null);
                        setRecoveryMode(loginType === 'student' ? 'student_recovery' : 'admin_recovery');
                      }}
                      className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:underline"
                    >
                      {loginType === 'student' ? 'Lupa PIC?' : 'Lupa Password?'}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showSecret ? 'text' : 'password'}
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                      placeholder={loginType === 'student' ? 'Masukkan PIC Anda' : 'Masukkan password admin'}
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((prev) => !prev)}
                      aria-label={showSecret ? 'Sembunyikan kode' : 'Tampilkan kode'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 rounded focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  <span>{loginType === 'student' ? 'Masuk sebagai Mahasiswa' : 'Masuk sebagai Admin'}</span>
                </button>
              </form>

              {loginType === 'student' && (
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-600 dark:text-slate-400">Belum terdaftar di portal SKPI?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setInfoMessage(null);
                      setRegisterMode(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800/80 rounded-lg transition-colors shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Daftar Mahasiswa</span>
                  </button>
                </div>
              )}

              <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                <KeyRound className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {loginType === 'student'
                    ? 'Autentikasi mahasiswa diverifikasi langsung oleh server menggunakan NIM dan PIC terenkripsi. Jika NIM belum memiliki akun, silakan klik Daftar Mahasiswa.'
                    : 'Hak akses administrator diverifikasi berdasarkan role pada database server, bukan pilihan antarmuka.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
