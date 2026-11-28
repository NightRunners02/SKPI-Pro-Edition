import {
  Camera,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  RotateCcw,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { api, formatDateId } from '../lib/api';
import type { AuthUser } from '../types/skpi';

interface ProfileSettingsPanelProps {
  user: AuthUser;
  onProfileUpdated: (updatedUser: AuthUser) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function ProfileSettingsPanel({ user, onProfileUpdated, onNotify }: ProfileSettingsPanelProps) {
  const isStudent = user.role === 'student' && Boolean(user.student);
  const fullNameInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [isEditingProfile, setIsEditingProfile] = useState(true);

  // Live-editable profile fields
  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [bio, setBio] = useState(user.bio || '');
  const [faculty, setFaculty] = useState(user.student?.faculty || '');
  const [studyProgram, setStudyProgram] = useState(user.student?.study_program || '');
  const [cohortYear, setCohortYear] = useState(String(user.student?.cohort_year || new Date().getFullYear()));
  const [unitName, setUnitName] = useState(user.admin?.unit_name || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);

  // Secret update fields (PIC for student, Password for admin)
  const [currentSecret, setCurrentSecret] = useState('');
  const [newSecret, setNewSecret] = useState('');
  const [confirmSecret, setConfirmSecret] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [savingSecret, setSavingSecret] = useState(false);

  useEffect(() => {
    setFullName(user.fullName);
    setEmail(user.email || '');
    setPhone(user.phone || '');
    setBio(user.bio || '');
    setFaculty(user.student?.faculty || '');
    setStudyProgram(user.student?.study_program || '');
    setCohortYear(String(user.student?.cohort_year || new Date().getFullYear()));
    setUnitName(user.admin?.unit_name || '');
  }, [user]);

  const hasUnsavedChanges = useMemo(() => {
    if (fullName !== user.fullName) return true;
    if (email !== (user.email || '')) return true;
    if (phone !== (user.phone || '')) return true;
    if (bio !== (user.bio || '')) return true;
    if (isStudent) {
      if (faculty !== (user.student?.faculty || '')) return true;
      if (studyProgram !== (user.student?.study_program || '')) return true;
      if (cohortYear !== String(user.student?.cohort_year || new Date().getFullYear())) return true;
    } else {
      if (unitName !== (user.admin?.unit_name || '')) return true;
    }
    return false;
  }, [bio, cohortYear, email, faculty, fullName, isStudent, phone, studyProgram, unitName, user]);

  function handleResetDraft() {
    setFullName(user.fullName);
    setEmail(user.email || '');
    setPhone(user.phone || '');
    setBio(user.bio || '');
    setFaculty(user.student?.faculty || '');
    setStudyProgram(user.student?.study_program || '');
    setCohortYear(String(user.student?.cohort_year || new Date().getFullYear()));
    setUnitName(user.admin?.unit_name || '');
  }

  function handleOpenEditFocus() {
    setIsEditingProfile(true);
    window.setTimeout(() => {
      fullNameInputRef.current?.focus();
    }, 30);
  }

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onNotify('error', 'Ukuran foto profil maksimal 2 MB.');
      return;
    }
    setSavingAvatar(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const res = await api.uploadProfileAvatar(fd);
      onProfileUpdated(res.user);
      onNotify('success', 'Foto profil berhasil diperbarui.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengunggah foto profil.');
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setSavingAvatar(true);
    try {
      const res = await api.deleteProfileAvatar();
      onProfileUpdated(res.user);
      onNotify('success', 'Foto profil berhasil dihapus.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus foto profil.');
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 3) {
      onNotify('error', 'Nama lengkap minimal 3 karakter.');
      return;
    }

    setSavingProfile(true);
    try {
      const payload = isStudent
        ? {
            fullName: fullName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            bio: bio.trim(),
            faculty: faculty.trim(),
            studyProgram: studyProgram.trim(),
            cohortYear: Number(cohortYear),
          }
        : {
            fullName: fullName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            bio: bio.trim(),
            unitName: unitName.trim(),
          };

      const res = await api.updateProfile(payload);
      onProfileUpdated(res.user);
      onNotify('success', 'Profil Anda berhasil diperbarui.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangeSecret(e: FormEvent) {
    e.preventDefault();
    const minLen = isStudent ? 4 : 8;
    const label = isStudent ? 'PIC' : 'Password';

    if (newSecret.length < minLen) {
      onNotify('error', `${label} baru minimal ${minLen} karakter.`);
      return;
    }
    if (newSecret !== confirmSecret) {
      onNotify('error', `Konfirmasi ${label.toLowerCase()} baru tidak cocok.`);
      return;
    }

    setSavingSecret(true);
    try {
      const res = isStudent
        ? await api.changeStudentPic({ currentPic: currentSecret, newPic: newSecret })
        : await api.changeAdminPassword({ currentPassword: currentSecret, newPassword: newSecret });

      setCurrentSecret('');
      setNewSecret('');
      setConfirmSecret('');
      onNotify('success', res.message);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : `Gagal memperbarui ${label.toLowerCase()}.`);
    } finally {
      setSavingSecret(false);
    }
  }

  const liveFullName = fullName.trim() || user.fullName;
  const liveEmail = email.trim();
  const livePhone = phone.trim();
  const liveBio = bio.trim();
  const liveFaculty = faculty.trim() || user.student?.faculty || '-';
  const liveStudyProgram = studyProgram.trim() || user.student?.study_program || '-';
  const liveCohortYear = cohortYear.trim() || String(user.student?.cohort_year || '-');
  const liveUnitName = unitName.trim() || user.admin?.unit_name || 'Biro Kemahasiswaan UMM';

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">Profil & Pengaturan Akun</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
            <span>{isStudent ? 'Akun Mahasiswa' : 'Akun Administrator SKPI'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200 font-medium">{user.identifier}</span>
            <span aria-hidden="true">·</span>
            <span className={hasUnsavedChanges ? 'text-amber-700 dark:text-amber-400 font-medium' : 'text-emerald-700 dark:text-emerald-400'}>
              {hasUnsavedChanges
                ? 'Pratinjau langsung (belum disimpan)'
                : user.updatedAt
                  ? `Sinkronisasi realtime aktif · Diperbarui ${formatDateId(user.updatedAt)}`
                  : 'Sinkronisasi realtime aktif'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleOpenEditFocus}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Edit Profil</span>
        </button>
      </div>

      {/* Kartu Profil Live Realtime */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
          <div className="flex flex-col sm:flex-row items-start gap-4 min-w-0">
            {/* Avatar / Foto Profil */}
            <div className="relative shrink-0">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={`Foto profil ${liveFullName}`}
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-900/70 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                  <User className="w-7 h-7" />
                </div>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={savingAvatar}
                title="Unggah foto profil (PNG/JPG/WEBP, maks. 2 MB)"
                aria-label="Unggah foto profil"
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 flex items-center justify-center shadow-xs transition-colors"
              >
                {savingAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Identitas Realtime */}
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 break-words">{liveFullName}</h2>
                {user.avatarUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={savingAvatar}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-400 hover:underline"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Hapus Foto</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                  {isStudent ? `NIM ${user.identifier}` : `NIDN/NIP ${user.identifier}`}
                </span>
                <span aria-hidden="true">·</span>
                {isStudent ? (
                  <>
                    <span>{liveStudyProgram}</span>
                    <span aria-hidden="true">·</span>
                    <span>{liveFaculty}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Angkatan {liveCohortYear}</span>
                  </>
                ) : (
                  <span>{liveUnitName}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 pt-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-slate-800 dark:text-slate-200">{liveEmail || 'Email belum diisi'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {livePhone || 'No. telepon belum diisi'}
                  </span>
                </span>
              </div>

              {liveBio && (
                <p className="text-xs text-slate-600 dark:text-slate-300 pt-1 max-w-2xl leading-relaxed">{liveBio}</p>
              )}
            </div>
          </div>

          {isStudent && user.student && (
            <div className="md:text-right shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Poin SKPI</p>
              <p className="text-2xl font-bold text-blue-700 dark:text-blue-400 font-mono tabular-nums">
                {user.student.total_points} poin
              </p>
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form 1: Edit Profil */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <Edit3 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Edit Profil</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Setiap perubahan langsung terlihat pada pratinjau kartu profil di atas dan tersinkron otomatis saat disimpan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsEditingProfile((v) => !v)}
              className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
            >
              {isEditingProfile ? 'Sembunyikan' : 'Tampilkan Form'}
            </button>
          </div>

          {isEditingProfile && (
            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                  {isStudent ? 'NIM (Nomor Induk Mahasiswa)' : 'NIDN / NIP'}
                </label>
                <input
                  type="text"
                  value={user.identifier}
                  disabled
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-lg cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Nama Lengkap *</label>
                <input
                  ref={fullNameInputRef}
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={3}
                  maxLength={120}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Alamat Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@webmail.umm.ac.id"
                    maxLength={160}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">No. Telepon / WhatsApp</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="081234567890"
                    maxLength={30}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {isStudent ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Fakultas *</label>
                      <input
                        type="text"
                        value={faculty}
                        onChange={(e) => setFaculty(e.target.value)}
                        required
                        minLength={2}
                        maxLength={120}
                        className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Program Studi *</label>
                      <input
                        type="text"
                        value={studyProgram}
                        onChange={(e) => setStudyProgram(e.target.value)}
                        required
                        minLength={2}
                        maxLength={120}
                        className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Angkatan *</label>
                    <input
                      type="number"
                      min={2000}
                      max={2100}
                      value={cohortYear}
                      onChange={(e) => setCohortYear(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Unit Kerja / Verifikator *</label>
                  <input
                    type="text"
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={120}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Bio / Keterangan Singkat</label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={300}
                  placeholder={isStudent ? 'Minat akademik, keahlian, atau organisasi aktif...' : 'Jabatan atau tanggung jawab verifikasi SKPI...'}
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                {hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Batalkan</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {savingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Simpan Perubahan Profil</span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Form 2: Ubah PIC / Password */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-200 dark:border-slate-800">
            <KeyRound className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isStudent ? 'Ubah PIC Login' : 'Ubah Password Login'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isStudent
                  ? 'Perbarui Personal Identification Code akun mahasiswa Anda.'
                  : 'Perbarui password akun administrator secara berkala.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleChangeSecret} className="mt-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                {isStudent ? 'PIC Saat Ini' : 'Password Saat Ini'}
              </label>
              <div className="relative">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  value={currentSecret}
                  onChange={(e) => setCurrentSecret(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="w-full px-3.5 py-2 pr-10 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? 'Sembunyikan kode saat ini' : 'Tampilkan kode saat ini'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                {isStudent ? 'PIC Baru (minimal 4 karakter)' : 'Password Baru (minimal 8 karakter)'}
              </label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  value={newSecret}
                  onChange={(e) => setNewSecret(e.target.value)}
                  required
                  minLength={isStudent ? 4 : 8}
                  autoComplete="new-password"
                  className="w-full px-3.5 py-2 pr-10 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Sembunyikan kode baru' : 'Tampilkan kode baru'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                {isStudent ? 'Konfirmasi PIC Baru' : 'Konfirmasi Password Baru'}
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmSecret}
                  onChange={(e) => setConfirmSecret(e.target.value)}
                  required
                  minLength={isStudent ? 4 : 8}
                  autoComplete="new-password"
                  className="w-full px-3.5 py-2 pr-10 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Sembunyikan konfirmasi' : 'Tampilkan konfirmasi'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="submit"
                disabled={savingSecret}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-700 dark:hover:bg-blue-600 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                {savingSecret && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isStudent ? 'Perbarui PIC' : 'Perbarui Password'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
