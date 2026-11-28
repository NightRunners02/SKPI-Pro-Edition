import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type {
  ActivityLevel,
  ActivityStatus,
  AdminDashboardSummary,
  AdminRecord,
  AuthUser,
  SkpiActivity,
  SkpiCategory,
  SkpiDocument,
  SkpiPointRule,
  SkpiSetting,
  SkpiVerification,
  StudentRecord,
  SystemBootstrapStatus,
} from '../src/types/skpi.js';
import { hashSecret, verifySecret } from './crypto.js';

const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads', 'skpi-documents');
const SQLITE_PATH = path.resolve(process.cwd(), 'skpi_umm.db');

function ensureUploadRoot(): void {
  if (!fs.existsSync(UPLOAD_ROOT)) {
    fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  }
}

export function resolveSafeUploadPath(relativePath: string): string {
  ensureUploadRoot();
  const safeRelative = relativePath.replace(/^[/\\]+/, '');
  const resolved = path.resolve(UPLOAD_ROOT, safeRelative);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Akses path berkas tidak valid.');
  }
  return resolved;
}

class SkpiRepository {
  private supabase: SupabaseClient | null = null;
  private sqlite: DatabaseSync | null = null;
  private storageBucket = 'skpi-documents';
  private supabaseSeeded = false;
  private configError: string | null = null;

  constructor() {
    const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
    const supabaseUrl = rawUrl ? rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '') : '';
    const supabaseAnonKey = (
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_KEY
    )?.trim();

    try {
      if (supabaseUrl && supabaseAnonKey) {
        this.supabase = createClient(supabaseUrl, supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
      } else if (process.env.VERCEL) {
        this.configError =
          'Variabel lingkungan SUPABASE_URL dan SUPABASE_ANON_KEY belum dikonfigurasi pada Vercel. Tambahkan keduanya di Project Settings > Environment Variables lalu lakukan Redeploy.';
      } else {
        ensureUploadRoot();
        const require = createRequire(import.meta.url);
        const sqliteModuleName = ['node', 'sqlite'].join(':');
        const { DatabaseSync: SqliteDatabaseSync } = require(sqliteModuleName) as typeof import('node:sqlite');
        this.sqlite = new SqliteDatabaseSync(SQLITE_PATH);
        this.initSqliteSchema();
        this.seedInitialCatalogIfEmpty();
      }
    } catch (err) {
      this.configError = err instanceof Error ? err.message : 'Gagal menginisialisasi koneksi database.';
    }
  }

  private assertReady(): void {
    if (this.configError) {
      throw new Error(this.configError);
    }
  }

  get mode(): 'supabase' | 'sqlite' {
    return this.supabase ? 'supabase' : 'sqlite';
  }

