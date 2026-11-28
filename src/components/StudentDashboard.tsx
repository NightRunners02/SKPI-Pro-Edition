import {
  Award,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderPlus,
  Home,
  ListChecks,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Trash2,
  Upload,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, formatDateId, LEVEL_LABELS } from '../lib/api';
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
import { ProfileSettingsPanel } from './ProfileSettingsPanel';
import { StatusLabel } from './StatusLabel';
import { ThemeToggle, type ThemeMode } from './ThemeToggle';

type StudentMenu = 'beranda' | 'aktivitas' | 'tambah' | 'rekap' | 'profil';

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
  const [menu, setMenu] = useState<StudentMenu>('beranda');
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
    setMenu('tambah');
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
    setMenu('tambah');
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
      setMenu('aktivitas');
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
                  setMenu(item.id);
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
                setMenu('profil');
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
                setMenu('profil');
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
            {menu !== 'tambah' && (
              <button
                type="button"
                onClick={startCreateNew}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Ajukan Aktivitas</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Student Identity Summary Header (hidden on profile tab to avoid redundancy) */}
          {menu !== 'profil' && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">{student.full_name}</h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
                    <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200 font-medium">{student.nim}</span>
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
                        onClick={() => {
                          setStatusFilter('revision_required');
                          setMenu('aktivitas');
                        }}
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
                        onClick={() => setMenu('aktivitas')}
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
                          onClick={startCreateNew}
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
              )}

              {/* MENU B: DATA AKTIVITAS */}
              {menu === 'aktivitas' && (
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
                          onClick={() => setStatusFilter(tab.id)}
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
                        onChange={(e) => setSearchQuery(e.target.value)}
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
                                        onClick={() => setViewingDoc(primaryDoc)}
                                        title="Lihat Dokumen Bukti"
                                        className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md transition-colors"
                                      >
                                        <Eye className="w-4 h-4" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setDetailActivity(act)}
                                      title="Detail & Riwayat Verifikasi"
                                      className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                                    >
                                      <MessageSquare className="w-4 h-4" />
                                    </button>
                                    {canModify && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => startEditActivity(act)}
                                          title="Ubah / Unggah Ulang Bukti"
                                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md transition-colors"
                                        >
                                          <Edit3 className="w-4 h-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setDeleteTarget(act)}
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
              )}

              {/* MENU C: TAMBAH / EDIT AKTIVITAS */}
              {menu === 'tambah' && (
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
                        onClick={() => {
                          resetForm();
                          setMenu('aktivitas');
                        }}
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

                  <form onSubmit={handleSubmitActivity} className="mt-6 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Kategori Aktivitas *</label>
                        <select
                          value={categoryId}
                          onChange={(e) => setCategoryId(e.target.value)}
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
                          onChange={(e) => setLevel(e.target.value as ActivityLevel)}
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
                          onChange={(e) => setTitle(e.target.value)}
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
                          onChange={(e) => setOrganizer(e.target.value)}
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
                                  setAchievementType(e.target.value);
                                } else {
                                  setAchievementType('');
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
                                onChange={(e) => setAchievementType(e.target.value)}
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
                            onChange={(e) => setAchievementType(e.target.value)}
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
                          onChange={(e) => setActivityDate(e.target.value)}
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
                          onChange={(e) => setCertificateNumber(e.target.value)}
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
                          onChange={(e) => setDescription(e.target.value)}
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
                            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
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
                                    onClick={() => setViewingDoc(doc)}
                                    className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                                  >
                                    Lihat
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveDocument(doc.id)}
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
                        onClick={() => {
                          resetForm();
                          setMenu('aktivitas');
                        }}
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
              )}

              {/* MENU D: REKAP SKPI */}
              {menu === 'rekap' && (
                <div className="space-y-6">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Rekapitulasi Poin SKPI Mahasiswa</h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                        Hanya aktivitas dengan status{' '}
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">Disetujui</span> yang dihitung ke total poin SKPI.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => exportStudentSkpiPdf(student, activities, minPointsTarget, institutionName)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
                    >
                      <Download className="w-4 h-4" />
                      <span>Unduh Rekap PDF</span>
                    </button>
                  </div>

                  {/* Category Breakdown */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Rekap Berdasarkan Kategori</h3>
                    </div>
                    {categoryRecap.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Belum ada aktivitas yang disetujui pada kategori mana pun.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                              <th className="py-3 px-4">Kategori Aktivitas</th>
                              <th className="py-3 px-4 text-right">Aktivitas Disetujui</th>
                              <th className="py-3 px-4 text-right">Total Poin</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                            {categoryRecap.map((cat) => (
                              <tr key={cat.name}>
                                <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{cat.name}</td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">{cat.count}</td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-blue-800 dark:text-blue-400">
                                  {cat.points}
                                </td>
                              </tr>
                            ))}
                            <tr className="bg-slate-50 dark:bg-slate-950/60 font-semibold">
                              <td className="py-3 px-4 text-slate-900 dark:text-slate-100">Total Keseluruhan</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                {approvedActivities.length}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-800 dark:text-blue-400">
                                {stats.totalPoints}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Approved List */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Daftar Aktivitas Terverifikasi</h3>
                    </div>
                    {approvedActivities.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Aktivitas yang telah disetujui oleh administrator akan muncul pada tabel ini.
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
                              <th className="py-3 px-4">No. Sertifikat</th>
                              <th className="py-3 px-4 text-right">Poin</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                            {approvedActivities.map((act) => (
                              <tr key={act.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                                  <div>{act.title}</div>
                                  <div className="text-xs font-normal text-slate-500 dark:text-slate-400">{act.organizer}</div>
                                </td>
                                <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{act.category_name}</td>
                                <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{LEVEL_LABELS[act.level]}</td>
                                <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                  {formatDateId(act.activity_date)}
                                </td>
                                <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">{act.certificate_number}</td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                                  +{act.awarded_points}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* MENU E: PROFIL SAYA */}
              {menu === 'profil' && (
                <ProfileSettingsPanel user={user} onProfileUpdated={onProfileUpdated} onNotify={onNotify} />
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
