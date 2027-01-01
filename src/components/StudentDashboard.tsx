import {
  Award,
  CheckCircle2,
  FileText,
  FolderPlus,
  Home,
  ListChecks,
  Loader2,
  LogOut,
  Menu,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, formatDateId } from '../lib/api';
import { exportStudentSkpiPdf } from '../lib/export';
import type {
  ActivityLevel,
  ActivityStatus,
  AuthUser,
  SkpiActivity,
  SkpiCategory,
  SkpiDocument,
  SkpiPointRule,
  StudentRecord,
} from '../types/skpi';
import { DocumentViewerModal } from './DocumentViewerModal';
import { StatusLabel } from './StatusLabel';
import { ThemeToggle, type ThemeMode } from './ThemeToggle';
import { BerandaSection } from './student/beranda';
import { DataAktivitasSection } from './student/data-aktivitas';
import { ProfilSayaSection } from './student/profil-saya';
import { RekapSkpiSection } from './student/rekap-skpi';
import { TambahAktivitasSection } from './student/tambah-aktivitas';

type StudentMenu = 'beranda' | 'aktivitas' | 'tambah' | 'rekap' | 'profil';

const STUDENT_MENU_PATHS: Record<StudentMenu, string> = {
  beranda: '/mahasiswa/beranda',
  aktivitas: '/mahasiswa/data-aktivitas',
  tambah: '/mahasiswa/tambah-aktivitas',
  rekap: '/mahasiswa/rekap-skpi',
  profil: '/mahasiswa/profil-saya',
};

function resolveStudentMenuFromPath(pathname: string): StudentMenu {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const entry = (Object.entries(STUDENT_MENU_PATHS) as [StudentMenu, string][]).find(([, p]) => p === normalized);
  return entry ? entry[0] : 'beranda';
}

