import type {
  ActivityLevel,
  ActivityStatus,
  AdminDashboardSummary,
  AuthUser,
  SkpiActivity,
  SkpiCategory,
  SkpiPointRule,
  SkpiSetting,
  StudentRecord,
  SystemBootstrapStatus,
} from '../types/skpi';

let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new Error(data?.error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}

export async function fetchDocumentBlobUrl(documentId: string): Promise<string> {
  const headers = new Headers();
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}/file`, { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Gagal mengunduh dokumen.' }));
    throw new Error(err.error || 'Gagal membuka dokumen.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export const api = {
  getBootstrap: () => apiRequest<SystemBootstrapStatus>('/api/bootstrap'),

  setupFirstAdmin: (payload: { nidnNip: string; fullName: string; unitName: string; password: string }) =>
    apiRequest<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { loginType: 'student' | 'admin'; identifier: string; secret: string }) =>
    apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => apiRequest<{ user: AuthUser }>('/api/auth/me'),

  requestStudentRecovery: (payload: { nim: string; note: string }) =>
    apiRequest<{ message: string }>('/api/auth/recovery/student', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  registerStudent: (payload: {
    nim: string;
    fullName: string;
    faculty: string;
    studyProgram: string;
    cohortYear: number;
    email?: string;
    pic: string;
  }) =>
    apiRequest<{ token: string; user: AuthUser }>('/api/auth/register/student', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProfile: (payload: {
    fullName: string;
    email?: string;
    phone?: string;
    bio?: string;
    faculty?: string;
    studyProgram?: string;
    cohortYear?: number;
    unitName?: string;
  }) =>
    apiRequest<{ user: AuthUser }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  uploadProfileAvatar: (formData: FormData) =>
    apiRequest<{ user: AuthUser }>('/api/profile/avatar', {
      method: 'POST',
      body: formData,
    }),

  deleteProfileAvatar: () =>
    apiRequest<{ user: AuthUser }>('/api/profile/avatar', {
      method: 'DELETE',
    }),

  changeStudentPic: (payload: { currentPic: string; newPic: string }) =>
    apiRequest<{ message: string }>('/api/student/pic', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  changeAdminPassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiRequest<{ message: string }>('/api/admin/password', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Shared catalogs
  getCategories: (onlyActive = false) =>
    apiRequest<{ categories: SkpiCategory[] }>(`/api/categories?active=${onlyActive ? 'true' : 'false'}`),

  getPointRules: () => apiRequest<{ rules: SkpiPointRule[] }>('/api/point-rules'),

  getSettings: () => apiRequest<{ settings: SkpiSetting[] }>('/api/settings'),

  // Student endpoints
  getStudentActivities: () => apiRequest<{ activities: SkpiActivity[] }>('/api/student/activities'),

  createStudentActivity: (formData: FormData) =>
    apiRequest<{ activity: SkpiActivity }>('/api/student/activities', {
      method: 'POST',
      body: formData,
    }),

  updateStudentActivity: (id: string, formData: FormData) =>
    apiRequest<{ activity: SkpiActivity }>(`/api/student/activities/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: formData,
    }),

  deleteStudentActivity: (id: string) =>
    apiRequest<{ success: boolean }>(`/api/student/activities/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  deleteStudentDocument: (docId: string) =>
    apiRequest<{ success: boolean }>(`/api/student/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    }),

  // Admin endpoints
  getAdminSummary: () => apiRequest<{ summary: AdminDashboardSummary }>('/api/admin/summary'),

  getStudents: (search = '') =>
    apiRequest<{ students: StudentRecord[] }>(`/api/admin/students?search=${encodeURIComponent(search)}`),

  createStudent: (payload: {
    nim: string;
    fullName: string;
    faculty: string;
    studyProgram: string;
    cohortYear: number;
    email?: string;
    pic: string;
  }) =>
    apiRequest<{ student: StudentRecord }>('/api/admin/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateStudent: (
    id: string,
    payload: {
      fullName: string;
      faculty: string;
      studyProgram: string;
      cohortYear: number;
      email?: string;
      isActive?: boolean;
      newPic?: string;
    }
  ) =>
    apiRequest<{ student: StudentRecord }>(`/api/admin/students/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteStudent: (id: string) =>
    apiRequest<{ success: boolean }>(`/api/admin/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getAdminStudentActivities: (studentId: string) =>
    apiRequest<{ activities: SkpiActivity[] }>(`/api/admin/students/${encodeURIComponent(studentId)}/activities`),

  getAdminActivities: (filters?: { status?: string; faculty?: string; studyProgram?: string; cohortYear?: string }) => {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.faculty && filters.faculty !== 'all') params.set('faculty', filters.faculty);
    if (filters?.studyProgram && filters.studyProgram !== 'all') params.set('studyProgram', filters.studyProgram);
    if (filters?.cohortYear && filters.cohortYear !== 'all') params.set('cohortYear', filters.cohortYear);
    return apiRequest<{ activities: SkpiActivity[] }>(`/api/admin/activities?${params.toString()}`);
  },

  verifyActivity: (
    id: string,
    payload: { newStatus: 'approved' | 'rejected' | 'revision_required'; awardedPoints: number; notes: string }
  ) =>
    apiRequest<{ activity: SkpiActivity }>(`/api/admin/activities/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createCategory: (payload: { code: string; name: string; description: string; sortOrder: number; isActive: boolean }) =>
    apiRequest<{ category: SkpiCategory }>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCategory: (id: string, payload: { code: string; name: string; description: string; sortOrder: number; isActive: boolean }) =>
    apiRequest<{ category: SkpiCategory }>(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteCategory: (id: string) =>
    apiRequest<{ success: boolean }>(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createPointRule: (payload: {
    categoryId: string;
    level: ActivityLevel;
    achievementType: string;
    basePoints: number;
    criteriaNotes: string;
    isActive: boolean;
  }) =>
    apiRequest<{ rule: SkpiPointRule }>('/api/admin/point-rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePointRule: (
    id: string,
    payload: {
      categoryId: string;
      level: ActivityLevel;
      achievementType: string;
      basePoints: number;
      criteriaNotes: string;
      isActive: boolean;
    }
  ) =>
    apiRequest<{ rule: SkpiPointRule }>(`/api/admin/point-rules/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deletePointRule: (id: string) =>
    apiRequest<{ success: boolean }>(`/api/admin/point-rules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateSettings: (settings: { key: string; value: string }[]) =>
    apiRequest<{ settings: SkpiSetting[] }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    }),

  saveFaviconUrl: (url: string) =>
    apiRequest<{ faviconUrl: string }>('/api/admin/favicon/url', {
      method: 'PUT',
      body: JSON.stringify({ url }),
    }),

  uploadFaviconFile: (formData: FormData) =>
    apiRequest<{ faviconUrl: string }>('/api/admin/favicon/upload', {
      method: 'POST',
      body: formData,
    }),

  resetFavicon: () =>
    apiRequest<{ faviconUrl: string }>('/api/admin/favicon/reset', {
      method: 'POST',
    }),
};

export const LEVEL_LABELS: Record<ActivityLevel, string> = {
  universitas: 'Universitas',
  regional: 'Regional',
  nasional: 'Nasional',
  internasional: 'Internasional',
};

export const STATUS_LABELS: Record<ActivityStatus, string> = {
  pending: 'Menunggu Verifikasi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  revision_required: 'Perlu Perbaikan',
};

export function formatDateId(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}
