import {
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Link2,
  Loader2,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Trash2,
  Upload,
  User,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, formatDateId, LEVEL_LABELS } from '../lib/api';
import { exportAdminReportExcel, exportAdminReportPdf } from '../lib/export';
import type {
  ActivityLevel,
  ActivityStatus,
  AdminDashboardSummary,
  AuthUser,
  SkpiActivity,
  SkpiCategory,
  SkpiDocument,
  SkpiPointRule,
  SkpiSetting,
  StudentRecord,
} from '../types/skpi';
import { DocumentViewerModal } from './DocumentViewerModal';
import { ProfileSettingsPanel } from './ProfileSettingsPanel';
import { StatusLabel } from './StatusLabel';
import { ThemeToggle, type ThemeMode } from './ThemeToggle';

type AdminMenu = 'ringkasan' | 'verifikasi' | 'mahasiswa' | 'kategori' | 'poin' | 'laporan' | 'pengaturan' | 'profil';

interface AdminDashboardProps {
  user: AuthUser;
  institutionName: string;
  faviconUrl: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onProfileUpdated: (updatedUser: AuthUser) => void;
  onBootstrapRefresh: () => Promise<void>;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function AdminDashboard({
  user,
  institutionName,
  faviconUrl,
  theme,
  onToggleTheme,
  onProfileUpdated,
  onBootstrapRefresh,
  onLogout,
  onNotify,
}: AdminDashboardProps) {
  const admin = user.admin!;
  const [menu, setMenu] = useState<AdminMenu>('ringkasan');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [summary, setSummary] = useState<AdminDashboardSummary>({
    totalStudents: 0,
    totalActivities: 0,
    pendingActivities: 0,
    approvedActivities: 0,
    rejectedOrRevisionActivities: 0,
    recoveryRequestsCount: 0,
  });
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [activities, setActivities] = useState<SkpiActivity[]>([]);
  const [categories, setCategories] = useState<SkpiCategory[]>([]);
  const [pointRules, setPointRules] = useState<SkpiPointRule[]>([]);
  const [settings, setSettings] = useState<SkpiSetting[]>([]);

  // Document viewer
  const [viewingDoc, setViewingDoc] = useState<SkpiDocument | null>(null);

  // Verification filters & modal
  const [verifStatusFilter, setVerifStatusFilter] = useState<'all' | ActivityStatus>('pending');
  const [verifSearch, setVerifSearch] = useState('');
  const [verifyingAct, setVerifyingAct] = useState<SkpiActivity | null>(null);
  const [verifNewStatus, setVerifNewStatus] = useState<'approved' | 'rejected' | 'revision_required'>('approved');
  const [verifPoints, setVerifPoints] = useState<number>(0);
  const [verifNotes, setVerifNotes] = useState('');
  const [verifSubmitting, setVerifSubmitting] = useState(false);

  // Student CRUD & Detail
  const [studentSearch, setStudentSearch] = useState('');
  const [studentRecoveryOnly, setStudentRecoveryOnly] = useState(false);
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [stuNim, setStuNim] = useState('');
  const [stuName, setStuName] = useState('');
  const [stuFaculty, setStuFaculty] = useState('Fakultas Teknik');
  const [stuProdi, setStuProdi] = useState('Informatika');
  const [stuCohort, setStuCohort] = useState(String(new Date().getFullYear()));
  const [stuEmail, setStuEmail] = useState('');
  const [stuPic, setStuPic] = useState('');
  const [showStuPic, setShowStuPic] = useState(false);
  const [stuActive, setStuActive] = useState(true);
  const [stuSubmitting, setStuSubmitting] = useState(false);
  const [detailStudent, setDetailStudent] = useState<StudentRecord | null>(null);
  const [detailStudentActivities, setDetailStudentActivities] = useState<SkpiActivity[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<StudentRecord | null>(null);

  // Category CRUD
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<SkpiCategory | null>(null);
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState('1');
  const [catActive, setCatActive] = useState(true);
  const [catSubmitting, setCatSubmitting] = useState(false);

  // Point Rules CRUD
  const [ruleCategoryFilter, setRuleCategoryFilter] = useState('all');
  const [ruleLevelFilter, setRuleLevelFilter] = useState<'all' | ActivityLevel>('all');
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<SkpiPointRule | null>(null);
  const [ruleCatId, setRuleCatId] = useState('');
  const [ruleLevel, setRuleLevel] = useState<ActivityLevel>('universitas');
  const [ruleAchievement, setRuleAchievement] = useState('');
  const [rulePoints, setRulePoints] = useState('10');
  const [ruleNotes, setRuleNotes] = useState('');
  const [ruleActive, setRuleActive] = useState(true);
  const [ruleSubmitting, setRuleSubmitting] = useState(false);

  // Report Filters
  const [repFaculty, setRepFaculty] = useState('all');
  const [repProdi, setRepProdi] = useState('all');
  const [repCohort, setRepCohort] = useState('all');
  const [repStatus, setRepStatus] = useState<'all' | ActivityStatus>('all');
  const [repSearch, setRepSearch] = useState('');
  const [exportingExcel, setExportingExcel] = useState(false);

  // System Settings & Favicon
  const [settingsDraft, setSettingsDraft] = useState<Record<string, string>>({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [faviconUrlDraft, setFaviconUrlDraft] = useState(faviconUrl || '/favicon.svg');
  const [faviconFile, setFaviconFile] = useState<File | null>(null);
  const [faviconFilePreview, setFaviconFilePreview] = useState<string | null>(null);
  const [savingFavicon, setSavingFavicon] = useState(false);
  const [faviconPreviewFailed, setFaviconPreviewFailed] = useState(false);

  useEffect(() => {
    setFaviconUrlDraft(faviconUrl || '/favicon.svg');
    setFaviconPreviewFailed(false);
  }, [faviconUrl]);

  useEffect(() => {
    if (!faviconFile) {
      setFaviconFilePreview(null);
      return;
    }
    const objUrl = URL.createObjectURL(faviconFile);
    setFaviconFilePreview(objUrl);
    setFaviconPreviewFailed(false);
    return () => URL.revokeObjectURL(objUrl);
  }, [faviconFile]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, stuRes, actRes, catRes, ruleRes, setRes] = await Promise.all([
        api.getAdminSummary(),
        api.getStudents(),
        api.getAdminActivities(),
        api.getCategories(false),
        api.getPointRules(),
        api.getSettings(),
      ]);
      setSummary(sumRes.summary);
      setStudents(stuRes.students);
      setActivities(actRes.activities);
      setCategories(catRes.categories);
      setPointRules(ruleRes.rules);
      setSettings(setRes.settings);

      const draft: Record<string, string> = {};
      for (const s of setRes.settings) {
        if (!['favicon_url', 'favicon_storage_path', 'favicon_mime_type'].includes(s.key)) {
          draft[s.key] = s.value;
        }
      }
      setSettingsDraft(draft);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat data dashboard admin.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Helper: find matching rule for an activity
  function findSuggestedRule(act: SkpiActivity): SkpiPointRule | undefined {
    const activeRules = pointRules.filter((r) => r.is_active && r.category_id === act.category_id && r.level === act.level);
    return (
      activeRules.find((r) => r.achievement_type.toLowerCase() === act.achievement_type.toLowerCase()) ||
      activeRules[0]
    );
  }

  function openVerifyModal(act: SkpiActivity) {
    setVerifyingAct(act);
    const suggested = findSuggestedRule(act);
    setVerifNewStatus(act.status === 'rejected' || act.status === 'revision_required' ? act.status : 'approved');
    setVerifPoints(act.awarded_points > 0 ? act.awarded_points : suggested?.base_points ?? 10);
    setVerifNotes(act.latest_admin_note || '');
  }

  async function handleSaveVerification(e: FormEvent) {
    e.preventDefault();
    if (!verifyingAct) return;
    setVerifSubmitting(true);
    try {
      await api.verifyActivity(verifyingAct.id, {
        newStatus: verifNewStatus,
        awardedPoints: verifNewStatus === 'approved' ? Number(verifPoints) : 0,
        notes: verifNotes.trim(),
      });
      setVerifyingAct(null);
      onNotify('success', 'Hasil verifikasi dan perhitungan poin mahasiswa berhasil disimpan.');
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan hasil verifikasi.');
    } finally {
      setVerifSubmitting(false);
    }
  }

  // Students handlers
  function openNewStudentModal() {
    setEditingStudent(null);
    setStuNim('');
    setStuName('');
    setStuFaculty('Fakultas Teknik');
    setStuProdi('Informatika');
    setStuCohort(String(new Date().getFullYear()));
    setStuEmail('');
    setStuPic('');
    setShowStuPic(true);
    setStuActive(true);
    setStudentModalOpen(true);
  }

  function openEditStudentModal(s: StudentRecord) {
    setEditingStudent(s);
    setStuNim(s.nim);
    setStuName(s.full_name);
    setStuFaculty(s.faculty);
    setStuProdi(s.study_program);
    setStuCohort(String(s.cohort_year));
    setStuEmail(s.email || '');
    setStuPic('');
    setShowStuPic(false);
    setStuActive(s.is_active !== false);
    setStudentModalOpen(true);
  }

  function generateRandomPic() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 8; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setStuPic(out);
    setShowStuPic(true);
  }

  async function handleSaveStudent(e: FormEvent) {
    e.preventDefault();
    setStuSubmitting(true);
    try {
      if (editingStudent) {
        await api.updateStudent(editingStudent.id, {
          fullName: stuName.trim(),
          faculty: stuFaculty.trim(),
          studyProgram: stuProdi.trim(),
          cohortYear: Number(stuCohort),
          email: stuEmail.trim() || undefined,
          isActive: stuActive,
          newPic: stuPic.trim() || undefined,
        });
        onNotify('success', stuPic.trim() ? 'Data mahasiswa & PIC baru berhasil disimpan.' : 'Data mahasiswa berhasil diperbarui.');
      } else {
        await api.createStudent({
          nim: stuNim.trim(),
          fullName: stuName.trim(),
          faculty: stuFaculty.trim(),
          studyProgram: stuProdi.trim(),
          cohortYear: Number(stuCohort),
          email: stuEmail.trim() || undefined,
          pic: stuPic.trim(),
        });
        onNotify('success', 'Mahasiswa baru berhasil didaftarkan.');
      }
      setStudentModalOpen(false);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan data mahasiswa.');
    } finally {
      setStuSubmitting(false);
    }
  }

  async function openStudentDetail(s: StudentRecord) {
    setDetailStudent(s);
    setDetailLoading(true);
    try {
      const res = await api.getAdminStudentActivities(s.id);
      setDetailStudentActivities(res.activities);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat riwayat aktivitas mahasiswa.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDeleteStudent() {
    if (!deleteStudentTarget) return;
    try {
      await api.deleteStudent(deleteStudentTarget.id);
      setDeleteStudentTarget(null);
      onNotify('success', 'Data mahasiswa berhasil dihapus.');
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus mahasiswa.');
    }
  }

  // Category handlers
  function openCategoryModal(cat?: SkpiCategory) {
    if (cat) {
      setEditingCat(cat);
      setCatCode(cat.code);
      setCatName(cat.name);
      setCatDesc(cat.description);
      setCatOrder(String(cat.sort_order));
      setCatActive(cat.is_active);
    } else {
      setEditingCat(null);
      setCatCode('');
      setCatName('');
      setCatDesc('');
      setCatOrder(String(categories.length + 1));
      setCatActive(true);
    }
    setCatModalOpen(true);
  }

  async function handleSaveCategory(e: FormEvent) {
    e.preventDefault();
    setCatSubmitting(true);
    try {
      const payload = {
        code: catCode.trim().toUpperCase(),
        name: catName.trim(),
        description: catDesc.trim(),
        sortOrder: Number(catOrder) || 0,
        isActive: catActive,
      };
      if (editingCat) {
        await api.updateCategory(editingCat.id, payload);
        onNotify('success', 'Kategori aktivitas berhasil diperbarui.');
      } else {
        await api.createCategory(payload);
        onNotify('success', 'Kategori aktivitas baru berhasil ditambahkan.');
      }
      setCatModalOpen(false);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan kategori.');
    } finally {
      setCatSubmitting(false);
    }
  }

  async function handleDeleteCategory(cat: SkpiCategory) {
    try {
      await api.deleteCategory(cat.id);
      onNotify('success', `Kategori "${cat.name}" berhasil dihapus.`);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus kategori.');
    }
  }

  // Point Rule handlers
  function openRuleModal(rule?: SkpiPointRule) {
    if (rule) {
      setEditingRule(rule);
      setRuleCatId(rule.category_id);
      setRuleLevel(rule.level);
      setRuleAchievement(rule.achievement_type);
      setRulePoints(String(rule.base_points));
      setRuleNotes(rule.criteria_notes);
      setRuleActive(rule.is_active);
    } else {
      setEditingRule(null);
      setRuleCatId(categories[0]?.id || '');
      setRuleLevel('universitas');
      setRuleAchievement('');
      setRulePoints('10');
      setRuleNotes('');
      setRuleActive(true);
    }
    setRuleModalOpen(true);
  }

  async function handleSaveRule(e: FormEvent) {
    e.preventDefault();
    setRuleSubmitting(true);
    try {
      const payload = {
        categoryId: ruleCatId,
        level: ruleLevel,
        achievementType: ruleAchievement.trim(),
        basePoints: Number(rulePoints),
        criteriaNotes: ruleNotes.trim(),
        isActive: ruleActive,
      };
      if (editingRule) {
        await api.updatePointRule(editingRule.id, payload);
        onNotify('success', 'Aturan poin berhasil diperbarui.');
      } else {
        await api.createPointRule(payload);
        onNotify('success', 'Aturan poin baru berhasil ditambahkan.');
      }
      setRuleModalOpen(false);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan aturan poin.');
    } finally {
      setRuleSubmitting(false);
    }
  }

  async function handleDeleteRule(rule: SkpiPointRule) {
    try {
      await api.deletePointRule(rule.id);
      onNotify('success', 'Aturan poin berhasil dihapus.');
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus aturan poin.');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const entries = Object.entries(settingsDraft)
        .filter(([key]) => !['favicon_url', 'favicon_storage_path', 'favicon_mime_type'].includes(key))
        .map(([key, value]) => ({ key, value }));
      await api.updateSettings(entries);
      onNotify('success', 'Pengaturan sistem SKPI berhasil disimpan.');
      await Promise.all([loadAll(), onBootstrapRefresh()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveFaviconUrl(e: FormEvent) {
    e.preventDefault();
    const trimmed = faviconUrlDraft.trim();
    if (!trimmed) {
      onNotify('error', 'Masukkan URL favicon terlebih dahulu.');
      return;
    }
    setSavingFavicon(true);
    try {
      const res = await api.saveFaviconUrl(trimmed);
      setFaviconFile(null);
      setFaviconUrlDraft(res.faviconUrl);
      onNotify('success', 'Favicon via URL berhasil diperbarui.');
      await Promise.all([loadAll(), onBootstrapRefresh()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan URL favicon.');
    } finally {
      setSavingFavicon(false);
    }
  }

  async function handleUploadFaviconFile(e: FormEvent) {
    e.preventDefault();
    if (!faviconFile) {
      onNotify('error', 'Pilih file gambar atau ikon dari perangkat Anda.');
      return;
    }
    if (faviconFile.size > 1024 * 1024) {
      onNotify('error', 'Ukuran file favicon maksimal 1 MB.');
      return;
    }
    setSavingFavicon(true);
    try {
      const fd = new FormData();
      fd.append('favicon', faviconFile);
      const res = await api.uploadFaviconFile(fd);
      setFaviconFile(null);
      setFaviconUrlDraft(res.faviconUrl);
      onNotify('success', 'Favicon dari media berhasil diunggah dan diterapkan.');
      await Promise.all([loadAll(), onBootstrapRefresh()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengunggah favicon.');
    } finally {
      setSavingFavicon(false);
    }
  }

  async function handleResetFavicon() {
    setSavingFavicon(true);
    try {
      const res = await api.resetFavicon();
      setFaviconFile(null);
      setFaviconUrlDraft(res.faviconUrl);
      onNotify('success', 'Favicon dikembalikan ke ikon bawaan SKPI UMM.');
      await Promise.all([loadAll(), onBootstrapRefresh()]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mereset favicon.');
    } finally {
      setSavingFavicon(false);
    }
  }

  // Computed lists
  const filteredVerifActivities = useMemo(() => {
    const q = verifSearch.trim().toLowerCase();
    return activities.filter((a) => {
      if (verifStatusFilter !== 'all' && a.status !== verifStatusFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.student_name || '').toLowerCase().includes(q) ||
        (a.student_nim || '').toLowerCase().includes(q) ||
        a.certificate_number.toLowerCase().includes(q)
      );
    });
  }, [activities, verifStatusFilter, verifSearch]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (studentRecoveryOnly && !s.recovery_requested_at) return false;
      if (!q) return true;
      return (
        s.nim.toLowerCase().includes(q) ||
        s.full_name.toLowerCase().includes(q) ||
        s.study_program.toLowerCase().includes(q) ||
        s.faculty.toLowerCase().includes(q)
      );
    });
  }, [students, studentSearch, studentRecoveryOnly]);

  const filteredRules = useMemo(() => {
    return pointRules.filter((r) => {
      if (ruleCategoryFilter !== 'all' && r.category_id !== ruleCategoryFilter) return false;
      if (ruleLevelFilter !== 'all' && r.level !== ruleLevelFilter) return false;
      return true;
    });
  }, [pointRules, ruleCategoryFilter, ruleLevelFilter]);

  const facultyOptions = useMemo(() => Array.from(new Set(students.map((s) => s.faculty))).sort(), [students]);
  const prodiOptions = useMemo(() => Array.from(new Set(students.map((s) => s.study_program))).sort(), [students]);
  const cohortOptions = useMemo(() => Array.from(new Set(students.map((s) => s.cohort_year))).sort((a, b) => b - a), [students]);

  const reportActivities = useMemo(() => {
    const q = repSearch.trim().toLowerCase();
    return activities.filter((a) => {
      if (repFaculty !== 'all' && a.student_faculty !== repFaculty) return false;
      if (repProdi !== 'all' && a.student_prodi !== repProdi) return false;
      if (repCohort !== 'all' && String(a.student_cohort) !== repCohort) return false;
      if (repStatus !== 'all' && a.status !== repStatus) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.student_name || '').toLowerCase().includes(q) ||
        (a.student_nim || '').toLowerCase().includes(q)
      );
    });
  }, [activities, repFaculty, repProdi, repCohort, repStatus, repSearch]);

  const reportStudents = useMemo(() => {
    return students.filter((s) => {
      if (repFaculty !== 'all' && s.faculty !== repFaculty) return false;
      if (repProdi !== 'all' && s.study_program !== repProdi) return false;
      if (repCohort !== 'all' && String(s.cohort_year) !== repCohort) return false;
      return true;
    });
  }, [students, repFaculty, repProdi, repCohort]);

  const navItems: { id: AdminMenu; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'verifikasi', label: 'Verifikasi Aktivitas', icon: ClipboardCheck, badge: summary.pendingActivities },
    { id: 'mahasiswa', label: 'Data Mahasiswa', icon: Users, badge: summary.recoveryRequestsCount },
    { id: 'kategori', label: 'Kategori Aktivitas', icon: FolderKanban },
    { id: 'poin', label: 'Pengaturan Poin', icon: Sliders },
    { id: 'laporan', label: 'Laporan SKPI', icon: BarChart3 },
    { id: 'pengaturan', label: 'Pengaturan Sistem', icon: Settings },
    { id: 'profil', label: 'Profil Saya', icon: UserCog },
  ];

  const menuTitle: Record<AdminMenu, string> = {
    ringkasan: 'Ringkasan Sistem SKPI',
    verifikasi: 'Verifikasi Aktivitas Mahasiswa',
    mahasiswa: 'Manajemen Data Mahasiswa',
    kategori: 'Kategori Aktivitas SKPI',
    poin: 'Aturan Penilaian Poin',
    laporan: 'Laporan & Ekspor SKPI',
    pengaturan: 'Pengaturan Sistem',
    profil: 'Pengaturan Profil',
  };

  async function handleExportExcel() {
    setExportingExcel(true);
    try {
      await exportAdminReportExcel(reportActivities, reportStudents);
      onNotify('success', 'File Excel laporan SKPI berhasil diunduh.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor Excel.');
    } finally {
      setExportingExcel(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 dark:bg-black/70 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[264px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-150 ${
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
            <span className="font-bold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">SKPI UMM Admin</span>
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

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = menu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMenu(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-400 shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{admin.full_name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">{admin.nidn_nip}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{admin.unit_name}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMenu('profil');
                setMobileNavOpen(false);
              }}
              aria-label="Lihat profil admin"
              title="Lihat & Edit Profil Admin"
              className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-700 dark:hover:text-blue-400 shrink-0 transition-colors overflow-hidden"
            >
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt={admin.full_name} className="w-full h-full object-cover" />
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
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Admin Panel / {menuTitle[menu]}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMenu('profil');
                setMobileNavOpen(false);
              }}
              aria-label="Profil saya"
              title="Lihat & Edit Profil Admin"
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 overflow-hidden ${
                menu === 'profil'
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt={admin.full_name} className="w-full h-full object-cover" />
              ) : (
                <User className="w-4 h-4" />
              )}
            </button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {loading ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-blue-700 dark:text-blue-400" />
              <span className="text-sm">Memuat data sistem SKPI...</span>
            </div>
          ) : (
            <>
              {/* RINGKASAN */}
              {menu === 'ringkasan' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">Dashboard Administrator SKPI</h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                      {institutionName} · {admin.unit_name}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Mahasiswa Terdaftar</p>
                      <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">{summary.totalStudents}</p>
                    </div>
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Aktivitas</p>
                      <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">{summary.totalActivities}</p>
                    </div>
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Menunggu Verifikasi</p>
                      <p className="mt-2 text-2xl font-bold text-amber-700 dark:text-amber-400 font-mono tabular-nums">{summary.pendingActivities}</p>
                    </div>
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Aktivitas Disetujui</p>
                      <p className="mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">{summary.approvedActivities}</p>
                    </div>
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 col-span-2 md:col-span-1">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ditolak / Revisi</p>
                      <p className="mt-2 text-2xl font-bold text-red-700 dark:text-red-400 font-mono tabular-nums">
                        {summary.rejectedOrRevisionActivities}
                      </p>
                    </div>
                  </div>

                  {summary.recoveryRequestsCount > 0 && (
                    <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                          Terdapat {summary.recoveryRequestsCount} permintaan pemulihan PIC dari mahasiswa.
                        </p>
                        <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                          Buka Data Mahasiswa untuk menetapkan PIC baru bagi mahasiswa yang mengajukan lupa PIC.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setStudentRecoveryOnly(true);
                          setMenu('mahasiswa');
                        }}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg whitespace-nowrap self-start sm:self-auto"
                      >
                        Tinjau Permintaan PIC
                      </button>
                    </div>
                  )}

                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Antrean Menunggu Verifikasi</h2>
                      <button
                        type="button"
                        onClick={() => {
                          setVerifStatusFilter('pending');
                          setMenu('verifikasi');
                        }}
                        className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                      >
                        Kelola Verifikasi
                      </button>
                    </div>
                    {activities.filter((a) => a.status === 'pending').length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Tidak ada pengajuan aktivitas yang menunggu verifikasi saat ini.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                              <th className="py-3 px-4">Mahasiswa</th>
                              <th className="py-3 px-4">Kegiatan</th>
                              <th className="py-3 px-4">Kategori & Tingkat</th>
                              <th className="py-3 px-4">Tanggal</th>
                              <th className="py-3 px-4 text-right">Tindakan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                            {activities
                              .filter((a) => a.status === 'pending')
                              .slice(0, 6)
                              .map((act) => (
                                <tr key={act.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                  <td className="py-3 px-4">
                                    <p className="font-medium text-slate-900 dark:text-slate-100">{act.student_name}</p>
                                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{act.student_nim}</p>
                                  </td>
                                  <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">{act.title}</td>
                                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                                    {act.category_name} · {LEVEL_LABELS[act.level]}
                                  </td>
                                  <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                    {formatDateId(act.activity_date)}
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    <button
                                      type="button"
                                      onClick={() => openVerifyModal(act)}
                                      className="px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg whitespace-nowrap"
                                    >
                                      Periksa
                                    </button>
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

              {/* A. DATA MAHASISWA */}
              {menu === 'mahasiswa' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Data Mahasiswa</h1>
                      <p className="text-sm text-slate-600 dark:text-slate-400">Kelola akun mahasiswa, PIC login, dan pantau total poin SKPI.</p>
                    </div>
                    <button
                      type="button"
                      onClick={openNewStudentModal}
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
                          onChange={(e) => setStudentSearch(e.target.value)}
                          placeholder="Cari NIM, nama, atau prodi..."
                          className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={studentRecoveryOnly}
                          onChange={(e) => setStudentRecoveryOnly(e.target.checked)}
                          className="rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600"
                        />
                        <span>Hanya permintaan reset PIC ({summary.recoveryRequestsCount})</span>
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
                                             e.currentTarget.style.display = "none";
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
                                      onClick={() => openStudentDetail(s)}
                                      title="Lihat Rekap Aktivitas"
                                      className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md"
                                    >
                                      <Eye className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditStudentModal(s)}
                                      title="Ubah Data / Reset PIC"
                                      className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md"
                                    >
                                      <Edit3 className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteStudentTarget(s)}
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
              )}

              {/* B. VERIFIKASI AKTIVITAS */}
              {menu === 'verifikasi' && (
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
                            onClick={() => setVerifStatusFilter(tab.id)}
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
                          onChange={(e) => setVerifSearch(e.target.value)}
                          placeholder="Cari NIM, nama, atau kegiatan..."
                          className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    {filteredVerifActivities.length === 0 ? (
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
                            {filteredVerifActivities.map((act) => {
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
                                        onClick={() => setViewingDoc(doc)}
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
                                      onClick={() => openVerifyModal(act)}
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
              )}

              {/* C. KATEGORI AKTIVITAS */}
              {menu === 'kategori' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Kategori Aktivitas SKPI</h1>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Kelola kategori kegiatan yang tersedia pada formulir pengajuan mahasiswa.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCategoryModal()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg self-start sm:self-auto whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Tambah Kategori
                    </button>
                  </div>

                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                            <th className="py-3 px-4">Urutan</th>
                            <th className="py-3 px-4">Kode</th>
                            <th className="py-3 px-4">Nama Kategori</th>
                            <th className="py-3 px-4">Deskripsi</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                          {categories.map((cat) => (
                            <tr key={cat.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">{cat.sort_order}</td>
                              <td className="py-3 px-4 font-mono font-semibold text-blue-800 dark:text-blue-400">{cat.code}</td>
                              <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">{cat.name}</td>
                              <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-md">{cat.description}</td>
                              <td className="py-3 px-4 text-xs font-semibold">
                                <span className={cat.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                                  {cat.is_active ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openCategoryModal(cat)}
                                    title="Ubah Kategori"
                                    className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCategory(cat)}
                                    title="Hapus Kategori"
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
                  </section>
                </div>
              )}

              {/* D. PENGATURAN POIN */}
              {menu === 'poin' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Pengaturan Aturan Poin SKPI</h1>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Atur bobot poin berdasarkan kategori, tingkat kegiatan, jenis prestasi, dan ketentuan penilaian.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openRuleModal()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg self-start sm:self-auto whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Tambah Aturan Poin
                    </button>
                  </div>

                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
                      <select
                        value={ruleCategoryFilter}
                        onChange={(e) => setRuleCategoryFilter(e.target.value)}
                        className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="all">Semua Kategori</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>

                      <select
                        value={ruleLevelFilter}
                        onChange={(e) => setRuleLevelFilter(e.target.value as 'all' | ActivityLevel)}
                        className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="all">Semua Tingkat</option>
                        <option value="universitas">Universitas</option>
                        <option value="regional">Regional</option>
                        <option value="nasional">Nasional</option>
                        <option value="internasional">Internasional</option>
                      </select>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                            <th className="py-3 px-4">Kategori</th>
                            <th className="py-3 px-4">Tingkat</th>
                            <th className="py-3 px-4">Jenis Prestasi / Peran</th>
                            <th className="py-3 px-4">Ketentuan Penilaian</th>
                            <th className="py-3 px-4 text-right">Poin</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                          {filteredRules.map((rule) => (
                            <tr key={rule.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{rule.category_name}</td>
                              <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{LEVEL_LABELS[rule.level]}</td>
                              <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">{rule.achievement_type}</td>
                              <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-sm">{rule.criteria_notes || '-'}</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-blue-800 dark:text-blue-400">
                                {rule.base_points}
                              </td>
                              <td className="py-3 px-4 text-xs font-semibold">
                                <span className={rule.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                                  {rule.is_active ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openRuleModal(rule)}
                                    title="Ubah Aturan"
                                    className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRule(rule)}
                                    title="Hapus Aturan"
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
                  </section>
                </div>
              )}

              {/* E. LAPORAN SKPI */}
              {menu === 'laporan' && (
                <div className="space-y-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Laporan Rekapitulasi SKPI</h1>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Filter aktivitas dan total poin mahasiswa berdasarkan fakultas, prodi, angkatan, atau status.
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          exportAdminReportPdf(
                            reportActivities,
                            `Fakultas: ${repFaculty}, Prodi: ${repProdi}, Angkatan: ${repCohort}, Status: ${repStatus}`,
                            institutionName
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
                      >
                        <Download className="w-4 h-4 text-red-600 dark:text-red-400" />
                        Unduh PDF
                      </button>
                      <button
                        type="button"
                        disabled={exportingExcel}
                        onClick={handleExportExcel}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                      >
                        {exportingExcel ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                        Unduh Excel (.xlsx)
                      </button>
                    </div>
                  </div>

                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <select
                      value={repFaculty}
                      onChange={(e) => setRepFaculty(e.target.value)}
                      className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="all">Semua Fakultas</option>
                      {facultyOptions.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>

                    <select
                      value={repProdi}
                      onChange={(e) => setRepProdi(e.target.value)}
                      className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="all">Semua Program Studi</option>
                      {prodiOptions.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>

                    <select
                      value={repCohort}
                      onChange={(e) => setRepCohort(e.target.value)}
                      className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="all">Semua Angkatan</option>
                      {cohortOptions.map((c) => (
                        <option key={c} value={String(c)}>
                          Angkatan {c}
                        </option>
                      ))}
                    </select>

                    <select
                      value={repStatus}
                      onChange={(e) => setRepStatus(e.target.value as 'all' | ActivityStatus)}
                      className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="all">Semua Status</option>
                      <option value="approved">Disetujui</option>
                      <option value="pending">Menunggu Verifikasi</option>
                      <option value="revision_required">Perlu Perbaikan</option>
                      <option value="rejected">Ditolak</option>
                    </select>

                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={repSearch}
                        onChange={(e) => setRepSearch(e.target.value)}
                        placeholder="Cari mahasiswa/kegiatan..."
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </section>

                  {/* Rekap Poin per Mahasiswa (Filtered) */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Rekap Total Poin Mahasiswa ({reportStudents.length})</h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                            <th className="py-2.5 px-4">NIM</th>
                            <th className="py-2.5 px-4">Nama Mahasiswa</th>
                            <th className="py-2.5 px-4">Fakultas / Prodi</th>
                            <th className="py-2.5 px-4">Angkatan</th>
                            <th className="py-2.5 px-4 text-right">Disetujui</th>
                            <th className="py-2.5 px-4 text-right">Total Poin SKPI</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                          {reportStudents.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-6 px-4 text-center text-slate-500 dark:text-slate-400">
                                Tidak ada data mahasiswa sesuai filter.
                              </td>
                            </tr>
                          ) : (
                            reportStudents.map((s) => (
                              <tr key={s.id}>
                                <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800 dark:text-slate-200">{s.nim}</td>
                                <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">{s.full_name}</td>
                                <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                                  {s.faculty} · {s.study_program}
                                </td>
                                <td className="py-2.5 px-4 tabular-nums text-slate-700 dark:text-slate-300">{s.cohort_year}</td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {s.stats?.approved ?? 0}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-blue-800 dark:text-blue-400">
                                  {s.total_points}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Detail Aktivitas Terfilter */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Daftar Aktivitas Sesuai Filter ({reportActivities.length})</h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                            <th className="py-2.5 px-4">NIM / Mahasiswa</th>
                            <th className="py-2.5 px-4">Kategori</th>
                            <th className="py-2.5 px-4">Kegiatan</th>
                            <th className="py-2.5 px-4">Tingkat</th>
                            <th className="py-2.5 px-4">Status</th>
                            <th className="py-2.5 px-4 text-right">Poin</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                          {reportActivities.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-6 px-4 text-center text-slate-500 dark:text-slate-400">
                                Tidak ada aktivitas sesuai filter.
                              </td>
                            </tr>
                          ) : (
                            reportActivities.map((a) => (
                              <tr key={a.id}>
                                <td className="py-2.5 px-4">
                                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 block">{a.student_nim}</span>
                                  <span className="font-medium text-slate-900 dark:text-slate-100">{a.student_name}</span>
                                </td>
                                <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{a.category_name}</td>
                                <td className="py-2.5 px-4 font-medium text-slate-800 dark:text-slate-200">{a.title}</td>
                                <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{LEVEL_LABELS[a.level]}</td>
                                <td className="py-2.5 px-4">
                                  <StatusLabel status={a.status} />
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                                  {a.awarded_points}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {/* PENGATURAN SISTEM */}
              {menu === 'pengaturan' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
                    <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">Pengaturan Sistem SKPI</h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                      Konfigurasi parameter institusi dan target minimal poin SKPI mahasiswa.
                    </p>

                    <form onSubmit={handleSaveSettings} className="mt-6 space-y-4">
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
                              onChange={(e) => setSettingsDraft((prev) => ({ ...prev, [s.key]: e.target.value }))}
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
                        onClick={() => setMenu('profil')}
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
                        onClick={handleResetFavicon}
                        disabled={savingFavicon}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                        title="Kembalikan ke ikon kustom bawaan SKPI UMM"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Bawaan</span>
                      </button>
                    </div>

                    {/* Preview Favicon Langsung */}
                    {(() => {
                      const activePreview = faviconFilePreview || faviconUrlDraft.trim() || faviconUrl || '/favicon.svg';
                      return (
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
                                  onError={() => setFaviconPreviewFailed(true)}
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
                                    onError={() => setFaviconPreviewFailed(true)}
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
                                    onError={() => setFaviconPreviewFailed(true)}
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
                      );
                    })()}

                    {/* Form 1: Favicon via URL */}
                    <form onSubmit={handleSaveFaviconUrl} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                      <label className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                        <Link2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                        <span>Pasang Favicon via URL</span>
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={faviconUrlDraft}
                          onChange={(e) => {
                            setFaviconUrlDraft(e.target.value);
                            setFaviconFile(null);
                            setFaviconPreviewFailed(false);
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
                    <form onSubmit={handleUploadFaviconFile} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                      <label className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                        <Upload className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                        <span>Upload Favicon dari Media Perangkat</span>
                      </label>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,.ico,.svg,image/png,image/jpeg,image/webp,image/x-icon,image/vnd.microsoft.icon,image/svg+xml"
                          onChange={(e) => setFaviconFile(e.target.files?.[0] ?? null)}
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
              )}

              {/* PROFIL SAYA */}
              {menu === 'profil' && (
                <ProfileSettingsPanel user={user} onProfileUpdated={onProfileUpdated} onNotify={onNotify} />
              )}
            </>
          )}
        </main>
      </div>

      {/* VERIFY ACTIVITY MODAL */}
      {verifyingAct && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Verifikasi Aktivitas Mahasiswa</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {verifyingAct.student_name} ({verifyingAct.student_nim}) · {verifyingAct.student_prodi}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerifyingAct(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                aria-label="Tutup modal verifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVerification} className="p-5 overflow-y-auto space-y-5 text-sm">
              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2 text-xs">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{verifyingAct.title}</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-600 dark:text-slate-400">
                  <span>Kategori: {verifyingAct.category_name}</span>
                  <span>·</span>
                  <span>Tingkat: {LEVEL_LABELS[verifyingAct.level]}</span>
                  <span>·</span>
                  <span>Peran: {verifyingAct.achievement_type}</span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-600 dark:text-slate-400">
                  <span>Penyelenggara: {verifyingAct.organizer}</span>
                  <span>·</span>
                  <span>Tanggal: {formatDateId(verifyingAct.activity_date)}</span>
                  <span>·</span>
                  <span className="font-mono">No. Sertifikat: {verifyingAct.certificate_number}</span>
                </div>
                {verifyingAct.description && <p className="pt-1 text-slate-700 dark:text-slate-300">{verifyingAct.description}</p>}
                <div className="pt-2 flex flex-wrap gap-2">
                  {(verifyingAct.documents || []).map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setViewingDoc(doc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md font-semibold"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Buka Bukti: {doc.file_name}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const rule = findSuggestedRule(verifyingAct);
                if (!rule) return null;
                return (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/70 text-xs text-blue-900 dark:text-blue-200">
                    <span>
                      Acuan poin universitas ({rule.achievement_type}):{' '}
                      <strong className="font-mono">{rule.base_points} poin</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setVerifPoints(rule.base_points)}
                      className="font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      Terapkan Poin Acuan
                    </button>
                  </div>
                );
              })()}

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">Keputusan Verifikasi</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'approved', label: 'Setujui Aktivitas' },
                      { id: 'revision_required', label: 'Minta Perbaikan' },
                      { id: 'rejected', label: 'Tolak Aktivitas' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVerifNewStatus(opt.id)}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                        verifNewStatus === opt.id
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {verifNewStatus === 'approved' && (
                <div>
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">Poin SKPI Diberikan</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={verifPoints}
                    onChange={(e) => setVerifPoints(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-sm font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Total poin mahasiswa dihitung ulang secara otomatis tanpa duplikasi saat disimpan.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                  Catatan Verifikasi {verifNewStatus !== 'approved' ? '*' : '(Opsional)'}
                </label>
                <textarea
                  rows={3}
                  value={verifNotes}
                  onChange={(e) => setVerifNotes(e.target.value)}
                  placeholder={
                    verifNewStatus === 'approved'
                      ? 'Contoh: Dokumen sertifikat valid dan sesuai ketentuan SKPI.'
                      : 'Jelaskan alasan penolakan atau berkas apa yang perlu diperbaiki mahasiswa...'
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required={verifNewStatus !== 'approved'}
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setVerifyingAct(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={verifSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
                >
                  {verifSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Simpan Verifikasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT STUDENT MODAL */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingStudent ? 'Ubah Data Mahasiswa / Reset PIC' : 'Tambah Mahasiswa Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="p-5 overflow-y-auto space-y-4 text-sm">
              <div>
                <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">NIM *</label>
                <input
                  type="text"
                  value={stuNim}
                  disabled={Boolean(editingStudent)}
                  onChange={(e) => setStuNim(e.target.value)}
                  placeholder="Contoh: 202210370311001"
                  className="w-full px-3.5 py-2 font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800/70 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="Nama lengkap mahasiswa"
                  className="w-full px-3.5 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Fakultas *</label>
                  <input
                    type="text"
                    value={stuFaculty}
                    onChange={(e) => setStuFaculty(e.target.value)}
                    className="w-full px-3.5 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Program Studi *</label>
                  <input
                    type="text"
                    value={stuProdi}
                    onChange={(e) => setStuProdi(e.target.value)}
                    className="w-full px-3.5 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Angkatan *</label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={stuCohort}
                    onChange={(e) => setStuCohort(e.target.value)}
                    className="w-full px-3.5 py-2 font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Email (Opsional)</label>
                  <input
                    type="email"
                    value={stuEmail}
                    onChange={(e) => setStuEmail(e.target.value)}
                    placeholder="nama@webmail.umm.ac.id"
                    className="w-full px-3.5 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-medium text-slate-800 dark:text-slate-200">
                    {editingStudent ? 'PIC Baru (Kosongkan jika tidak direset)' : 'PIC Mahasiswa (min. 4 karakter) *'}
                  </label>
                  <button
                    type="button"
                    onClick={generateRandomPic}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Buat PIC Acak
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showStuPic ? 'text' : 'password'}
                    value={stuPic}
                    onChange={(e) => setStuPic(e.target.value)}
                    placeholder={editingStudent ? 'Isi PIC baru untuk reset akun' : 'Masukkan PIC login mahasiswa'}
                    className="w-full px-3.5 py-2 pr-10 font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required={!editingStudent}
                    minLength={editingStudent && !stuPic ? undefined : 4}
                  />
                  <button
                    type="button"
                    onClick={() => setShowStuPic((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {showStuPic ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  PIC di-hash secara aman di server menggunakan scrypt dan tidak pernah disimpan sebagai teks biasa.
                </p>
              </div>

              {editingStudent && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={stuActive}
                    onChange={(e) => setStuActive(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600"
                  />
                  <span>Akun mahasiswa aktif</span>
                </label>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={stuSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
                >
                  {stuSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Simpan Data Mahasiswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STUDENT DETAIL & REKAP MODAL */}
      {detailStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{detailStudent.full_name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="font-mono">{detailStudent.nim}</span> · {detailStudent.faculty} · {detailStudent.study_program} · Angkatan{' '}
                  {detailStudent.cohort_year}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailStudent(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex items-center justify-between bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/70 rounded-lg p-4">
                <span className="text-sm font-medium text-blue-950 dark:text-blue-200">Total Poin SKPI Terverifikasi</span>
                <span className="text-xl font-bold font-mono tabular-nums text-blue-800 dark:text-blue-400">
                  {detailStudent.total_points} Poin
                </span>
              </div>

              {detailLoading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" /> Memuat aktivitas...
                </div>
              ) : detailStudentActivities.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Mahasiswa belum mengajukan aktivitas SKPI.</p>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                      <th className="py-2.5 px-3">Kegiatan</th>
                      <th className="py-2.5 px-3">Kategori</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Poin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {detailStudentActivities.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{a.title}</td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{a.category_name}</td>
                        <td className="py-2.5 px-3">
                          <StatusLabel status={a.status} />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {a.awarded_points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DELETE STUDENT MODAL */}
      {deleteStudentTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Hapus Data Mahasiswa?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Seluruh profil, pengajuan aktivitas, dan dokumen milik{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">{deleteStudentTarget.full_name}</span> ({deleteStudentTarget.nim}) akan dihapus permanen.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteStudentTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteStudent}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Ya, Hapus Mahasiswa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY MODAL */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingCat ? 'Ubah Kategori Aktivitas' : 'Tambah Kategori Aktivitas'}
              </h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Kode *</label>
                  <input
                    type="text"
                    value={catCode}
                    onChange={(e) => setCatCode(e.target.value)}
                    placeholder="Contoh: ORG"
                    className="w-full px-3 py-2 font-mono uppercase bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Urutan Tampil</label>
                  <input
                    type="number"
                    value={catOrder}
                    onChange={(e) => setCatOrder(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Nama Kategori *</label>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Deskripsi</label>
                <textarea
                  rows={3}
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-blue-700"
                />
                <span>Kategori aktif pada form pengajuan mahasiswa</span>
              </label>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={catSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  {catSubmitting ? 'Menyimpan...' : 'Simpan Kategori'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POINT RULE MODAL */}
      {ruleModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingRule ? 'Ubah Aturan Poin' : 'Tambah Aturan Poin'}
              </h3>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRule} className="p-5 space-y-4 text-sm">
              <div>
                <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Kategori Aktivitas *</label>
                <select
                  value={ruleCatId}
                  onChange={(e) => setRuleCatId(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Tingkat Kegiatan *</label>
                  <select
                    value={ruleLevel}
                    onChange={(e) => setRuleLevel(e.target.value as ActivityLevel)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  >
                    <option value="universitas">Universitas</option>
                    <option value="regional">Regional</option>
                    <option value="nasional">Nasional</option>
                    <option value="internasional">Internasional</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Nilai Poin *</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={rulePoints}
                    onChange={(e) => setRulePoints(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Jenis Prestasi / Peran *</label>
                <input
                  type="text"
                  value={ruleAchievement}
                  onChange={(e) => setRuleAchievement(e.target.value)}
                  placeholder="Contoh: Juara 1 / Pemakalah / Peserta"
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 dark:text-slate-200 mb-1">Ketentuan Penilaian</label>
                <textarea
                  rows={2}
                  value={ruleNotes}
                  onChange={(e) => setRuleNotes(e.target.value)}
                  placeholder="Syarat bukti dokumen atau kriteria khusus..."
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={ruleActive}
                  onChange={(e) => setRuleActive(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-blue-700"
                />
                <span>Aturan poin aktif</span>
              </label>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRuleModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={ruleSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  {ruleSubmitting ? 'Menyimpan...' : 'Simpan Aturan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DocumentViewerModal document={viewingDoc} onClose={() => setViewingDoc(null)} />
    </div>
  );
}