  private initSqliteSchema(): void {
    const db = this.sqlite!;
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(`
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        identifier TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
        full_name TEXT NOT NULL,
        email TEXT,
        phone TEXT,
        bio TEXT,
        avatar_url TEXT,
        avatar_storage_path TEXT,
        registered_via TEXT NOT NULL DEFAULT 'admin',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
        nim TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        faculty TEXT NOT NULL,
        study_program TEXT NOT NULL,
        cohort_year INTEGER NOT NULL,
        pic_hash TEXT NOT NULL,
        total_points INTEGER NOT NULL DEFAULT 0,
        recovery_requested_at TEXT,
        recovery_note TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admins (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
        nidn_nip TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        unit_name TEXT NOT NULL DEFAULT 'Biro Kemahasiswaan UMM',
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS skpi_categories (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS skpi_point_rules (
        id TEXT PRIMARY KEY,
        category_id TEXT NOT NULL REFERENCES skpi_categories(id) ON DELETE CASCADE,
        level TEXT NOT NULL CHECK (level IN ('universitas', 'regional', 'nasional', 'internasional')),
        achievement_type TEXT NOT NULL,
        base_points INTEGER NOT NULL CHECK (base_points >= 0),
        criteria_notes TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (category_id, level, achievement_type)
      );

      CREATE TABLE IF NOT EXISTS skpi_activities (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        category_id TEXT NOT NULL REFERENCES skpi_categories(id) ON DELETE RESTRICT,
        title TEXT NOT NULL,
        organizer TEXT NOT NULL,
        activity_date TEXT NOT NULL,
        certificate_number TEXT NOT NULL,
        level TEXT NOT NULL CHECK (level IN ('universitas', 'regional', 'nasional', 'internasional')),
        achievement_type TEXT NOT NULL DEFAULT 'Peserta / Anggota',
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revision_required')),
        awarded_points INTEGER NOT NULL DEFAULT 0,
        latest_admin_note TEXT NOT NULL DEFAULT '',
        verified_by TEXT REFERENCES admins(id) ON DELETE SET NULL,
        verified_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS skpi_documents (
        id TEXT PRIMARY KEY,
        activity_id TEXT NOT NULL REFERENCES skpi_activities(id) ON DELETE CASCADE,
        storage_path TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        uploaded_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS skpi_verifications (
        id TEXT PRIMARY KEY,
        activity_id TEXT NOT NULL REFERENCES skpi_activities(id) ON DELETE CASCADE,
        admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE RESTRICT,
        previous_status TEXT NOT NULL,
        new_status TEXT NOT NULL CHECK (new_status IN ('pending', 'approved', 'rejected', 'revision_required')),
        points_assigned INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS skpi_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        updated_by TEXT,
        updated_at TEXT NOT NULL
      );
    `);

    const cols = db.prepare('PRAGMA table_info(profiles)').all() as { name: string }[];
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has('phone')) db.exec('ALTER TABLE profiles ADD COLUMN phone TEXT;');
    if (!colNames.has('bio')) db.exec('ALTER TABLE profiles ADD COLUMN bio TEXT;');
    if (!colNames.has('avatar_url')) db.exec('ALTER TABLE profiles ADD COLUMN avatar_url TEXT;');
    if (!colNames.has('avatar_storage_path')) db.exec('ALTER TABLE profiles ADD COLUMN avatar_storage_path TEXT;');
    if (!colNames.has('registered_via')) db.exec("ALTER TABLE profiles ADD COLUMN registered_via TEXT NOT NULL DEFAULT 'admin';");
  }

  private seedInitialCatalogIfEmpty(): void {
    const db = this.sqlite!;
    const now = new Date().toISOString();

    const catCount = db.prepare('SELECT COUNT(*) as cnt FROM skpi_categories').get() as { cnt: number };
    if (catCount.cnt === 0) {
      const categories = [
        { code: 'ORG', name: 'Organisasi dan Kepemimpinan', desc: 'Kepengurusan organisasi kemahasiswaan, BEM, Himpunan, UKM, dan kepanitiaan resmi.', order: 1 },
        { code: 'PRS', name: 'Prestasi dan Penghargaan', desc: 'Juara kompetisi ilmiah, olahraga, seni, dan penghargaan tingkat universitas hingga internasional.', order: 2 },
        { code: 'SEM', name: 'Seminar dan Pelatihan', desc: 'Workshop, seminar akademik, pelatihan kepemimpinan, dan konferensi.', order: 3 },
        { code: 'PKM', name: 'Pengabdian kepada Masyarakat', desc: 'Program KKN tematik, bakti sosial, relawan bencana, dan pemberdayaan masyarakat.', order: 4 },
        { code: 'PNL', name: 'Penelitian dan Publikasi', desc: 'Publikasi jurnal ilmiah, prosiding seminar, HKI, dan asisten riset dosen.', order: 5 },
        { code: 'AKD', name: 'Kegiatan Akademik', desc: 'Asisten praktikum, pertukaran pelajar, student exchange, dan program MBKM.', order: 6 },
        { code: 'NAK', name: 'Kegiatan Nonakademik', desc: 'Partisipasi aktif minat bakat, olahraga, seni budaya, dan kegiatan sosial kampus.', order: 7 },
        { code: 'SRT', name: 'Sertifikasi Kompetensi', desc: 'Sertifikasi profesi BNSP, kompetensi keahlian bahasa asing, dan lisensi teknis.', order: 8 },
      ];

      const insertCat = db.prepare(`
        INSERT INTO skpi_categories (id, code, name, description, is_active, sort_order, created_at, updated_at)
        VALUES (?, ?, ?, ?, 1, ?, ?, ?)
      `);
      const insertRule = db.prepare(`
        INSERT INTO skpi_point_rules (id, category_id, level, achievement_type, base_points, criteria_notes, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      `);

      const levels: { level: ActivityLevel; mult: number }[] = [
        { level: 'universitas', mult: 10 },
        { level: 'regional', mult: 15 },
        { level: 'nasional', mult: 25 },
        { level: 'internasional', mult: 40 },
      ];

      for (const cat of categories) {
        const catId = crypto.randomUUID();
        insertCat.run(catId, cat.code, cat.name, cat.desc, cat.order, now, now);

        for (const lv of levels) {
          insertRule.run(
            crypto.randomUUID(),
            catId,
            lv.level,
            cat.code === 'PRS' ? 'Juara / Terbaik' : 'Ketua / Pemakalah / Pemegang Sertifikat',
            lv.mult + (cat.code === 'PRS' || cat.code === 'SRT' ? 10 : 5),
            `Aturan dasar ${cat.name} tingkat ${lv.level} untuk peran utama atau juara.`,
            now,
            now
          );
          insertRule.run(
            crypto.randomUUID(),
            catId,
            lv.level,
            'Peserta / Anggota',
            Math.max(5, Math.round(lv.mult * 0.6)),
            `Aturan dasar ${cat.name} tingkat ${lv.level} untuk peserta atau anggota aktif.`,
            now,
            now
          );
        }
      }
    }

    const insertSetting = db.prepare(`
      INSERT OR IGNORE INTO skpi_settings (key, value, description, updated_by, updated_at)
      VALUES (?, ?, ?, NULL, ?)
    `);
    insertSetting.run('institution_name', 'Universitas Muhammadiyah Malang', 'Nama perguruan tinggi penerbit SKPI', now);
    insertSetting.run('skpi_unit_name', 'Biro Kemahasiswaan dan Alumni (BKA) UMM', 'Unit verifikator resmi SKPI', now);
    insertSetting.run('min_points_target', '100', 'Target minimal poin SKPI kelulusan mahasiswa', now);
    insertSetting.run('academic_year', '2026/2027', 'Tahun akademik berjalan', now);
    insertSetting.run('favicon_url', '/favicon.svg', 'URL atau path favicon aplikasi SKPI UMM', now);
  }

  // ==================== BOOTSTRAP & SETTINGS ====================

  private async ensureSupabaseCatalogSeeded(): Promise<void> {
    if (!this.supabase || this.supabaseSeeded) return;
    const now = new Date().toISOString();

    const { count: catCount, error: catErr } = await this.supabase
      .from('skpi_categories')
      .select('*', { count: 'exact', head: true });
    if (catErr) throw new Error(catErr.message);

    if ((catCount ?? 0) === 0) {
      const categories = [
        { code: 'ORG', name: 'Organisasi dan Kepemimpinan', desc: 'Kepengurusan organisasi kemahasiswaan, BEM, Himpunan, UKM, dan kepanitiaan resmi.', order: 1 },
        { code: 'PRS', name: 'Prestasi dan Penghargaan', desc: 'Juara kompetisi ilmiah, olahraga, seni, dan penghargaan tingkat universitas hingga internasional.', order: 2 },
        { code: 'SEM', name: 'Seminar dan Pelatihan', desc: 'Workshop, seminar akademik, pelatihan kepemimpinan, dan konferensi.', order: 3 },
        { code: 'PKM', name: 'Pengabdian kepada Masyarakat', desc: 'Program KKN tematik, bakti sosial, relawan bencana, dan pemberdayaan masyarakat.', order: 4 },
        { code: 'PNL', name: 'Penelitian dan Publikasi', desc: 'Publikasi jurnal ilmiah, prosiding seminar, HKI, dan asisten riset dosen.', order: 5 },
        { code: 'AKD', name: 'Kegiatan Akademik', desc: 'Asisten praktikum, pertukaran pelajar, student exchange, dan program MBKM.', order: 6 },
        { code: 'NAK', name: 'Kegiatan Nonakademik', desc: 'Partisipasi aktif minat bakat, olahraga, seni budaya, dan kegiatan sosial kampus.', order: 7 },
        { code: 'SRT', name: 'Sertifikasi Kompetensi', desc: 'Sertifikasi profesi BNSP, kompetensi keahlian bahasa asing, dan lisensi teknis.', order: 8 },
      ];
      const levels: { level: ActivityLevel; mult: number }[] = [
        { level: 'universitas', mult: 10 },
        { level: 'regional', mult: 15 },
        { level: 'nasional', mult: 25 },
        { level: 'internasional', mult: 40 },
      ];

      for (const cat of categories) {
        const catId = crypto.randomUUID();
        const { error: insCatErr } = await this.supabase.from('skpi_categories').insert({
          id: catId,
          code: cat.code,
          name: cat.name,
          description: cat.desc,
          is_active: true,
          sort_order: cat.order,
          created_at: now,
          updated_at: now,
        });
        if (insCatErr) throw new Error(insCatErr.message);

        const rulesToInsert = levels.flatMap((lv) => [
          {
            id: crypto.randomUUID(),
            category_id: catId,
            level: lv.level,
            achievement_type: cat.code === 'PRS' ? 'Juara / Terbaik' : 'Ketua / Pemakalah / Pemegang Sertifikat',
            base_points: lv.mult + (cat.code === 'PRS' || cat.code === 'SRT' ? 10 : 5),
            criteria_notes: `Aturan dasar ${cat.name} tingkat ${lv.level} untuk peran utama atau juara.`,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
          {
            id: crypto.randomUUID(),
            category_id: catId,
            level: lv.level,
            achievement_type: 'Peserta / Anggota',
            base_points: Math.max(5, Math.round(lv.mult * 0.6)),
            criteria_notes: `Aturan dasar ${cat.name} tingkat ${lv.level} untuk peserta atau anggota aktif.`,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ]);
        const { error: insRuleErr } = await this.supabase.from('skpi_point_rules').insert(rulesToInsert);
        if (insRuleErr) throw new Error(insRuleErr.message);
      }
    }

    const { data: existingSettings, error: setErr } = await this.supabase
      .from('skpi_settings')
      .select('key');
    if (setErr) throw new Error(setErr.message);

    const existingKeys = new Set((existingSettings || []).map((s) => s.key));
    const defaults = [
      { key: 'institution_name', value: 'Universitas Muhammadiyah Malang', description: 'Nama perguruan tinggi penerbit SKPI', updated_at: now },
      { key: 'skpi_unit_name', value: 'Biro Kemahasiswaan dan Alumni (BKA) UMM', description: 'Unit verifikator resmi SKPI', updated_at: now },
      { key: 'min_points_target', value: '100', description: 'Target minimal poin SKPI kelulusan mahasiswa', updated_at: now },
      { key: 'academic_year', value: '2026/2027', description: 'Tahun akademik berjalan', updated_at: now },
      { key: 'favicon_url', value: '/favicon.svg', description: 'URL atau path favicon aplikasi SKPI UMM', updated_at: now },
    ].filter((row) => !existingKeys.has(row.key));

    if (defaults.length > 0) {
      const { error: insSetErr } = await this.supabase
        .from('skpi_settings')
        .upsert(defaults, { onConflict: 'key', ignoreDuplicates: true });
      if (insSetErr) throw new Error(insSetErr.message);
    }
    this.supabaseSeeded = true;
  }

  async getBootstrapStatus(): Promise<SystemBootstrapStatus> {
    this.assertReady();
    if (this.supabase) {
      await this.ensureSupabaseCatalogSeeded();
      const [adminsRes, settingsRes] = await Promise.all([
        this.supabase.from('admins').select('*', { count: 'exact', head: true }),
        this.supabase.from('skpi_settings').select('key, value'),
      ]);
      if (adminsRes.error) throw new Error(adminsRes.error.message);
      if (settingsRes.error) throw new Error(settingsRes.error.message);

      const map = new Map((settingsRes.data || []).map((s) => [s.key, s.value]));
      return {
        needsAdminSetup: (adminsRes.count ?? 0) === 0,
        storageBackend: 'supabase',
        institutionName: map.get('institution_name') || 'Universitas Muhammadiyah Malang',
        minPointsTarget: Number(map.get('min_points_target') || '100'),
        faviconUrl: map.get('favicon_url') || '/favicon.svg',
      };
    }

    const db = this.sqlite!;
    const row = db.prepare('SELECT COUNT(*) as cnt FROM admins').get() as { cnt: number };
    const settingsRows = db.prepare('SELECT key, value FROM skpi_settings').all() as { key: string; value: string }[];
    const map = new Map(settingsRows.map((s) => [s.key, s.value]));

    return {
      needsAdminSetup: row.cnt === 0,
      storageBackend: 'sqlite',
      institutionName: map.get('institution_name') || 'Universitas Muhammadiyah Malang',
      minPointsTarget: Number(map.get('min_points_target') || '100'),
      faviconUrl: map.get('favicon_url') || '/favicon.svg',
    };
  }

  async setupFirstAdmin(input: { nidnNip: string; fullName: string; unitName: string; password: string }): Promise<AuthUser> {
    const status = await this.getBootstrapStatus();
    if (!status.needsAdminSetup) {
      throw new Error('Akun administrator awal sudah terdaftar.');
    }

    const now = new Date().toISOString();
    const profileId = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    const passwordHash = hashSecret(input.password);

    if (this.supabase) {
      const { error: pErr } = await this.supabase.from('profiles').insert({
        id: profileId,
        identifier: input.nidnNip,
        role: 'admin',
        full_name: input.fullName,
        email: null,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
      if (pErr) throw new Error(pErr.message);

      const { error: aErr } = await this.supabase.from('admins').insert({
        id: adminId,
        profile_id: profileId,
        nidn_nip: input.nidnNip,
        full_name: input.fullName,
        unit_name: input.unitName,
        password_hash: passwordHash,
        created_at: now,
        updated_at: now,
      });
      if (aErr) throw new Error(aErr.message);
    } else {
      const db = this.sqlite!;
      db.exec('BEGIN');
      try {
        const countRow = db.prepare('SELECT COUNT(*) as cnt FROM admins').get() as { cnt: number };
        if (countRow.cnt > 0) throw new Error('Akun administrator awal sudah terdaftar.');

        db.prepare(`
          INSERT INTO profiles (id, identifier, role, full_name, email, is_active, created_at, updated_at)
          VALUES (?, ?, 'admin', ?, NULL, 1, ?, ?)
        `).run(profileId, input.nidnNip, input.fullName, now, now);

        db.prepare(`
          INSERT INTO admins (id, profile_id, nidn_nip, full_name, unit_name, password_hash, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(adminId, profileId, input.nidnNip, input.fullName, input.unitName, passwordHash, now, now);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }

    return (await this.getAuthUserByProfileId(profileId))!;
  }

  // ==================== AUTHENTICATION ====================

  async authenticateStudent(nim: string, pic: string): Promise<AuthUser | null> {
    this.assertReady();
    if (this.supabase) {
      const { data: student } = await this.supabase
        .from('students')
        .select('*, profiles!inner(*)')
        .eq('nim', nim)
        .maybeSingle();

      if (!student || !student.profiles || student.profiles.role !== 'student' || !student.profiles.is_active) {
        return null;
      }
      if (!verifySecret(pic, student.pic_hash)) return null;
      return this.getAuthUserByProfileId(student.profile_id);
    }

    const db = this.sqlite!;
    const row = db
      .prepare(`
        SELECT s.profile_id, s.pic_hash, p.role, p.is_active
        FROM students s
        JOIN profiles p ON p.id = s.profile_id
        WHERE s.nim = ?
      `)
      .get(nim) as { profile_id: string; pic_hash: string; role: string; is_active: number } | undefined;

    if (!row || row.role !== 'student' || row.is_active !== 1) return null;
    if (!verifySecret(pic, row.pic_hash)) return null;
    return this.getAuthUserByProfileId(row.profile_id);
  }

  async authenticateAdmin(nidnNip: string, password: string): Promise<AuthUser | null> {
    this.assertReady();
    if (this.supabase) {
      const { data: admin } = await this.supabase
        .from('admins')
        .select('*, profiles!inner(*)')
        .eq('nidn_nip', nidnNip)
        .maybeSingle();

      if (!admin || !admin.profiles || admin.profiles.role !== 'admin' || !admin.profiles.is_active) {
        return null;
      }
      if (!verifySecret(password, admin.password_hash)) {
        return null;
      }
      return this.getAuthUserByProfileId(admin.profile_id);
    }

    const db = this.sqlite!;
    const row = db
      .prepare(`
        SELECT a.profile_id, a.password_hash, p.role, p.is_active
        FROM admins a
        JOIN profiles p ON p.id = a.profile_id
        WHERE a.nidn_nip = ?
      `)
      .get(nidnNip) as { profile_id: string; password_hash: string; role: string; is_active: number } | undefined;

    if (!row || row.role !== 'admin' || row.is_active !== 1) return null;
    if (!verifySecret(password, row.password_hash)) return null;
    return this.getAuthUserByProfileId(row.profile_id);
  }

  async getAuthUserByProfileId(profileId: string): Promise<AuthUser | null> {
    this.assertReady();
    if (this.supabase) {
      const { data: profile } = await this.supabase
        .from('profiles')
        .select('*')
        .eq('id', profileId)
        .maybeSingle();
      if (!profile || !profile.is_active) return null;

      const baseFields = {
        profileId: profile.id as string,
        identifier: profile.identifier as string,
        fullName: profile.full_name as string,
        email: (profile.email ?? null) as string | null,
        phone: (profile.phone ?? null) as string | null,
        bio: (profile.bio ?? null) as string | null,
        avatarUrl: (profile.avatar_url ?? null) as string | null,
        updatedAt: (profile.updated_at ?? undefined) as string | undefined,
      };

      if (profile.role === 'student') {
        const student = await this.getStudentByProfileId(profileId);
        if (!student) return null;
        return {
          ...baseFields,
          role: 'student',
          student,
        };
      } else {
        const { data: admin } = await this.supabase
          .from('admins')
          .select('id, profile_id, nidn_nip, full_name, unit_name')
          .eq('profile_id', profileId)
          .maybeSingle();
        if (!admin) return null;
        return {
          ...baseFields,
          role: 'admin',
          admin: admin as AdminRecord,
        };
      }
    }

    const db = this.sqlite!;
    const profile = db
      .prepare('SELECT id, identifier, role, full_name, email, phone, bio, avatar_url, updated_at, is_active FROM profiles WHERE id = ?')
      .get(profileId) as
      | {
          id: string;
          identifier: string;
          role: 'student' | 'admin';
          full_name: string;
          email: string | null;
          phone: string | null;
          bio: string | null;
          avatar_url: string | null;
          updated_at: string;
          is_active: number;
        }
      | undefined;

    if (!profile || profile.is_active !== 1) return null;

    const baseFields = {
      profileId: profile.id,
      identifier: profile.identifier,
      fullName: profile.full_name,
      email: profile.email,
      phone: profile.phone,
      bio: profile.bio,
      avatarUrl: profile.avatar_url,
      updatedAt: profile.updated_at,
    };

    if (profile.role === 'student') {
      const student = await this.getStudentByProfileId(profileId);
      if (!student) return null;
      return {
        ...baseFields,
        role: 'student',
        student,
      };
    }

    const admin = db
      .prepare('SELECT id, profile_id, nidn_nip, full_name, unit_name FROM admins WHERE profile_id = ?')
      .get(profileId) as AdminRecord | undefined;
    if (!admin) return null;

    return {
      ...baseFields,
      role: 'admin',
      admin,
    };
  }

  watchSupabaseProfiles(onProfileChanged: (profileId: string) => void): void {
    if (!this.supabase) return;
    try {
      this.supabase
        .channel('skpi-profile-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload) => {
          const rec = (payload.new || payload.old) as { id?: string } | undefined;
          if (rec?.id) onProfileChanged(rec.id);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, (payload) => {
          const rec = (payload.new || payload.old) as { profile_id?: string } | undefined;
          if (rec?.profile_id) onProfileChanged(rec.profile_id);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'admins' }, (payload) => {
          const rec = (payload.new || payload.old) as { profile_id?: string } | undefined;
          if (rec?.profile_id) onProfileChanged(rec.profile_id);
        })
        .subscribe();
    } catch {
      // Realtime subscription optional; local event bus handles app-level updates
    }
  }

  async requestStudentPicRecovery(nim: string, note: string): Promise<{ found: boolean }> {
    this.assertReady();
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data: student } = await this.supabase.from('students').select('id').eq('nim', nim).maybeSingle();
      if (!student) return { found: false };
      await this.supabase
        .from('students')
        .update({ recovery_requested_at: now, recovery_note: note, updated_at: now })
        .eq('id', student.id);
      return { found: true };
    }

    const db = this.sqlite!;
    const existing = db.prepare('SELECT id FROM students WHERE nim = ?').get(nim) as { id: string } | undefined;
    if (!existing) return { found: false };
    db.prepare('UPDATE students SET recovery_requested_at = ?, recovery_note = ?, updated_at = ? WHERE id = ?').run(
      now,
      note,
      now,
      existing.id
    );
    return { found: true };
  }

  async changeAdminPassword(adminId: string, currentPassword: string, newPassword: string): Promise<void> {
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data: admin } = await this.supabase.from('admins').select('id, password_hash').eq('id', adminId).maybeSingle();
      if (!admin || !verifySecret(currentPassword, admin.password_hash)) {
        throw new Error('Password saat ini tidak sesuai.');
      }
      const { error } = await this.supabase
        .from('admins')
        .update({ password_hash: hashSecret(newPassword), updated_at: now })
        .eq('id', adminId);
      if (error) throw new Error(error.message);
      return;
    }

    const db = this.sqlite!;
    const admin = db.prepare('SELECT id, password_hash FROM admins WHERE id = ?').get(adminId) as
      | { id: string; password_hash: string }
      | undefined;
    if (!admin || !verifySecret(currentPassword, admin.password_hash)) {
      throw new Error('Password saat ini tidak sesuai.');
    }
    db.prepare('UPDATE admins SET password_hash = ?, updated_at = ? WHERE id = ?').run(hashSecret(newPassword), now, adminId);
  }

  async changeStudentPic(studentId: string, currentPic: string, newPic: string): Promise<void> {
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data: student } = await this.supabase.from('students').select('id, pic_hash').eq('id', studentId).maybeSingle();
      if (!student || !verifySecret(currentPic, student.pic_hash)) {
        throw new Error('PIC saat ini tidak sesuai.');
      }
      const { error } = await this.supabase
        .from('students')
        .update({
          pic_hash: hashSecret(newPic),
          recovery_requested_at: null,
          recovery_note: null,
          updated_at: now,
        })
        .eq('id', studentId);
      if (error) throw new Error(error.message);
      return;
    }

    const db = this.sqlite!;
    const student = db.prepare('SELECT id, pic_hash FROM students WHERE id = ?').get(studentId) as
      | { id: string; pic_hash: string }
      | undefined;
    if (!student || !verifySecret(currentPic, student.pic_hash)) {
      throw new Error('PIC saat ini tidak sesuai.');
    }
    db.prepare(
      'UPDATE students SET pic_hash = ?, recovery_requested_at = NULL, recovery_note = NULL, updated_at = ? WHERE id = ?'
    ).run(hashSecret(newPic), now, studentId);
  }

  private async updateSupabaseProfileExtended(
    profileId: string,
    fields: { fullName: string; email: string | null; phone: string | null; bio: string | null; avatarUrl?: string | null },
    now: string
  ): Promise<void> {
    if (!this.supabase) return;
    const extendedPayload: Record<string, unknown> = {
      full_name: fields.fullName,
      email: fields.email,
      phone: fields.phone,
      bio: fields.bio,
      updated_at: now,
    };
    if (fields.avatarUrl !== undefined) {
      extendedPayload.avatar_url = fields.avatarUrl;
      if (fields.avatarUrl === null) {
        extendedPayload.avatar_storage_path = null;
      }
    }

    const { error } = await this.supabase.from('profiles').update(extendedPayload).eq('id', profileId);
    if (error) {
      if (/column .* does not exist/i.test(error.message)) {
        const { error: fallbackErr } = await this.supabase
          .from('profiles')
          .update({ full_name: fields.fullName, email: fields.email, updated_at: now })
          .eq('id', profileId);
        if (fallbackErr) throw new Error(fallbackErr.message);
      } else {
        throw new Error(error.message);
      }
    }
  }

  async updateOwnStudentProfile(
    profileId: string,
    studentId: string,
    input: {
      fullName: string;
      email: string | null;
      phone: string | null;
      bio: string | null;
      avatarUrl?: string | null;
      faculty: string;
      studyProgram: string;
      cohortYear: number;
    }
  ): Promise<AuthUser> {
    const now = new Date().toISOString();
    if (this.supabase) {
      await this.updateSupabaseProfileExtended(profileId, input, now);

      const { error: sErr } = await this.supabase
        .from('students')
        .update({
          full_name: input.fullName,
          faculty: input.faculty,
          study_program: input.studyProgram,
          cohort_year: input.cohortYear,
          updated_at: now,
        })
        .eq('id', studentId)
        .eq('profile_id', profileId);
      if (sErr) throw new Error(sErr.message);

      return (await this.getAuthUserByProfileId(profileId))!;
    }

    const db = this.sqlite!;
    db.exec('BEGIN');
    try {
      if (input.avatarUrl !== undefined) {
        db.prepare(
          'UPDATE profiles SET full_name = ?, email = ?, phone = ?, bio = ?, avatar_url = ?, avatar_storage_path = CASE WHEN ? IS NULL THEN NULL ELSE avatar_storage_path END, updated_at = ? WHERE id = ?'
        ).run(input.fullName, input.email, input.phone, input.bio, input.avatarUrl, input.avatarUrl, now, profileId);
      } else {
        db.prepare('UPDATE profiles SET full_name = ?, email = ?, phone = ?, bio = ?, updated_at = ? WHERE id = ?').run(
          input.fullName,
          input.email,
          input.phone,
          input.bio,
          now,
          profileId
        );
      }
      db.prepare(
        'UPDATE students SET full_name = ?, faculty = ?, study_program = ?, cohort_year = ?, updated_at = ? WHERE id = ? AND profile_id = ?'
      ).run(input.fullName, input.faculty, input.studyProgram, input.cohortYear, now, studentId, profileId);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return (await this.getAuthUserByProfileId(profileId))!;
  }

  async updateOwnAdminProfile(
    profileId: string,
    adminId: string,
    input: { fullName: string; email: string | null; phone: string | null; bio: string | null; avatarUrl?: string | null; unitName: string }
  ): Promise<AuthUser> {
    const now = new Date().toISOString();
    if (this.supabase) {
      await this.updateSupabaseProfileExtended(profileId, input, now);

      const { error: aErr } = await this.supabase
        .from('admins')
        .update({ full_name: input.fullName, unit_name: input.unitName, updated_at: now })
        .eq('id', adminId)
        .eq('profile_id', profileId);
      if (aErr) throw new Error(aErr.message);

      return (await this.getAuthUserByProfileId(profileId))!;
    }

    const db = this.sqlite!;
    db.exec('BEGIN');
    try {
      if (input.avatarUrl !== undefined) {
        db.prepare(
          'UPDATE profiles SET full_name = ?, email = ?, phone = ?, bio = ?, avatar_url = ?, avatar_storage_path = CASE WHEN ? IS NULL THEN NULL ELSE avatar_storage_path END, updated_at = ? WHERE id = ?'
        ).run(input.fullName, input.email, input.phone, input.bio, input.avatarUrl, input.avatarUrl, now, profileId);
      } else {
        db.prepare('UPDATE profiles SET full_name = ?, email = ?, phone = ?, bio = ?, updated_at = ? WHERE id = ?').run(
          input.fullName,
          input.email,
          input.phone,
          input.bio,
          now,
          profileId
        );
      }
      db.prepare('UPDATE admins SET full_name = ?, unit_name = ?, updated_at = ? WHERE id = ? AND profile_id = ?').run(
        input.fullName,
        input.unitName,
        now,
        adminId,
        profileId
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return (await this.getAuthUserByProfileId(profileId))!;
  }

  async saveProfileAvatarUpload(profileId: string, input: { mimeType: string; buffer: Buffer }): Promise<AuthUser> {
    const extMap: Record<string, string> = {
      'image/png': '.png',
      'image/jpeg': '.jpg',
      'image/webp': '.webp',
    };
    const ext = extMap[input.mimeType];
    if (!ext) throw new Error('Foto profil harus berformat PNG, JPG, atau WEBP.');

    const storagePath = `avatars/${profileId}-${Date.now()}${ext}`;
    const publicUrl = `/api/public/avatar/${encodeURIComponent(profileId)}?v=${Date.now()}`;
    const now = new Date().toISOString();

    if (this.supabase) {
      const { data: prev } = await this.supabase.from('profiles').select('avatar_storage_path').eq('id', profileId).maybeSingle();
      const { error: upErr } = await this.supabase.storage
        .from(this.storageBucket)
        .upload(storagePath, input.buffer, { contentType: input.mimeType, upsert: true });
      if (upErr) throw new Error(`Gagal mengunggah foto profil: ${upErr.message}`);

      const { error: pErr } = await this.supabase
        .from('profiles')
        .update({ avatar_url: publicUrl, avatar_storage_path: storagePath, updated_at: now })
        .eq('id', profileId);
      if (pErr) {
        await this.supabase.storage.from(this.storageBucket).remove([storagePath]);
        if (/column .* does not exist/i.test(pErr.message)) {
          throw new Error('Silakan jalankan pembaruan SQL Supabase terlebih dahulu untuk menyimpan foto profil.');
        }
        throw new Error(pErr.message);
      }
      if (prev?.avatar_storage_path && prev.avatar_storage_path !== storagePath) {
        await this.supabase.storage.from(this.storageBucket).remove([prev.avatar_storage_path]);
      }
      return (await this.getAuthUserByProfileId(profileId))!;
    }

    const db = this.sqlite!;
    const prev = db.prepare('SELECT avatar_storage_path FROM profiles WHERE id = ?').get(profileId) as
      | { avatar_storage_path: string | null }
      | undefined;

    const fullPath = resolveSafeUploadPath(storagePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, input.buffer);

    db.prepare('UPDATE profiles SET avatar_url = ?, avatar_storage_path = ?, updated_at = ? WHERE id = ?').run(
      publicUrl,
      storagePath,
      now,
      profileId
    );

    if (prev?.avatar_storage_path && prev.avatar_storage_path !== storagePath) {
      try {
        const oldFull = resolveSafeUploadPath(prev.avatar_storage_path);
        if (fs.existsSync(oldFull)) fs.unlinkSync(oldFull);
      } catch {
        // ignore cleanup error
      }
    }
    return (await this.getAuthUserByProfileId(profileId))!;
  }

  async readProfileAvatarFile(profileId: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
    let storagePath: string | null = null;
    if (this.supabase) {
      const { data } = await this.supabase.from('profiles').select('avatar_storage_path').eq('id', profileId).maybeSingle();
      storagePath = (data?.avatar_storage_path as string | null) ?? null;
    } else {
      const row = this.sqlite!.prepare('SELECT avatar_storage_path FROM profiles WHERE id = ?').get(profileId) as
        | { avatar_storage_path: string | null }
        | undefined;
      storagePath = row?.avatar_storage_path ?? null;
    }
    if (!storagePath) return null;

    const ext = path.extname(storagePath).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    if (this.supabase) {
      const { data, error } = await this.supabase.storage.from(this.storageBucket).download(storagePath);
      if (error || !data) return null;
      return { buffer: Buffer.from(await data.arrayBuffer()), mimeType };
    }

    const fullPath = resolveSafeUploadPath(storagePath);
    if (!fs.existsSync(fullPath)) return null;
    return { buffer: fs.readFileSync(fullPath), mimeType };
  }

  async removeProfileAvatar(profileId: string): Promise<AuthUser> {
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data: prev } = await this.supabase.from('profiles').select('avatar_storage_path').eq('id', profileId).maybeSingle();
      if (prev?.avatar_storage_path) {
        await this.supabase.storage.from(this.storageBucket).remove([prev.avatar_storage_path]);
      }
      const { error } = await this.supabase
        .from('profiles')
        .update({ avatar_url: null, avatar_storage_path: null, updated_at: now })
        .eq('id', profileId);
      if (error && !/column .* does not exist/i.test(error.message)) {
        throw new Error(error.message);
      }
      return (await this.getAuthUserByProfileId(profileId))!;
    }

    const db = this.sqlite!;
    const prev = db.prepare('SELECT avatar_storage_path FROM profiles WHERE id = ?').get(profileId) as
      | { avatar_storage_path: string | null }
      | undefined;
    if (prev?.avatar_storage_path) {
      try {
        const oldFull = resolveSafeUploadPath(prev.avatar_storage_path);
        if (fs.existsSync(oldFull)) fs.unlinkSync(oldFull);
      } catch {
        // ignore cleanup error
      }
    }
    db.prepare('UPDATE profiles SET avatar_url = NULL, avatar_storage_path = NULL, updated_at = ? WHERE id = ?').run(now, profileId);
    return (await this.getAuthUserByProfileId(profileId))!;
  }

  // ==================== STUDENTS ====================

  private async getStudentStatsMap(studentIds?: string[]): Promise<Map<string, StudentRecord['stats']>> {
    const map = new Map<string, NonNullable<StudentRecord['stats']>>();
    if (this.supabase) {
      let query = this.supabase.from('skpi_activities').select('student_id, status');
      if (studentIds && studentIds.length > 0) {
        query = query.in('student_id', studentIds);
      }
      const { data } = await query;
      for (const row of data || []) {
        const cur = map.get(row.student_id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 };
        cur.total += 1;
        if (row.status === 'approved') cur.approved += 1;
        else if (row.status === 'pending') cur.pending += 1;
        else cur.rejected_or_revision += 1;
        map.set(row.student_id, cur);
      }
      return map;
    }

    const db = this.sqlite!;
    const rows = db.prepare('SELECT student_id, status, COUNT(*) as cnt FROM skpi_activities GROUP BY student_id, status').all() as {
      student_id: string;
      status: ActivityStatus;
      cnt: number;
    }[];
    for (const row of rows) {
      const cur = map.get(row.student_id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 };
      cur.total += row.cnt;
      if (row.status === 'approved') cur.approved += row.cnt;
      else if (row.status === 'pending') cur.pending += row.cnt;
      else cur.rejected_or_revision += row.cnt;
      map.set(row.student_id, cur);
    }
    return map;
  }

  async getStudentByProfileId(profileId: string): Promise<StudentRecord | null> {
    if (this.supabase) {
      const { data } = await this.supabase
        .from('students')
        .select('id, profile_id, nim, full_name, faculty, study_program, cohort_year, total_points, recovery_requested_at, recovery_note, profiles(email, is_active, avatar_url)')
        .eq('profile_id', profileId)
        .maybeSingle();
      if (!data) return null;
      const statsMap = await this.getStudentStatsMap([data.id]);
      const prof = (data as unknown as { profiles?: { email?: string | null; is_active?: boolean; avatar_url?: string | null } }).profiles;
      return {
        id: data.id,
        profile_id: data.profile_id,
        nim: data.nim,
        full_name: data.full_name,
        faculty: data.faculty,
        study_program: data.study_program,
        cohort_year: data.cohort_year,
        total_points: data.total_points,
        recovery_requested_at: data.recovery_requested_at,
        recovery_note: data.recovery_note,
        email: prof?.email ?? null,
        avatar_url: prof?.avatar_url ?? null,
        is_active: prof?.is_active ?? true,
        stats: statsMap.get(data.id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 },
      };
    }

    const db = this.sqlite!;
    const row = db
      .prepare(`
        SELECT s.id, s.profile_id, s.nim, s.full_name, s.faculty, s.study_program, s.cohort_year,
               s.total_points, s.recovery_requested_at, s.recovery_note, p.email, p.is_active, p.avatar_url
        FROM students s
        JOIN profiles p ON p.id = s.profile_id
        WHERE s.profile_id = ?
      `)
      .get(profileId) as
      | (Omit<StudentRecord, 'is_active' | 'stats'> & { is_active: number })
      | undefined;
    if (!row) return null;
    const statsMap = await this.getStudentStatsMap([row.id]);
    return {
      ...row,
      is_active: row.is_active === 1,
      stats: statsMap.get(row.id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 },
    };
  }

  async listStudents(search?: string): Promise<StudentRecord[]> {
    const statsMap = await this.getStudentStatsMap();

    if (this.supabase) {
      let query = this.supabase
        .from('students')
        .select('id, profile_id, nim, full_name, faculty, study_program, cohort_year, total_points, recovery_requested_at, recovery_note, profiles(email, is_active, avatar_url)')
        .order('nim', { ascending: true });
      if (search?.trim()) {
        const s = search.trim().replace(/[,()]/g, '');
        if (s) {
          query = query.or(`nim.ilike.%${s}%,full_name.ilike.%${s}%,study_program.ilike.%${s}%`);
        }
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((row) => {
        const prof = (row as unknown as { profiles?: { email?: string | null; is_active?: boolean; avatar_url?: string | null } }).profiles;
        return {
          id: row.id,
          profile_id: row.profile_id,
          nim: row.nim,
          full_name: row.full_name,
          faculty: row.faculty,
          study_program: row.study_program,
          cohort_year: row.cohort_year,
          total_points: row.total_points,
          recovery_requested_at: row.recovery_requested_at,
          recovery_note: row.recovery_note,
          email: prof?.email ?? null,
          avatar_url: prof?.avatar_url ?? null,
          is_active: prof?.is_active ?? true,
          stats: statsMap.get(row.id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 },
        };
      });
    }

    const db = this.sqlite!;
    const rows = search?.trim()
      ? (db
          .prepare(`
            SELECT s.id, s.profile_id, s.nim, s.full_name, s.faculty, s.study_program, s.cohort_year,
                   s.total_points, s.recovery_requested_at, s.recovery_note, p.email, p.is_active, p.avatar_url
            FROM students s
            JOIN profiles p ON p.id = s.profile_id
            WHERE s.nim LIKE ? OR s.full_name LIKE ? OR s.study_program LIKE ? OR s.faculty LIKE ?
            ORDER BY s.nim ASC
          `)
          .all(`%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`) as (Omit<
          StudentRecord,
          'is_active' | 'stats'
        > & { is_active: number })[])
      : (db
          .prepare(`
            SELECT s.id, s.profile_id, s.nim, s.full_name, s.faculty, s.study_program, s.cohort_year,
                   s.total_points, s.recovery_requested_at, s.recovery_note, p.email, p.is_active, p.avatar_url
            FROM students s
            JOIN profiles p ON p.id = s.profile_id
            ORDER BY s.nim ASC
          `)
          .all() as (Omit<StudentRecord, 'is_active' | 'stats'> & { is_active: number })[]);

    return rows.map((r) => ({
      ...r,
      is_active: r.is_active === 1,
      stats: statsMap.get(r.id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 },
    }));
  }

  async createStudent(input: {
    nim: string;
    fullName: string;
    faculty: string;
    studyProgram: string;
    cohortYear: number;
    email?: string;
    pic: string;
  }): Promise<StudentRecord> {
    const now = new Date().toISOString();
    const profileId = crypto.randomUUID();
    const studentId = crypto.randomUUID();
    const picHash = hashSecret(input.pic);

    if (this.supabase) {
      const { error: pErr } = await this.supabase.from('profiles').insert({
        id: profileId,
        identifier: input.nim,
        role: 'student',
        full_name: input.fullName,
        email: input.email || null,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
      if (pErr) throw new Error(pErr.message);

      const { error: sErr } = await this.supabase.from('students').insert({
        id: studentId,
        profile_id: profileId,
        nim: input.nim,
        full_name: input.fullName,
        faculty: input.faculty,
        study_program: input.studyProgram,
        cohort_year: input.cohortYear,
        pic_hash: picHash,
        total_points: 0,
        created_at: now,
        updated_at: now,
      });
      if (sErr) throw new Error(sErr.message);
      return (await this.getStudentByProfileId(profileId))!;
    }

    const db = this.sqlite!;
    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO profiles (id, identifier, role, full_name, email, is_active, created_at, updated_at)
        VALUES (?, ?, 'student', ?, ?, 1, ?, ?)
      `).run(profileId, input.nim, input.fullName, input.email || null, now, now);

      db.prepare(`
        INSERT INTO students (id, profile_id, nim, full_name, faculty, study_program, cohort_year, pic_hash, total_points, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `).run(studentId, profileId, input.nim, input.fullName, input.faculty, input.studyProgram, input.cohortYear, picHash, now, now);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return (await this.getStudentByProfileId(profileId))!;
  }

  async registerStudentSelf(input: {
    nim: string;
    fullName: string;
    faculty: string;
    studyProgram: string;
    cohortYear: number;
    email?: string;
    pic: string;
  }): Promise<AuthUser> {
    this.assertReady();
    const cleanNim = input.nim.trim();
    const cleanEmail = input.email?.trim() || null;
    const now = new Date().toISOString();
    const picHash = hashSecret(input.pic);

    if (this.supabase) {
      const [{ data: existingProfile }, { data: existingStudent }] = await Promise.all([
        this.supabase.from('profiles').select('id').ilike('identifier', cleanNim).maybeSingle(),
        this.supabase.from('students').select('id').ilike('nim', cleanNim).maybeSingle(),
      ]);
      if (existingProfile || existingStudent) {
        throw new Error('NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda, atau gunakan fitur Lupa PIC.');
      }

      const profileId = crypto.randomUUID();
      const studentId = crypto.randomUUID();

      const { error: pErr } = await this.supabase.from('profiles').insert({
        id: profileId,
        identifier: cleanNim,
        role: 'student',
        full_name: input.fullName,
        email: cleanEmail,
        registered_via: 'self_register',
        is_active: true,
        created_at: now,
        updated_at: now,
      });

      if (pErr) {
        if (/column .*registered_via.* does not exist/i.test(pErr.message)) {
          const { error: fallbackErr } = await this.supabase.from('profiles').insert({
            id: profileId,
            identifier: cleanNim,
            role: 'student',
            full_name: input.fullName,
            email: cleanEmail,
            is_active: true,
            created_at: now,
            updated_at: now,
          });
          if (fallbackErr) {
            if (/duplicate key/i.test(fallbackErr.message)) {
              throw new Error('NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda.');
            }
            throw new Error(fallbackErr.message);
          }
        } else if (/duplicate key/i.test(pErr.message)) {
          throw new Error('NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda.');
        } else {
          throw new Error(pErr.message);
        }
      }

      const { error: sErr } = await this.supabase.from('students').insert({
        id: studentId,
        profile_id: profileId,
        nim: cleanNim,
        full_name: input.fullName,
        faculty: input.faculty,
        study_program: input.studyProgram,
        cohort_year: input.cohortYear,
        pic_hash: picHash,
        total_points: 0,
        created_at: now,
        updated_at: now,
      });

      if (sErr) {
        await this.supabase.from('profiles').delete().eq('id', profileId);
        if (/duplicate key/i.test(sErr.message)) {
          throw new Error('NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda.');
        }
        throw new Error(sErr.message);
      }

      return (await this.getAuthUserByProfileId(profileId))!;
    }

    const db = this.sqlite!;
    const dup = db
      .prepare('SELECT id FROM profiles WHERE LOWER(identifier) = LOWER(?) UNION SELECT id FROM students WHERE LOWER(nim) = LOWER(?)')
      .get(cleanNim, cleanNim) as { id: string } | undefined;
    if (dup) {
      throw new Error('NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda, atau gunakan fitur Lupa PIC.');
    }

    const profileId = crypto.randomUUID();
    const studentId = crypto.randomUUID();
    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO profiles (id, identifier, role, full_name, email, registered_via, is_active, created_at, updated_at)
        VALUES (?, ?, 'student', ?, ?, 'self_register', 1, ?, ?)
      `).run(profileId, cleanNim, input.fullName, cleanEmail, now, now);

      db.prepare(`
        INSERT INTO students (id, profile_id, nim, full_name, faculty, study_program, cohort_year, pic_hash, total_points, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `).run(studentId, profileId, cleanNim, input.fullName, input.faculty, input.studyProgram, input.cohortYear, picHash, now, now);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return (await this.getAuthUserByProfileId(profileId))!;
  }

  async updateStudent(
    studentId: string,
    input: { fullName: string; faculty: string; studyProgram: string; cohortYear: number; email?: string; isActive?: boolean; newPic?: string }
  ): Promise<StudentRecord> {
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data: st } = await this.supabase.from('students').select('profile_id').eq('id', studentId).single();
      if (!st) throw new Error('Mahasiswa tidak ditemukan.');

      await this.supabase
        .from('profiles')
        .update({
          full_name: input.fullName,
          email: input.email ?? null,
          is_active: input.isActive ?? true,
          updated_at: now,
        })
        .eq('id', st.profile_id);

      const updatePayload: Record<string, unknown> = {
        full_name: input.fullName,
        faculty: input.faculty,
        study_program: input.studyProgram,
        cohort_year: input.cohortYear,
        updated_at: now,
      };
      if (input.newPic?.trim()) {
        updatePayload.pic_hash = hashSecret(input.newPic.trim());
        updatePayload.recovery_requested_at = null;
        updatePayload.recovery_note = null;
      }
      await this.supabase.from('students').update(updatePayload).eq('id', studentId);
      return (await this.getStudentByProfileId(st.profile_id))!;
    }

    const db = this.sqlite!;
    const st = db.prepare('SELECT profile_id FROM students WHERE id = ?').get(studentId) as { profile_id: string } | undefined;
    if (!st) throw new Error('Mahasiswa tidak ditemukan.');

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE profiles SET full_name = ?, email = ?, is_active = ?, updated_at = ? WHERE id = ?').run(
        input.fullName,
        input.email ?? null,
        input.isActive === false ? 0 : 1,
        now,
        st.profile_id
      );

      if (input.newPic?.trim()) {
        db.prepare(`
          UPDATE students
          SET full_name = ?, faculty = ?, study_program = ?, cohort_year = ?, pic_hash = ?,
              recovery_requested_at = NULL, recovery_note = NULL, updated_at = ?
          WHERE id = ?
        `).run(input.fullName, input.faculty, input.studyProgram, input.cohortYear, hashSecret(input.newPic.trim()), now, studentId);
      } else {
        db.prepare(`
          UPDATE students
          SET full_name = ?, faculty = ?, study_program = ?, cohort_year = ?, updated_at = ?
          WHERE id = ?
        `).run(input.fullName, input.faculty, input.studyProgram, input.cohortYear, now, studentId);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return (await this.getStudentByProfileId(st.profile_id))!;
  }

  async deleteStudent(studentId: string): Promise<void> {
    if (this.supabase) {
      const { data: st } = await this.supabase.from('students').select('profile_id').eq('id', studentId).maybeSingle();
      if (!st) throw new Error('Mahasiswa tidak ditemukan.');
      await this.supabase.from('profiles').delete().eq('id', st.profile_id);
      return;
    }

    const db = this.sqlite!;
    const st = db.prepare('SELECT profile_id FROM students WHERE id = ?').get(studentId) as { profile_id: string } | undefined;
    if (!st) throw new Error('Mahasiswa tidak ditemukan.');
    db.prepare('DELETE FROM profiles WHERE id = ?').run(st.profile_id);
  }

  // ==================== CATEGORIES ====================

  async listCategories(onlyActive = false): Promise<SkpiCategory[]> {
    if (this.supabase) {
      let q = this.supabase.from('skpi_categories').select('*').order('sort_order', { ascending: true });
      if (onlyActive) q = q.eq('is_active', true);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data || []) as SkpiCategory[];
    }
    const db = this.sqlite!;
    const rows = onlyActive
      ? (db.prepare('SELECT * FROM skpi_categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC').all() as (Omit<SkpiCategory, 'is_active'> & { is_active: number })[])
      : (db.prepare('SELECT * FROM skpi_categories ORDER BY sort_order ASC, name ASC').all() as (Omit<SkpiCategory, 'is_active'> & { is_active: number })[]);
    return rows.map((r) => ({ ...r, is_active: r.is_active === 1 }));
  }

  async createCategory(input: { code: string; name: string; description: string; sortOrder: number; isActive: boolean }): Promise<SkpiCategory> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('skpi_categories')
        .insert({
          id,
          code: input.code.toUpperCase(),
          name: input.name,
          description: input.description,
          sort_order: input.sortOrder,
          is_active: input.isActive,
          created_at: now,
          updated_at: now,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as SkpiCategory;
    }

    const db = this.sqlite!;
    db.prepare(`
      INSERT INTO skpi_categories (id, code, name, description, is_active, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.code.toUpperCase(), input.name, input.description, input.isActive ? 1 : 0, input.sortOrder, now, now);
    const row = db.prepare('SELECT * FROM skpi_categories WHERE id = ?').get(id) as Omit<SkpiCategory, 'is_active'> & { is_active: number };
    return { ...row, is_active: row.is_active === 1 };
  }

  async updateCategory(
    id: string,
    input: { code: string; name: string; description: string; sortOrder: number; isActive: boolean }
  ): Promise<SkpiCategory> {
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('skpi_categories')
        .update({
          code: input.code.toUpperCase(),
          name: input.name,
          description: input.description,
          sort_order: input.sortOrder,
          is_active: input.isActive,
          updated_at: now,
        })
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as SkpiCategory;
    }

    const db = this.sqlite!;
    db.prepare(`
      UPDATE skpi_categories
      SET code = ?, name = ?, description = ?, is_active = ?, sort_order = ?, updated_at = ?
      WHERE id = ?
    `).run(input.code.toUpperCase(), input.name, input.description, input.isActive ? 1 : 0, input.sortOrder, now, id);
    const row = db.prepare('SELECT * FROM skpi_categories WHERE id = ?').get(id) as Omit<SkpiCategory, 'is_active'> & { is_active: number };
    return { ...row, is_active: row.is_active === 1 };
  }

  async deleteCategory(id: string): Promise<void> {
    if (this.supabase) {
      const { count } = await this.supabase.from('skpi_activities').select('*', { count: 'exact', head: true }).eq('category_id', id);
      if ((count ?? 0) > 0) throw new Error('Kategori sedang digunakan pada aktivitas mahasiswa. Nonaktifkan kategori sebagai gantinya.');
      const { error } = await this.supabase.from('skpi_categories').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }

    const db = this.sqlite!;
    const used = db.prepare('SELECT COUNT(*) as cnt FROM skpi_activities WHERE category_id = ?').get(id) as { cnt: number };
    if (used.cnt > 0) throw new Error('Kategori sedang digunakan pada aktivitas mahasiswa. Nonaktifkan kategori sebagai gantinya.');
    db.prepare('DELETE FROM skpi_categories WHERE id = ?').run(id);
  }

  // ==================== POINT RULES ====================

  async listPointRules(): Promise<SkpiPointRule[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('skpi_point_rules')
        .select('*, skpi_categories(name)')
        .order('level', { ascending: true });
      if (error) throw new Error(error.message);
      return (data || []).map((r) => ({
        ...r,
        category_name: (r as unknown as { skpi_categories?: { name?: string } }).skpi_categories?.name || '',
      })) as SkpiPointRule[];
    }

    const db = this.sqlite!;
    const rows = db
      .prepare(`
        SELECT r.*, c.name as category_name
        FROM skpi_point_rules r
        JOIN skpi_categories c ON c.id = r.category_id
        ORDER BY c.sort_order ASC, r.level ASC, r.base_points DESC
      `)
      .all() as (Omit<SkpiPointRule, 'is_active'> & { is_active: number })[];
    return rows.map((r) => ({ ...r, is_active: r.is_active === 1 }));
  }

  async createPointRule(input: {
    categoryId: string;
    level: ActivityLevel;
    achievementType: string;
    basePoints: number;
    criteriaNotes: string;
    isActive: boolean;
  }): Promise<SkpiPointRule> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('skpi_point_rules')
        .insert({
          id,
          category_id: input.categoryId,
          level: input.level,
          achievement_type: input.achievementType,
          base_points: input.basePoints,
          criteria_notes: input.criteriaNotes,
          is_active: input.isActive,
          created_at: now,
          updated_at: now,
        })
        .select('*, skpi_categories(name)')
        .single();
      if (error) throw new Error(error.message);
      return {
        ...data,
        category_name: (data as unknown as { skpi_categories?: { name?: string } }).skpi_categories?.name || '',
      } as SkpiPointRule;
    }

    const db = this.sqlite!;
    db.prepare(`
      INSERT INTO skpi_point_rules (id, category_id, level, achievement_type, base_points, criteria_notes, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.categoryId, input.level, input.achievementType, input.basePoints, input.criteriaNotes, input.isActive ? 1 : 0, now, now);
    const row = db
      .prepare('SELECT r.*, c.name as category_name FROM skpi_point_rules r JOIN skpi_categories c ON c.id = r.category_id WHERE r.id = ?')
      .get(id) as Omit<SkpiPointRule, 'is_active'> & { is_active: number };
    return { ...row, is_active: row.is_active === 1 };
  }

  async updatePointRule(
    id: string,
    input: {
      categoryId: string;
      level: ActivityLevel;
      achievementType: string;
      basePoints: number;
      criteriaNotes: string;
      isActive: boolean;
    }
  ): Promise<SkpiPointRule> {
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('skpi_point_rules')
        .update({
          category_id: input.categoryId,
          level: input.level,
          achievement_type: input.achievementType,
          base_points: input.basePoints,
          criteria_notes: input.criteriaNotes,
          is_active: input.isActive,
          updated_at: now,
        })
        .eq('id', id)
        .select('*, skpi_categories(name)')
        .single();
      if (error) throw new Error(error.message);
      return {
        ...data,
        category_name: (data as unknown as { skpi_categories?: { name?: string } }).skpi_categories?.name || '',
      } as SkpiPointRule;
    }

    const db = this.sqlite!;
    db.prepare(`
      UPDATE skpi_point_rules
      SET category_id = ?, level = ?, achievement_type = ?, base_points = ?, criteria_notes = ?, is_active = ?, updated_at = ?
      WHERE id = ?
    `).run(input.categoryId, input.level, input.achievementType, input.basePoints, input.criteriaNotes, input.isActive ? 1 : 0, now, id);
    const row = db
      .prepare('SELECT r.*, c.name as category_name FROM skpi_point_rules r JOIN skpi_categories c ON c.id = r.category_id WHERE r.id = ?')
      .get(id) as Omit<SkpiPointRule, 'is_active'> & { is_active: number };
    return { ...row, is_active: row.is_active === 1 };
  }

  async deletePointRule(id: string): Promise<void> {
    if (this.supabase) {
      const { error } = await this.supabase.from('skpi_point_rules').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    this.sqlite!.prepare('DELETE FROM skpi_point_rules WHERE id = ?').run(id);
  }

  // ==================== ACTIVITIES & DOCUMENTS ====================

  async listActivities(filters?: { studentId?: string; status?: string; faculty?: string; studyProgram?: string; cohortYear?: number }): Promise<SkpiActivity[]> {
    if (this.supabase) {
      let query = this.supabase
        .from('skpi_activities')
        .select(`
          *,
          students!inner(nim, full_name, faculty, study_program, cohort_year),
          skpi_categories!inner(name),
          skpi_documents(*),
          skpi_verifications(*, admins(full_name))
        `)
        .order('created_at', { ascending: false });

      if (filters?.studentId) query = query.eq('student_id', filters.studentId);
      if (filters?.status) query = query.eq('status', filters.status);
      if (filters?.faculty) query = query.eq('students.faculty', filters.faculty);
      if (filters?.studyProgram) query = query.eq('students.study_program', filters.studyProgram);
      if (filters?.cohortYear) query = query.eq('students.cohort_year', filters.cohortYear);

      const { data, error } = await query;
      if (error) throw new Error(error.message);

      return (data || []).map((row) => {
        const st = (row as unknown as { students?: { nim: string; full_name: string; faculty: string; study_program: string; cohort_year: number } }).students;
        const cat = (row as unknown as { skpi_categories?: { name: string } }).skpi_categories;
        const docs = (row as unknown as { skpi_documents?: SkpiDocument[] }).skpi_documents || [];
        const vers = ((row as unknown as { skpi_verifications?: (SkpiVerification & { admins?: { full_name: string } })[] }).skpi_verifications || []).map((v) => ({
          ...v,
          admin_name: v.admins?.full_name || 'Admin SKPI',
        }));

        return {
          ...(row as SkpiActivity),
          student_nim: st?.nim,
          student_name: st?.full_name,
          student_faculty: st?.faculty,
          student_prodi: st?.study_program,
          student_cohort: st?.cohort_year,
          category_name: cat?.name,
          documents: docs,
          verifications: vers.sort((a, b) => b.created_at.localeCompare(a.created_at)),
        };
      });
    }

    const db = this.sqlite!;
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (filters?.studentId) {
      clauses.push('a.student_id = ?');
      params.push(filters.studentId);
    }
    if (filters?.status) {
      clauses.push('a.status = ?');
      params.push(filters.status);
    }
    if (filters?.faculty) {
      clauses.push('s.faculty = ?');
      params.push(filters.faculty);
    }
    if (filters?.studyProgram) {
      clauses.push('s.study_program = ?');
      params.push(filters.studyProgram);
    }
    if (filters?.cohortYear) {
      clauses.push('s.cohort_year = ?');
      params.push(filters.cohortYear);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const activities = db
      .prepare(`
        SELECT a.*, s.nim as student_nim, s.full_name as student_name, s.faculty as student_faculty,
               s.study_program as student_prodi, s.cohort_year as student_cohort, c.name as category_name
        FROM skpi_activities a
        JOIN students s ON s.id = a.student_id
        JOIN skpi_categories c ON c.id = a.category_id
        ${whereSql}
        ORDER BY a.created_at DESC
      `)
      .all(...params) as unknown as SkpiActivity[];

    if (activities.length === 0) return [];

    const docs = db.prepare('SELECT * FROM skpi_documents ORDER BY created_at DESC').all() as unknown as SkpiDocument[];
    const vers = db
      .prepare(`
        SELECT v.*, ad.full_name as admin_name
        FROM skpi_verifications v
        LEFT JOIN admins ad ON ad.id = v.admin_id
        ORDER BY v.created_at DESC
      `)
      .all() as unknown as SkpiVerification[];

    const docsMap = new Map<string, SkpiDocument[]>();
    for (const d of docs) {
      const list = docsMap.get(d.activity_id) ?? [];
      list.push(d);
      docsMap.set(d.activity_id, list);
    }
    const versMap = new Map<string, SkpiVerification[]>();
    for (const v of vers) {
      const list = versMap.get(v.activity_id) ?? [];
      list.push(v);
      versMap.set(v.activity_id, list);
    }

    return activities.map((a) => ({
      ...a,
      documents: docsMap.get(a.id) ?? [],
      verifications: versMap.get(a.id) ?? [],
    }));
  }

  async getActivityById(activityId: string): Promise<SkpiActivity | null> {
    const all = await this.listActivities();
    return all.find((a) => a.id === activityId) ?? null;
  }

  async createActivity(input: {
    studentId: string;
    categoryId: string;
    title: string;
    organizer: string;
    activityDate: string;
    certificateNumber: string;
    level: ActivityLevel;
    achievementType: string;
    description: string;
  }): Promise<SkpiActivity> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    if (this.supabase) {
      const { error } = await this.supabase.from('skpi_activities').insert({
        id,
        student_id: input.studentId,
        category_id: input.categoryId,
        title: input.title,
        organizer: input.organizer,
        activity_date: input.activityDate,
        certificate_number: input.certificateNumber,
        level: input.level,
        achievement_type: input.achievementType,
        description: input.description,
        status: 'pending',
        awarded_points: 0,
        latest_admin_note: '',
        created_at: now,
        updated_at: now,
      });
      if (error) throw new Error(error.message);
      return (await this.getActivityById(id))!;
    }

    const db = this.sqlite!;
    db.prepare(`
      INSERT INTO skpi_activities (
        id, student_id, category_id, title, organizer, activity_date, certificate_number,
        level, achievement_type, description, status, awarded_points, latest_admin_note, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, '', ?, ?)
    `).run(
      id,
      input.studentId,
      input.categoryId,
      input.title,
      input.organizer,
      input.activityDate,
      input.certificateNumber,
      input.level,
      input.achievementType,
      input.description,
      now,
      now
    );

    return (await this.getActivityById(id))!;
  }

  async updateStudentActivity(
    activityId: string,
    studentId: string,
    input: {
      categoryId: string;
      title: string;
      organizer: string;
      activityDate: string;
      certificateNumber: string;
      level: ActivityLevel;
      achievementType: string;
      description: string;
    }
  ): Promise<SkpiActivity> {
    const existing = await this.getActivityById(activityId);
    if (!existing || existing.student_id !== studentId) {
      throw new Error('Aktivitas tidak ditemukan.');
    }
    if (existing.status !== 'pending' && existing.status !== 'revision_required') {
      throw new Error('Aktivitas yang sudah diverifikasi tidak dapat diubah.');
    }

    const now = new Date().toISOString();
    if (this.supabase) {
      const { error } = await this.supabase
        .from('skpi_activities')
        .update({
          category_id: input.categoryId,
          title: input.title,
          organizer: input.organizer,
          activity_date: input.activityDate,
          certificate_number: input.certificateNumber,
          level: input.level,
          achievement_type: input.achievementType,
          description: input.description,
          status: 'pending',
          awarded_points: 0,
          updated_at: now,
        })
        .eq('id', activityId)
        .eq('student_id', studentId);
      if (error) throw new Error(error.message);
      return (await this.getActivityById(activityId))!;
    }

    const db = this.sqlite!;
    db.prepare(`
      UPDATE skpi_activities
      SET category_id = ?, title = ?, organizer = ?, activity_date = ?, certificate_number = ?,
          level = ?, achievement_type = ?, description = ?, status = 'pending', awarded_points = 0, updated_at = ?
      WHERE id = ? AND student_id = ?
    `).run(
      input.categoryId,
      input.title,
      input.organizer,
      input.activityDate,
      input.certificateNumber,
      input.level,
      input.achievementType,
      input.description,
      now,
      activityId,
      studentId
    );
    return (await this.getActivityById(activityId))!;
  }

  async deleteStudentActivity(activityId: string, studentId: string): Promise<void> {
    const existing = await this.getActivityById(activityId);
    if (!existing || existing.student_id !== studentId) {
      throw new Error('Aktivitas tidak ditemukan.');
    }
    if (existing.status !== 'pending' && existing.status !== 'revision_required') {
      throw new Error('Hanya aktivitas berstatus Menunggu atau Perlu Perbaikan yang dapat dihapus.');
    }

    for (const doc of existing.documents || []) {
      await this.deleteDocumentFile(doc);
    }

    if (this.supabase) {
      const { error } = await this.supabase.from('skpi_activities').delete().eq('id', activityId).eq('student_id', studentId);
      if (error) throw new Error(error.message);
      return;
    }

    this.sqlite!.prepare('DELETE FROM skpi_activities WHERE id = ? AND student_id = ?').run(activityId, studentId);
  }

  async recalculateStudentPoints(studentId: string): Promise<number> {
    const now = new Date().toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('skpi_activities')
        .select('awarded_points')
        .eq('student_id', studentId)
        .eq('status', 'approved');
      if (error) throw new Error(error.message);
      const total = (data || []).reduce((sum, item) => sum + (Number(item.awarded_points) || 0), 0);
      await this.supabase.from('students').update({ total_points: total, updated_at: now }).eq('id', studentId);
      return total;
    }

    const db = this.sqlite!;
    const sumRow = db
      .prepare("SELECT COALESCE(SUM(awarded_points), 0) as total FROM skpi_activities WHERE student_id = ? AND status = 'approved'")
      .get(studentId) as { total: number };
    db.prepare('UPDATE students SET total_points = ?, updated_at = ? WHERE id = ?').run(sumRow.total, now, studentId);
    return sumRow.total;
  }

  async verifyActivity(input: {
    activityId: string;
    adminId: string;
    newStatus: 'approved' | 'rejected' | 'revision_required';
    awardedPoints: number;
    notes: string;
  }): Promise<SkpiActivity> {
    const existing = await this.getActivityById(input.activityId);
    if (!existing) throw new Error('Aktivitas tidak ditemukan.');

    const effectivePoints = input.newStatus === 'approved' ? Math.max(0, Math.round(input.awardedPoints)) : 0;
    const now = new Date().toISOString();
    const verificationId = crypto.randomUUID();

    if (this.supabase) {
      const { error: uErr } = await this.supabase
        .from('skpi_activities')
        .update({
          status: input.newStatus,
          awarded_points: effectivePoints,
          latest_admin_note: input.notes,
          verified_by: input.adminId,
          verified_at: now,
          updated_at: now,
        })
        .eq('id', input.activityId);
      if (uErr) throw new Error(uErr.message);

      const { error: vErr } = await this.supabase.from('skpi_verifications').insert({
        id: verificationId,
        activity_id: input.activityId,
        admin_id: input.adminId,
        previous_status: existing.status,
        new_status: input.newStatus,
        points_assigned: effectivePoints,
        notes: input.notes,
        created_at: now,
      });
      if (vErr) throw new Error(vErr.message);

      await this.recalculateStudentPoints(existing.student_id);
      return (await this.getActivityById(input.activityId))!;
    }

    const db = this.sqlite!;
    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE skpi_activities
        SET status = ?, awarded_points = ?, latest_admin_note = ?, verified_by = ?, verified_at = ?, updated_at = ?
        WHERE id = ?
      `).run(input.newStatus, effectivePoints, input.notes, input.adminId, now, now, input.activityId);

      db.prepare(`
        INSERT INTO skpi_verifications (id, activity_id, admin_id, previous_status, new_status, points_assigned, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(verificationId, input.activityId, input.adminId, existing.status, input.newStatus, effectivePoints, input.notes, now);

      const sumRow = db
        .prepare("SELECT COALESCE(SUM(awarded_points), 0) as total FROM skpi_activities WHERE student_id = ? AND status = 'approved'")
        .get(existing.student_id) as { total: number };
      db.prepare('UPDATE students SET total_points = ?, updated_at = ? WHERE id = ?').run(sumRow.total, now, existing.student_id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return (await this.getActivityById(input.activityId))!;
  }

  // ==================== DOCUMENT STORAGE ====================

  async saveActivityDocument(input: {
    activityId: string;
    studentId: string;
    uploadedByProfileId: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<SkpiDocument> {
    const extMap: Record<string, string> = {
      'application/pdf': '.pdf',
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
    };
    const ext = extMap[input.mimeType];
    if (!ext) throw new Error('Format file harus PDF, JPG, PNG, atau WEBP.');

    const docId = crypto.randomUUID();
    const safeStoragePath = `${input.studentId}/${docId}${ext}`;
    const cleanFileName = path.basename(input.originalName).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || `dokumen${ext}`;
    const now = new Date().toISOString();

    if (this.supabase) {
      const { error: upErr } = await this.supabase.storage
        .from(this.storageBucket)
        .upload(safeStoragePath, input.buffer, { contentType: input.mimeType, upsert: false });
      if (upErr) throw new Error(`Gagal unggah ke Supabase Storage: ${upErr.message}`);

      const { data, error: dbErr } = await this.supabase
        .from('skpi_documents')
        .insert({
          id: docId,
          activity_id: input.activityId,
          storage_path: safeStoragePath,
          file_name: cleanFileName,
          mime_type: input.mimeType,
          file_size: input.buffer.length,
          uploaded_by: input.uploadedByProfileId,
          created_at: now,
        })
        .select()
        .single();
      if (dbErr) throw new Error(dbErr.message);
      return data as SkpiDocument;
    }

    const fullPath = resolveSafeUploadPath(safeStoragePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, input.buffer);

    const db = this.sqlite!;
    db.prepare(`
      INSERT INTO skpi_documents (id, activity_id, storage_path, file_name, mime_type, file_size, uploaded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(docId, input.activityId, safeStoragePath, cleanFileName, input.mimeType, input.buffer.length, input.uploadedByProfileId, now);

    return db.prepare('SELECT * FROM skpi_documents WHERE id = ?').get(docId) as unknown as SkpiDocument;
  }

  async getDocumentRecord(documentId: string): Promise<(SkpiDocument & { student_id: string }) | null> {
    if (this.supabase) {
      const { data } = await this.supabase
        .from('skpi_documents')
        .select('*, skpi_activities!inner(student_id)')
        .eq('id', documentId)
        .maybeSingle();
      if (!data) return null;
      return {
        ...(data as SkpiDocument),
        student_id: (data as unknown as { skpi_activities: { student_id: string } }).skpi_activities.student_id,
      };
    }

    const db = this.sqlite!;
    const row = db
      .prepare(`
        SELECT d.*, a.student_id
        FROM skpi_documents d
        JOIN skpi_activities a ON a.id = d.activity_id
        WHERE d.id = ?
      `)
      .get(documentId) as (SkpiDocument & { student_id: string }) | undefined;
    return row ?? null;
  }

  async readDocumentBuffer(doc: SkpiDocument): Promise<Buffer> {
    if (this.supabase) {
      const { data, error } = await this.supabase.storage.from(this.storageBucket).download(doc.storage_path);
      if (error || !data) throw new Error('Berkas tidak ditemukan di penyimpanan.');
      const arrayBuf = await data.arrayBuffer();
      return Buffer.from(arrayBuf);
    }

    const fullPath = resolveSafeUploadPath(doc.storage_path);
    if (!fs.existsSync(fullPath)) throw new Error('Berkas tidak ditemukan di penyimpanan.');
    return fs.readFileSync(fullPath);
  }

  private async deleteDocumentFile(doc: SkpiDocument): Promise<void> {
    if (this.supabase) {
      await this.supabase.storage.from(this.storageBucket).remove([doc.storage_path]);
      return;
    }
    try {
      const fullPath = resolveSafeUploadPath(doc.storage_path);
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } catch {
      // ignore missing file cleanup error
    }
  }

  async deleteDocument(documentId: string, studentId?: string): Promise<void> {
    const doc = await this.getDocumentRecord(documentId);
    if (!doc) throw new Error('Dokumen tidak ditemukan.');
    if (studentId && doc.student_id !== studentId) throw new Error('Akses ditolak.');

    await this.deleteDocumentFile(doc);
    if (this.supabase) {
      await this.supabase.from('skpi_documents').delete().eq('id', documentId);
      return;
    }
    this.sqlite!.prepare('DELETE FROM skpi_documents WHERE id = ?').run(documentId);
  }

  // ==================== SETTINGS & SUMMARY ====================

  async listSettings(): Promise<SkpiSetting[]> {
    if (this.supabase) {
      const { data } = await this.supabase.from('skpi_settings').select('*').order('key');
      return (data || []) as SkpiSetting[];
    }
    return this.sqlite!.prepare('SELECT key, value, description, updated_at FROM skpi_settings ORDER BY key').all() as unknown as SkpiSetting[];
  }

  async updateSetting(key: string, value: string, updatedByProfileId: string, description?: string): Promise<SkpiSetting> {
    const now = new Date().toISOString();
    if (this.supabase) {
      const payload: Record<string, unknown> = { key, value, updated_by: updatedByProfileId, updated_at: now };
      if (typeof description === 'string') payload.description = description;
      const { data, error } = await this.supabase
        .from('skpi_settings')
        .upsert(payload, { onConflict: 'key' })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as SkpiSetting;
    }
    const db = this.sqlite!;
    db.prepare(`
      INSERT INTO skpi_settings (key, value, description, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        description = CASE WHEN excluded.description != '' THEN excluded.description ELSE skpi_settings.description END,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `).run(key, value, description ?? '', updatedByProfileId, now);
    return db.prepare('SELECT key, value, description, updated_at FROM skpi_settings WHERE key = ?').get(key) as unknown as SkpiSetting;
  }

  private async getSettingValue(key: string): Promise<string | null> {
    if (this.supabase) {
      const { data } = await this.supabase.from('skpi_settings').select('value').eq('key', key).maybeSingle();
      return data?.value ?? null;
    }
    const row = this.sqlite!.prepare('SELECT value FROM skpi_settings WHERE key = ?').get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  private async removeStoredFaviconIfPresent(): Promise<void> {
    const oldPath = await this.getSettingValue('favicon_storage_path');
    if (!oldPath) return;
    if (this.supabase) {
      await this.supabase.storage.from(this.storageBucket).remove([oldPath]);
      return;
    }
    try {
      const fullPath = resolveSafeUploadPath(oldPath);
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } catch {
      // ignore missing file cleanup error
    }
  }

  async saveSystemFaviconUrl(url: string, updatedByProfileId: string): Promise<string> {
    await this.removeStoredFaviconIfPresent();
    await this.updateSetting('favicon_storage_path', '', updatedByProfileId, 'Path berkas favicon yang diunggah');
    await this.updateSetting('favicon_mime_type', '', updatedByProfileId, 'Tipe MIME berkas favicon yang diunggah');
    await this.updateSetting('favicon_url', url, updatedByProfileId, 'URL atau path favicon aplikasi SKPI UMM');
    return url;
  }

  async saveSystemFaviconUpload(input: { mimeType: string; buffer: Buffer; updatedByProfileId: string }): Promise<string> {
    const extMap: Record<string, string> = {
      'image/png': '.png',
      'image/jpeg': '.jpg',
      'image/webp': '.webp',
      'image/x-icon': '.ico',
      'image/vnd.microsoft.icon': '.ico',
      'image/svg+xml': '.svg',
    };
    const ext = extMap[input.mimeType];
    if (!ext) {
      throw new Error('Format favicon harus PNG, JPG, WEBP, ICO, atau SVG.');
    }

    const storagePath = `system/favicon-${Date.now()}${ext}`;
    if (this.supabase) {
      const { error: upErr } = await this.supabase.storage
        .from(this.storageBucket)
        .upload(storagePath, input.buffer, { contentType: input.mimeType, upsert: true });
      if (upErr) throw new Error(`Gagal mengunggah favicon ke Supabase Storage: ${upErr.message}`);
    } else {
      const fullPath = resolveSafeUploadPath(storagePath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, input.buffer);
    }

    await this.removeStoredFaviconIfPresent();
    const publicUrl = `/api/public/favicon?v=${Date.now()}`;
    await this.updateSetting('favicon_storage_path', storagePath, input.updatedByProfileId, 'Path berkas favicon yang diunggah');
    await this.updateSetting('favicon_mime_type', input.mimeType, input.updatedByProfileId, 'Tipe MIME berkas favicon yang diunggah');
    await this.updateSetting('favicon_url', publicUrl, input.updatedByProfileId, 'URL atau path favicon aplikasi SKPI UMM');
    return publicUrl;
  }

  async readSystemFaviconFile(): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const storagePath = await this.getSettingValue('favicon_storage_path');
    if (!storagePath) return null;
    const mimeType = (await this.getSettingValue('favicon_mime_type')) || 'image/png';

    if (this.supabase) {
      const { data, error } = await this.supabase.storage.from(this.storageBucket).download(storagePath);
      if (error || !data) return null;
      const arrayBuf = await data.arrayBuffer();
      return { buffer: Buffer.from(arrayBuf), mimeType };
    }

    const fullPath = resolveSafeUploadPath(storagePath);
    if (!fs.existsSync(fullPath)) return null;
    return { buffer: fs.readFileSync(fullPath), mimeType };
  }

  async resetSystemFavicon(updatedByProfileId: string): Promise<string> {
    return this.saveSystemFaviconUrl('/favicon.svg', updatedByProfileId);
  }

  async getAdminDashboardSummary(): Promise<AdminDashboardSummary> {
    if (this.supabase) {
      const [studentsRes, activitiesRes, recoveryRes] = await Promise.all([
        this.supabase.from('students').select('*', { count: 'exact', head: true }),
        this.supabase.from('skpi_activities').select('status'),
        this.supabase.from('students').select('*', { count: 'exact', head: true }).not('recovery_requested_at', 'is', null),
      ]);
      const acts = activitiesRes.data || [];
      return {
        totalStudents: studentsRes.count ?? 0,
        totalActivities: acts.length,
        pendingActivities: acts.filter((a) => a.status === 'pending').length,
        approvedActivities: acts.filter((a) => a.status === 'approved').length,
        rejectedOrRevisionActivities: acts.filter((a) => a.status === 'rejected' || a.status === 'revision_required').length,
        recoveryRequestsCount: recoveryRes.count ?? 0,
      };
    }

    const db = this.sqlite!;
    const stCount = (db.prepare('SELECT COUNT(*) as cnt FROM students').get() as { cnt: number }).cnt;
    const recCount = (db.prepare('SELECT COUNT(*) as cnt FROM students WHERE recovery_requested_at IS NOT NULL').get() as { cnt: number }).cnt;
    const actRows = db.prepare('SELECT status, COUNT(*) as cnt FROM skpi_activities GROUP BY status').all() as {
      status: ActivityStatus;
      cnt: number;
    }[];
    let total = 0;
    let pending = 0;
    let approved = 0;
    let rejectedOrRev = 0;
    for (const r of actRows) {
      total += r.cnt;
      if (r.status === 'pending') pending += r.cnt;
      else if (r.status === 'approved') approved += r.cnt;
      else rejectedOrRev += r.cnt;
    }

    return {
      totalStudents: stCount,
      totalActivities: total,
      pendingActivities: pending,
      approvedActivities: approved,
      rejectedOrRevisionActivities: rejectedOrRev,
      recoveryRequestsCount: recCount,
    };
  }
}

export const skpiRepo = new SkpiRepository();