interface StudentDashboardProps {
  user: AuthUser;
  institutionName: string;
  minPointsTarget: number;
  faviconUrl: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onProfileUpdated: (updatedUser: AuthUser) => void;
  onRefreshProfile: () => Promise<void>;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function StudentDashboard({
  user,
  institutionName,
  minPointsTarget,
  faviconUrl,
  theme,
  onToggleTheme,
  onProfileUpdated,
  onRefreshProfile,
  onLogout,
  onNotify,
}: StudentDashboardProps) {
  const student: StudentRecord = user.student!;
  const [menu, setMenu] = useState<StudentMenu>(() => resolveStudentMenuFromPath(window.location.pathname));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<SkpiActivity[]>([]);
  const [categories, setCategories] = useState<SkpiCategory[]>([]);
  const [pointRules, setPointRules] = useState<SkpiPointRule[]>([]);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ActivityStatus>('all');

  // Modals
  const [viewingDoc, setViewingDoc] = useState<SkpiDocument | null>(null);
  const [detailActivity, setDetailActivity] = useState<SkpiActivity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SkpiActivity | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Add / Edit Form
  const [editingActivity, setEditingActivity] = useState<SkpiActivity | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [organizer, setOrganizer] = useState('');
  const [activityDate, setActivityDate] = useState('');
  const [certificateNumber, setCertificateNumber] = useState('');
  const [level, setLevel] = useState<ActivityLevel>('universitas');
  const [achievementType, setAchievementType] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const navigateMenu = useCallback((nextMenu: StudentMenu) => {
    setMenu(nextMenu);
    const targetPath = STUDENT_MENU_PATHS[nextMenu];
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const expectedPath = STUDENT_MENU_PATHS[resolveStudentMenuFromPath(window.location.pathname)];
    if (window.location.pathname !== expectedPath) {
      window.history.replaceState(null, '', expectedPath);
    }
    function handlePopState() {
      setMenu(resolveStudentMenuFromPath(window.location.pathname));
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [actRes, catRes, ruleRes] = await Promise.all([
        api.getStudentActivities(),
        api.getCategories(true),
        api.getPointRules(),
      ]);
      setActivities(actRes.activities);
      setCategories(catRes.categories);
      setPointRules(ruleRes.rules.filter((r) => r.is_active));
      if (catRes.categories.length > 0 && !categoryId) {
        setCategoryId(catRes.categories[0].id);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat data SKPI mahasiswa.');
    } finally {
      setLoading(false);
    }
  }, [categoryId, onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Dynamic achievement suggestions based on skpi_point_rules
  const matchingRules = useMemo(() => {
    return pointRules.filter((r) => r.category_id === categoryId && r.level === level);
  }, [pointRules, categoryId, level]);

  useEffect(() => {
    if (!editingActivity && matchingRules.length > 0) {
      const exists = matchingRules.some((r) => r.achievement_type === achievementType);
      if (!exists) {
        setAchievementType(matchingRules[0].achievement_type);
      }
    }
  }, [matchingRules, editingActivity, achievementType]);

  const stats = useMemo(() => {
    const total = activities.length;
    const approved = activities.filter((a) => a.status === 'approved').length;
    const pending = activities.filter((a) => a.status === 'pending').length;
    const rejectedOrRevision = activities.filter((a) => a.status === 'rejected' || a.status === 'revision_required').length;
    const revisionCount = activities.filter((a) => a.status === 'revision_required').length;
    const totalPoints = activities.filter((a) => a.status === 'approved').reduce((acc, a) => acc + a.awarded_points, 0);
    return { total, approved, pending, rejectedOrRevision, revisionCount, totalPoints };
  }, [activities]);

  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activities.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.organizer.toLowerCase().includes(q) ||
        (a.category_name || '').toLowerCase().includes(q) ||
        a.certificate_number.toLowerCase().includes(q)
      );
    });
  }, [activities, searchQuery, statusFilter]);

  const approvedActivities = useMemo(() => activities.filter((a) => a.status === 'approved'), [activities]);

  const categoryRecap = useMemo(() => {
    const map = new Map<string, { name: string; count: number; points: number }>();
    for (const act of approvedActivities) {
      const key = act.category_id;
      const cur = map.get(key) ?? { name: act.category_name || 'Lainnya', count: 0, points: 0 };
      cur.count += 1;
      cur.points += act.awarded_points;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.points - a.points);
  }, [approvedActivities]);

  function resetForm(defaultCatId?: string) {
    setEditingActivity(null);
    setCategoryId(defaultCatId || categories[0]?.id || '');
    setTitle('');
    setOrganizer('');
    setActivityDate('');
    setCertificateNumber('');
    setLevel('universitas');
    setAchievementType('');
    setDescription('');
    setSelectedFile(null);
    setFormError(null);
  }

  function startCreateNew() {
    resetForm();
    navigateMenu('tambah');
    setMobileNavOpen(false);
  }

  function startEditActivity(act: SkpiActivity) {
    setEditingActivity(act);
    setCategoryId(act.category_id);
    setTitle(act.title);
    setOrganizer(act.organizer);
    setActivityDate(act.activity_date.slice(0, 10));
    setCertificateNumber(act.certificate_number);
    setLevel(act.level);
    setAchievementType(act.achievement_type);
    setDescription(act.description);
    setSelectedFile(null);
    setFormError(null);
    navigateMenu('tambah');
    setMobileNavOpen(false);
  }

  async function handleSubmitActivity(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!categoryId || !title.trim() || !organizer.trim() || !activityDate || !certificateNumber.trim()) {
      setFormError('Seluruh kolom bertanda wajib harus diisi.');
      return;
    }
    if (!editingActivity && !selectedFile) {
      setFormError('Harap unggah file sertifikat atau bukti kegiatan (PDF, JPG, PNG, maks. 5 MB).');
      return;
    }
    if (selectedFile && selectedFile.size > 5 * 1024 * 1024) {
      setFormError('Ukuran file maksimal adalah 5 MB.');
      return;
    }

    const formData = new FormData();
    formData.append('categoryId', categoryId);
    formData.append('title', title.trim());
    formData.append('organizer', organizer.trim());
    formData.append('activityDate', activityDate);
    formData.append('certificateNumber', certificateNumber.trim());
    formData.append('level', level);
    formData.append('achievementType', achievementType.trim() || 'Peserta / Anggota');
    formData.append('description', description.trim());
    if (selectedFile) {
      formData.append('certificate', selectedFile);
    }

    setSubmitting(true);
    try {
      if (editingActivity) {
        await api.updateStudentActivity(editingActivity.id, formData);
        onNotify('success', 'Data aktivitas dan dokumen berhasil diperbarui dan dikirim ulang untuk verifikasi.');
      } else {
        await api.createStudentActivity(formData);
        onNotify('success', 'Pengajuan aktivitas SKPI berhasil disimpan dan menunggu verifikasi admin.');
      }
      resetForm();
      await Promise.all([loadData(), onRefreshProfile()]);
      navigateMenu('aktivitas');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan aktivitas.';
      setFormError(msg);
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteStudentActivity(deleteTarget.id);
      setDeleteTarget(null);
      onNotify('success', 'Pengajuan aktivitas berhasil dihapus.');
      await Promise.all([loadData(), onRefreshProfile()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus aktivitas.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleRemoveDocument(docId: string) {
    try {
      await api.deleteStudentDocument(docId);
      onNotify('success', 'Dokumen lampiran berhasil dihapus.');
      await loadData();
      if (editingActivity) {
        const refreshed = activities.find((a) => a.id === editingActivity.id);
        if (refreshed) {
          setEditingActivity({
            ...refreshed,
            documents: (refreshed.documents || []).filter((d) => d.id !== docId),
          });
        }
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus dokumen.');
    }
  }

  const navItems: { id: StudentMenu; label: string; icon: typeof Home }[] = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'aktivitas', label: 'Data Aktivitas', icon: ListChecks },
    { id: 'tambah', label: editingActivity ? 'Perbarui Aktivitas' : 'Tambah Aktivitas', icon: FolderPlus },
    { id: 'rekap', label: 'Rekap SKPI', icon: Award },
    { id: 'profil', label: 'Profil Saya', icon: UserCog },
  ];

  const menuTitle: Record<StudentMenu, string> = {
    beranda: 'Beranda Mahasiswa',
    aktivitas: 'Data Aktivitas & Status Verifikasi',
    tambah: editingActivity ? 'Perbarui / Revisi Aktivitas' : 'Pengajuan Aktivitas Baru',
    rekap: 'Rekapitulasi & Cetak SKPI',
    profil: 'Pengaturan Profil',
  };

  const progressPct = Math.min(100, Math.round((stats.totalPoints / Math.max(1, minPointsTarget)) * 100));

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 dark:bg-black/70 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[260px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-150 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={faviconUrl || '/favicon.svg'}
              alt="Logo SKPI UMM"
              className="w-8 h-8 rounded-lg object-contain shrink-0 bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700"
            />
            <span className="font-bold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">SKPI UMM</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = menu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'tambah' && menu !== 'tambah') {
                    resetForm();
                  }
                  navigateMenu(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{student.full_name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">{student.nim}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{student.study_program}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigateMenu('profil');
                setMobileNavOpen(false);
              }}
              aria-label="Lihat profil saya"
              title="Lihat & Edit Profil Saya"
              className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-700 dark:hover:text-blue-400 shrink-0 transition-colors overflow-hidden"
            >
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt={student.full_name} className="w-full h-full object-cover" />
              ) : (
                <User className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Portal Mahasiswa / {menuTitle[menu]}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigateMenu('profil');
                setMobileNavOpen(false);
              }}
              aria-label="Profil saya"
              title="Profil & Edit Akun"
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 overflow-hidden ${
                menu === 'profil'
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt={student.full_name} className="w-full h-full object-cover" />
              ) : (
                <User className="w-4 h-4" />
              )}
            </button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Student Banner */}
          {menu !== 'profil' && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                    {student.full_name}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">NIM {student.nim}</span>
                    <span aria-hidden="true">·</span>
                    <span>{student.study_program}</span>
                    <span aria-hidden="true">·</span>
                    <span>{student.faculty}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Angkatan {student.cohort_year}</span>
                  </div>
                </div>
                <div className="md:text-right shrink-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total Poin SKPI Terverifikasi</p>
                  <p className="text-3xl font-bold text-blue-800 dark:text-blue-400 font-mono tabular-nums mt-0.5">
                    {stats.totalPoints}{' '}
                    <span className="text-sm font-sans font-medium text-slate-500 dark:text-slate-400">/ {minPointsTarget} poin</span>
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Capaian {progressPct}% dari target minimal kelulusan SKPI ({minPointsTarget} poin).
                </p>
              </div>
            </section>
          )}

          {loading ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-blue-700 dark:text-blue-400" />
              <span className="text-sm">Memuat data aktivitas SKPI...</span>
            </div>
          ) : (
            <>
              {/* MENU A: BERANDA */}
              {menu === 'beranda' && (
                <BerandaSection
                  stats={stats}
                  activities={activities}
                  onGoToRevision={() => {
                    setStatusFilter('revision_required');
                    navigateMenu('aktivitas');
                  }}
                  onGoToAllActivities={() => navigateMenu('aktivitas')}
                  onStartCreateNew={startCreateNew}
                />
              )}

              {/* MENU B: DATA AKTIVITAS */}
              {menu === 'aktivitas' && (
                <DataAktivitasSection
                  statusFilter={statusFilter}
                  onStatusFilterChange={setStatusFilter}
                  searchQuery={searchQuery}
                  onSearchQueryChange={setSearchQuery}
                  filteredActivities={filteredActivities}
                  onViewDocument={setViewingDoc}
                  onViewDetail={setDetailActivity}
                  onEditActivity={startEditActivity}
                  onDeleteTarget={setDeleteTarget}
                />
              )}

              {/* MENU C: TAMBAH / EDIT AKTIVITAS */}
              {menu === 'tambah' && (
                <TambahAktivitasSection
                  editingActivity={editingActivity}
                  categories={categories}
                  matchingRules={matchingRules}
                  categoryId={categoryId}
                  onCategoryIdChange={setCategoryId}
                  level={level}
                  onLevelChange={setLevel}
                  title={title}
                  onTitleChange={setTitle}
                  organizer={organizer}
                  onOrganizerChange={setOrganizer}
                  achievementType={achievementType}
                  onAchievementTypeChange={setAchievementType}
                  activityDate={activityDate}
                  onActivityDateChange={setActivityDate}
                  certificateNumber={certificateNumber}
                  onCertificateNumberChange={setCertificateNumber}
                  description={description}
                  onDescriptionChange={setDescription}
                  selectedFile={selectedFile}
                  onSelectedFileChange={setSelectedFile}
                  submitting={submitting}
                  formError={formError}
                  onSubmit={handleSubmitActivity}
                  onCancel={() => {
                    resetForm();
                    navigateMenu('aktivitas');
                  }}
                  onViewDocument={setViewingDoc}
                  onRemoveDocument={handleRemoveDocument}
                />
              )}

              {/* MENU D: REKAP SKPI */}
              {menu === 'rekap' && (
                <RekapSkpiSection
                  categoryRecap={categoryRecap}
                  approvedActivities={approvedActivities}
                  totalPoints={stats.totalPoints}
                  onExportPdf={() => exportStudentSkpiPdf(student, activities, minPointsTarget, institutionName)}
                />
              )}

              {/* MENU E: PROFIL SAYA */}
              {menu === 'profil' && (
                <ProfilSayaSection user={user} onProfileUpdated={onProfileUpdated} onNotify={onNotify} />
              )}
            </>
          )}
        </main>
      </div>

      {/* Activity Detail & Verification History Modal */}
      {detailActivity && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Detail & Riwayat Verifikasi</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{detailActivity.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailActivity(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                aria-label="Tutup detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Status Saat Ini</span>
                  <div className="mt-1">
                    <StatusLabel status={detailActivity.status} />
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Poin Diberikan</span>
                  <p className="mt-1 font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
                    {detailActivity.awarded_points} Poin
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Penyelenggara</span>
                  <p className="mt-1 font-medium text-slate-800 dark:text-slate-200">{detailActivity.organizer}</p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Nomor Sertifikat</span>
                  <p className="mt-1 font-mono text-slate-800 dark:text-slate-200">{detailActivity.certificate_number}</p>
                </div>
              </div>

              {detailActivity.description && (
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Deskripsi Aktivitas</p>
                  <p className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    {detailActivity.description}
                  </p>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Dokumen Bukti</p>
                <div className="space-y-2">
                  {(detailActivity.documents || []).map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setViewingDoc(doc)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <FileText className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                        <span className="truncate">{doc.file_name}</span>
                      </span>
                      <span className="text-blue-700 dark:text-blue-400 shrink-0 ml-2">Buka Dokumen</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Riwayat Verifikasi Admin</p>
                {(detailActivity.verifications?.length ?? 0) === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 italic">Belum ada riwayat verifikasi untuk pengajuan ini.</p>
                ) : (
                  <div className="space-y-2.5">
                    {detailActivity.verifications!.map((v) => (
                      <div key={v.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <StatusLabel status={v.new_status} />
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">{formatDateId(v.created_at)}</span>
                        </div>
                        {v.notes && <p className="mt-1.5 text-slate-700 dark:text-slate-300">{v.notes}</p>}
                        <p className="mt-1 text-slate-500 dark:text-slate-400">
                          Verifikator: {v.admin_name || 'Admin'} · Poin ditetapkan: <span className="font-mono">{v.points_assigned}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Hapus Pengajuan Aktivitas?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Aktivitas <span className="font-semibold text-slate-900 dark:text-slate-100">{deleteTarget.title}</span> beserta dokumen buktinya akan dihapus secara permanen.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg"
              >
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <DocumentViewerModal document={viewingDoc} onClose={() => setViewingDoc(null)} />
    </div>
  );
}
