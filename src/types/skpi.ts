export type UserRole = 'student' | 'admin';

export type ActivityLevel = 'universitas' | 'regional' | 'nasional' | 'internasional';

export type ActivityStatus = 'pending' | 'approved' | 'rejected' | 'revision_required';

export interface AuthUser {
  profileId: string;
  role: UserRole;
  identifier: string; // NIM or NIDN/NIP
  fullName: string;
  email: string | null;
  phone?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  updatedAt?: string;
  student?: StudentRecord;
  admin?: AdminRecord;
}

export interface StudentRecord {
  id: string;
  profile_id: string;
  nim: string;
  full_name: string;
  faculty: string;
  study_program: string;
  cohort_year: number;
  total_points: number;
  recovery_requested_at: string | null;
  recovery_note: string | null;
  email?: string | null;
  avatar_url?: string | null;
  is_active?: boolean;
  stats?: {
    total: number;
    approved: number;
    pending: number;
    rejected_or_revision: number;
  };
}

export interface AdminRecord {
  id: string;
  profile_id: string;
  nidn_nip: string;
  full_name: string;
  unit_name: string;
}

export interface SkpiCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  is_active: boolean;
  sort_order: number;
}

export interface SkpiPointRule {
  id: string;
  category_id: string;
  category_name?: string;
  level: ActivityLevel;
  achievement_type: string;
  base_points: number;
  criteria_notes: string;
  is_active: boolean;
}

export interface SkpiDocument {
  id: string;
  activity_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by: string;
  created_at: string;
}

export interface SkpiVerification {
  id: string;
  activity_id: string;
  admin_id: string;
  admin_name?: string;
  previous_status: ActivityStatus;
  new_status: ActivityStatus;
  points_assigned: number;
  notes: string;
  created_at: string;
}

export interface SkpiActivity {
  id: string;
  student_id: string;
  student_nim?: string;
  student_name?: string;
  student_faculty?: string;
  student_prodi?: string;
  student_cohort?: number;
  category_id: string;
  category_name?: string;
  title: string;
  organizer: string;
  activity_date: string;
  certificate_number: string;
  level: ActivityLevel;
  achievement_type: string;
  description: string;
  status: ActivityStatus;
  awarded_points: number;
  latest_admin_note: string;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
  documents?: SkpiDocument[];
  verifications?: SkpiVerification[];
}

export interface SkpiSetting {
  key: string;
  value: string;
  description: string;
  updated_at: string;
}

export interface AdminDashboardSummary {
  totalStudents: number;
  totalActivities: number;
  pendingActivities: number;
  approvedActivities: number;
  rejectedOrRevisionActivities: number;
  recoveryRequestsCount: number;
}

export interface SystemBootstrapStatus {
  needsAdminSetup: boolean;
  storageBackend: 'supabase' | 'sqlite';
  institutionName: string;
  minPointsTarget: number;
  faviconUrl: string;
}
