// server/app.ts
import express from "express";
import multer from "multer";

// server/crypto.ts
import crypto from "node:crypto";
var EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString("hex");
function getSessionSecret() {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_KEY)?.trim();
  if (rawUrl && supabaseAnonKey) {
    const normalizedUrl = rawUrl.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
    return crypto.createHmac("sha256", supabaseAnonKey).update(`skpi-umm-session-v1:${normalizedUrl}`).digest("hex");
  }
  return EPHEMERAL_SESSION_SECRET;
}
function hashSecret(plainText) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plainText, salt, 64);
  return `${salt}:${derived.toString("hex")}`;
}
function verifySecret(plainText, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plainText, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
function signSessionToken(profileId, role, ttlMs = 8 * 60 * 60 * 1e3) {
  const payload = {
    profileId,
    role,
    exp: Date.now() + ttlMs
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}
function verifySessionToken(token) {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.profileId || parsed.role !== "student" && parsed.role !== "admin") {
      return null;
    }
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
var loginAttempts = /* @__PURE__ */ new Map();
var MAX_ATTEMPTS = 5;
var WINDOW_MS = 15 * 60 * 1e3;
var LOCK_DURATION_MS = 15 * 60 * 1e3;
function checkRateLimit(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) return { allowed: true, retryAfterSeconds: 0 };
  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1e3)
    };
  }
  entry.failures = entry.failures.filter((ts) => now - ts < WINDOW_MS);
  if (entry.failures.length === 0) {
    loginAttempts.delete(key);
  }
  return { allowed: true, retryAfterSeconds: 0 };
}
function recordAuthFailure(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key) ?? { failures: [], lockedUntil: 0 };
  entry.failures = entry.failures.filter((ts) => now - ts < WINDOW_MS);
  entry.failures.push(now);
  if (entry.failures.length >= MAX_ATTEMPTS) {
    entry.lockedUntil = now + LOCK_DURATION_MS;
    entry.failures = [];
  }
  loginAttempts.set(key, entry);
}
function clearAuthFailures(key) {
  loginAttempts.delete(key);
}

// server/db.ts
import { createClient } from "@supabase/supabase-js";
import crypto2 from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
var UPLOAD_ROOT = path.resolve(process.cwd(), "uploads", "skpi-documents");
var SQLITE_PATH = path.resolve(process.cwd(), "skpi_umm.db");
function ensureUploadRoot() {
  if (!fs.existsSync(UPLOAD_ROOT)) {
    fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  }
}
function resolveSafeUploadPath(relativePath) {
  ensureUploadRoot();
  const safeRelative = relativePath.replace(/^[/\\]+/, "");
  const resolved = path.resolve(UPLOAD_ROOT, safeRelative);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error("Akses path berkas tidak valid.");
  }
  return resolved;
}
var SkpiRepository = class {
  constructor() {
    this.supabase = null;
    this.sqlite = null;
    this.storageBucket = "skpi-documents";
    this.supabaseSeeded = false;
    this.configError = null;
    const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
    const supabaseUrl = rawUrl ? rawUrl.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "") : "";
    const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_KEY)?.trim();
    try {
      if (supabaseUrl && supabaseAnonKey) {
        this.supabase = createClient(supabaseUrl, supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false }
        });
      } else if (process.env.VERCEL) {
        this.configError = "Variabel lingkungan SUPABASE_URL dan SUPABASE_ANON_KEY belum dikonfigurasi pada Vercel. Tambahkan keduanya di Project Settings > Environment Variables lalu lakukan Redeploy.";
      } else {
        ensureUploadRoot();
        const require2 = createRequire(import.meta.url);
        const sqliteModuleName = ["node", "sqlite"].join(":");
        const { DatabaseSync: SqliteDatabaseSync } = require2(sqliteModuleName);
        this.sqlite = new SqliteDatabaseSync(SQLITE_PATH);
        this.initSqliteSchema();
        this.seedInitialCatalogIfEmpty();
      }
    } catch (err) {
      this.configError = err instanceof Error ? err.message : "Gagal menginisialisasi koneksi database.";
    }
  }
  assertReady() {
    if (this.configError) {
      throw new Error(this.configError);
    }
  }
  get mode() {
    return this.supabase ? "supabase" : "sqlite";
  }
  initSqliteSchema() {
    const db = this.sqlite;
    db.exec("PRAGMA foreign_keys = ON;");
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
    const cols = db.prepare("PRAGMA table_info(profiles)").all();
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has("phone")) db.exec("ALTER TABLE profiles ADD COLUMN phone TEXT;");
    if (!colNames.has("bio")) db.exec("ALTER TABLE profiles ADD COLUMN bio TEXT;");
    if (!colNames.has("avatar_url")) db.exec("ALTER TABLE profiles ADD COLUMN avatar_url TEXT;");
    if (!colNames.has("avatar_storage_path")) db.exec("ALTER TABLE profiles ADD COLUMN avatar_storage_path TEXT;");
    if (!colNames.has("registered_via")) db.exec("ALTER TABLE profiles ADD COLUMN registered_via TEXT NOT NULL DEFAULT 'admin';");
  }
  seedInitialCatalogIfEmpty() {
    const db = this.sqlite;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const catCount = db.prepare("SELECT COUNT(*) as cnt FROM skpi_categories").get();
    if (catCount.cnt === 0) {
      const categories = [
        { code: "ORG", name: "Organisasi dan Kepemimpinan", desc: "Kepengurusan organisasi kemahasiswaan, BEM, Himpunan, UKM, dan kepanitiaan resmi.", order: 1 },
        { code: "PRS", name: "Prestasi dan Penghargaan", desc: "Juara kompetisi ilmiah, olahraga, seni, dan penghargaan tingkat universitas hingga internasional.", order: 2 },
        { code: "SEM", name: "Seminar dan Pelatihan", desc: "Workshop, seminar akademik, pelatihan kepemimpinan, dan konferensi.", order: 3 },
        { code: "PKM", name: "Pengabdian kepada Masyarakat", desc: "Program KKN tematik, bakti sosial, relawan bencana, dan pemberdayaan masyarakat.", order: 4 },
        { code: "PNL", name: "Penelitian dan Publikasi", desc: "Publikasi jurnal ilmiah, prosiding seminar, HKI, dan asisten riset dosen.", order: 5 },
        { code: "AKD", name: "Kegiatan Akademik", desc: "Asisten praktikum, pertukaran pelajar, student exchange, dan program MBKM.", order: 6 },
        { code: "NAK", name: "Kegiatan Nonakademik", desc: "Partisipasi aktif minat bakat, olahraga, seni budaya, dan kegiatan sosial kampus.", order: 7 },
        { code: "SRT", name: "Sertifikasi Kompetensi", desc: "Sertifikasi profesi BNSP, kompetensi keahlian bahasa asing, dan lisensi teknis.", order: 8 }
      ];
      const insertCat = db.prepare(`
        INSERT INTO skpi_categories (id, code, name, description, is_active, sort_order, created_at, updated_at)
        VALUES (?, ?, ?, ?, 1, ?, ?, ?)
      `);
      const insertRule = db.prepare(`
        INSERT INTO skpi_point_rules (id, category_id, level, achievement_type, base_points, criteria_notes, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      `);
      const levels = [
        { level: "universitas", mult: 10 },
        { level: "regional", mult: 15 },
        { level: "nasional", mult: 25 },
        { level: "internasional", mult: 40 }
      ];
      for (const cat of categories) {
        const catId = crypto2.randomUUID();
        insertCat.run(catId, cat.code, cat.name, cat.desc, cat.order, now, now);
        for (const lv of levels) {
          insertRule.run(
            crypto2.randomUUID(),
            catId,
            lv.level,
            cat.code === "PRS" ? "Juara / Terbaik" : "Ketua / Pemakalah / Pemegang Sertifikat",
            lv.mult + (cat.code === "PRS" || cat.code === "SRT" ? 10 : 5),
            `Aturan dasar ${cat.name} tingkat ${lv.level} untuk peran utama atau juara.`,
            now,
            now
          );
          insertRule.run(
            crypto2.randomUUID(),
            catId,
            lv.level,
            "Peserta / Anggota",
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
    insertSetting.run("institution_name", "Universitas Muhammadiyah Malang", "Nama perguruan tinggi penerbit SKPI", now);
    insertSetting.run("skpi_unit_name", "Biro Kemahasiswaan dan Alumni (BKA) UMM", "Unit verifikator resmi SKPI", now);
    insertSetting.run("min_points_target", "100", "Target minimal poin SKPI kelulusan mahasiswa", now);
    insertSetting.run("academic_year", "2026/2027", "Tahun akademik berjalan", now);
    insertSetting.run("favicon_url", "/favicon.svg", "URL atau path favicon aplikasi SKPI UMM", now);
  }
  // ==================== BOOTSTRAP & SETTINGS ====================
  async ensureSupabaseCatalogSeeded() {
    if (!this.supabase || this.supabaseSeeded) return;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const { count: catCount, error: catErr } = await this.supabase.from("skpi_categories").select("*", { count: "exact", head: true });
    if (catErr) throw new Error(catErr.message);
    if ((catCount ?? 0) === 0) {
      const categories = [
        { code: "ORG", name: "Organisasi dan Kepemimpinan", desc: "Kepengurusan organisasi kemahasiswaan, BEM, Himpunan, UKM, dan kepanitiaan resmi.", order: 1 },
        { code: "PRS", name: "Prestasi dan Penghargaan", desc: "Juara kompetisi ilmiah, olahraga, seni, dan penghargaan tingkat universitas hingga internasional.", order: 2 },
        { code: "SEM", name: "Seminar dan Pelatihan", desc: "Workshop, seminar akademik, pelatihan kepemimpinan, dan konferensi.", order: 3 },
        { code: "PKM", name: "Pengabdian kepada Masyarakat", desc: "Program KKN tematik, bakti sosial, relawan bencana, dan pemberdayaan masyarakat.", order: 4 },
        { code: "PNL", name: "Penelitian dan Publikasi", desc: "Publikasi jurnal ilmiah, prosiding seminar, HKI, dan asisten riset dosen.", order: 5 },
        { code: "AKD", name: "Kegiatan Akademik", desc: "Asisten praktikum, pertukaran pelajar, student exchange, dan program MBKM.", order: 6 },
        { code: "NAK", name: "Kegiatan Nonakademik", desc: "Partisipasi aktif minat bakat, olahraga, seni budaya, dan kegiatan sosial kampus.", order: 7 },
        { code: "SRT", name: "Sertifikasi Kompetensi", desc: "Sertifikasi profesi BNSP, kompetensi keahlian bahasa asing, dan lisensi teknis.", order: 8 }
      ];
      const levels = [
        { level: "universitas", mult: 10 },
        { level: "regional", mult: 15 },
        { level: "nasional", mult: 25 },
        { level: "internasional", mult: 40 }
      ];
      for (const cat of categories) {
        const catId = crypto2.randomUUID();
        const { error: insCatErr } = await this.supabase.from("skpi_categories").insert({
          id: catId,
          code: cat.code,
          name: cat.name,
          description: cat.desc,
          is_active: true,
          sort_order: cat.order,
          created_at: now,
          updated_at: now
        });
        if (insCatErr) throw new Error(insCatErr.message);
        const rulesToInsert = levels.flatMap((lv) => [
          {
            id: crypto2.randomUUID(),
            category_id: catId,
            level: lv.level,
            achievement_type: cat.code === "PRS" ? "Juara / Terbaik" : "Ketua / Pemakalah / Pemegang Sertifikat",
            base_points: lv.mult + (cat.code === "PRS" || cat.code === "SRT" ? 10 : 5),
            criteria_notes: `Aturan dasar ${cat.name} tingkat ${lv.level} untuk peran utama atau juara.`,
            is_active: true,
            created_at: now,
            updated_at: now
          },
          {
            id: crypto2.randomUUID(),
            category_id: catId,
            level: lv.level,
            achievement_type: "Peserta / Anggota",
            base_points: Math.max(5, Math.round(lv.mult * 0.6)),
            criteria_notes: `Aturan dasar ${cat.name} tingkat ${lv.level} untuk peserta atau anggota aktif.`,
            is_active: true,
            created_at: now,
            updated_at: now
          }
        ]);
        const { error: insRuleErr } = await this.supabase.from("skpi_point_rules").insert(rulesToInsert);
        if (insRuleErr) throw new Error(insRuleErr.message);
      }
    }
    const { data: existingSettings, error: setErr } = await this.supabase.from("skpi_settings").select("key");
    if (setErr) throw new Error(setErr.message);
    const existingKeys = new Set((existingSettings || []).map((s) => s.key));
    const defaults = [
      { key: "institution_name", value: "Universitas Muhammadiyah Malang", description: "Nama perguruan tinggi penerbit SKPI", updated_at: now },
      { key: "skpi_unit_name", value: "Biro Kemahasiswaan dan Alumni (BKA) UMM", description: "Unit verifikator resmi SKPI", updated_at: now },
      { key: "min_points_target", value: "100", description: "Target minimal poin SKPI kelulusan mahasiswa", updated_at: now },
      { key: "academic_year", value: "2026/2027", description: "Tahun akademik berjalan", updated_at: now },
      { key: "favicon_url", value: "/favicon.svg", description: "URL atau path favicon aplikasi SKPI UMM", updated_at: now }
    ].filter((row) => !existingKeys.has(row.key));
    if (defaults.length > 0) {
      const { error: insSetErr } = await this.supabase.from("skpi_settings").upsert(defaults, { onConflict: "key", ignoreDuplicates: true });
      if (insSetErr) throw new Error(insSetErr.message);
    }
    this.supabaseSeeded = true;
  }
  async getBootstrapStatus() {
    this.assertReady();
    if (this.supabase) {
      await this.ensureSupabaseCatalogSeeded();
      const [adminsRes, settingsRes] = await Promise.all([
        this.supabase.from("admins").select("*", { count: "exact", head: true }),
        this.supabase.from("skpi_settings").select("key, value")
      ]);
      if (adminsRes.error) throw new Error(adminsRes.error.message);
      if (settingsRes.error) throw new Error(settingsRes.error.message);
      const map2 = new Map((settingsRes.data || []).map((s) => [s.key, s.value]));
      return {
        needsAdminSetup: (adminsRes.count ?? 0) === 0,
        storageBackend: "supabase",
        institutionName: map2.get("institution_name") || "Universitas Muhammadiyah Malang",
        minPointsTarget: Number(map2.get("min_points_target") || "100"),
        faviconUrl: map2.get("favicon_url") || "/favicon.svg"
      };
    }
    const db = this.sqlite;
    const row = db.prepare("SELECT COUNT(*) as cnt FROM admins").get();
    const settingsRows = db.prepare("SELECT key, value FROM skpi_settings").all();
    const map = new Map(settingsRows.map((s) => [s.key, s.value]));
    return {
      needsAdminSetup: row.cnt === 0,
      storageBackend: "sqlite",
      institutionName: map.get("institution_name") || "Universitas Muhammadiyah Malang",
      minPointsTarget: Number(map.get("min_points_target") || "100"),
      faviconUrl: map.get("favicon_url") || "/favicon.svg"
    };
  }
  async setupFirstAdmin(input) {
    const status = await this.getBootstrapStatus();
    if (!status.needsAdminSetup) {
      throw new Error("Akun administrator awal sudah terdaftar.");
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const profileId = crypto2.randomUUID();
    const adminId = crypto2.randomUUID();
    const passwordHash = hashSecret(input.password);
    if (this.supabase) {
      const { error: pErr } = await this.supabase.from("profiles").insert({
        id: profileId,
        identifier: input.nidnNip,
        role: "admin",
        full_name: input.fullName,
        email: null,
        is_active: true,
        created_at: now,
        updated_at: now
      });
      if (pErr) throw new Error(pErr.message);
      const { error: aErr } = await this.supabase.from("admins").insert({
        id: adminId,
        profile_id: profileId,
        nidn_nip: input.nidnNip,
        full_name: input.fullName,
        unit_name: input.unitName,
        password_hash: passwordHash,
        created_at: now,
        updated_at: now
      });
      if (aErr) throw new Error(aErr.message);
    } else {
      const db = this.sqlite;
      db.exec("BEGIN");
      try {
        const countRow = db.prepare("SELECT COUNT(*) as cnt FROM admins").get();
        if (countRow.cnt > 0) throw new Error("Akun administrator awal sudah terdaftar.");
        db.prepare(`
          INSERT INTO profiles (id, identifier, role, full_name, email, is_active, created_at, updated_at)
          VALUES (?, ?, 'admin', ?, NULL, 1, ?, ?)
        `).run(profileId, input.nidnNip, input.fullName, now, now);
        db.prepare(`
          INSERT INTO admins (id, profile_id, nidn_nip, full_name, unit_name, password_hash, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(adminId, profileId, input.nidnNip, input.fullName, input.unitName, passwordHash, now, now);
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    }
    return await this.getAuthUserByProfileId(profileId);
  }
  // ==================== AUTHENTICATION ====================
  async authenticateStudent(nim, pic) {
    this.assertReady();
    if (this.supabase) {
      const { data: student } = await this.supabase.from("students").select("*, profiles!inner(*)").eq("nim", nim).maybeSingle();
      if (!student || !student.profiles || student.profiles.role !== "student" || !student.profiles.is_active) {
        return null;
      }
      if (!verifySecret(pic, student.pic_hash)) return null;
      return this.getAuthUserByProfileId(student.profile_id);
    }
    const db = this.sqlite;
    const row = db.prepare(`
        SELECT s.profile_id, s.pic_hash, p.role, p.is_active
        FROM students s
        JOIN profiles p ON p.id = s.profile_id
        WHERE s.nim = ?
      `).get(nim);
    if (!row || row.role !== "student" || row.is_active !== 1) return null;
    if (!verifySecret(pic, row.pic_hash)) return null;
    return this.getAuthUserByProfileId(row.profile_id);
  }
  async authenticateAdmin(nidnNip, password) {
    this.assertReady();
    if (this.supabase) {
      const { data: admin } = await this.supabase.from("admins").select("*, profiles!inner(*)").eq("nidn_nip", nidnNip).maybeSingle();
      if (!admin || !admin.profiles || admin.profiles.role !== "admin" || !admin.profiles.is_active) {
        return null;
      }
      if (!verifySecret(password, admin.password_hash)) {
        return null;
      }
      return this.getAuthUserByProfileId(admin.profile_id);
    }
    const db = this.sqlite;
    const row = db.prepare(`
        SELECT a.profile_id, a.password_hash, p.role, p.is_active
        FROM admins a
        JOIN profiles p ON p.id = a.profile_id
        WHERE a.nidn_nip = ?
      `).get(nidnNip);
    if (!row || row.role !== "admin" || row.is_active !== 1) return null;
    if (!verifySecret(password, row.password_hash)) return null;
    return this.getAuthUserByProfileId(row.profile_id);
  }
  async getAuthUserByProfileId(profileId) {
    this.assertReady();
    if (this.supabase) {
      const { data: profile2 } = await this.supabase.from("profiles").select("*").eq("id", profileId).maybeSingle();
      if (!profile2 || !profile2.is_active) return null;
      const baseFields2 = {
        profileId: profile2.id,
        identifier: profile2.identifier,
        fullName: profile2.full_name,
        email: profile2.email ?? null,
        phone: profile2.phone ?? null,
        bio: profile2.bio ?? null,
        avatarUrl: profile2.avatar_url ?? null,
        updatedAt: profile2.updated_at ?? void 0
      };
      if (profile2.role === "student") {
        const student = await this.getStudentByProfileId(profileId);
        if (!student) return null;
        return {
          ...baseFields2,
          role: "student",
          student
        };
      } else {
        const { data: admin2 } = await this.supabase.from("admins").select("id, profile_id, nidn_nip, full_name, unit_name").eq("profile_id", profileId).maybeSingle();
        if (!admin2) return null;
        return {
          ...baseFields2,
          role: "admin",
          admin: admin2
        };
      }
    }
    const db = this.sqlite;
    const profile = db.prepare("SELECT id, identifier, role, full_name, email, phone, bio, avatar_url, updated_at, is_active FROM profiles WHERE id = ?").get(profileId);
    if (!profile || profile.is_active !== 1) return null;
    const baseFields = {
      profileId: profile.id,
      identifier: profile.identifier,
      fullName: profile.full_name,
      email: profile.email,
      phone: profile.phone,
      bio: profile.bio,
      avatarUrl: profile.avatar_url,
      updatedAt: profile.updated_at
    };
    if (profile.role === "student") {
      const student = await this.getStudentByProfileId(profileId);
      if (!student) return null;
      return {
        ...baseFields,
        role: "student",
        student
      };
    }
    const admin = db.prepare("SELECT id, profile_id, nidn_nip, full_name, unit_name FROM admins WHERE profile_id = ?").get(profileId);
    if (!admin) return null;
    return {
      ...baseFields,
      role: "admin",
      admin
    };
  }
  watchSupabaseProfiles(onProfileChanged) {
    if (!this.supabase) return;
    try {
      this.supabase.channel("skpi-profile-sync").on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, (payload) => {
        const rec = payload.new || payload.old;
        if (rec?.id) onProfileChanged(rec.id);
      }).on("postgres_changes", { event: "*", schema: "public", table: "students" }, (payload) => {
        const rec = payload.new || payload.old;
        if (rec?.profile_id) onProfileChanged(rec.profile_id);
      }).on("postgres_changes", { event: "*", schema: "public", table: "admins" }, (payload) => {
        const rec = payload.new || payload.old;
        if (rec?.profile_id) onProfileChanged(rec.profile_id);
      }).subscribe();
    } catch {
    }
  }
  async requestStudentPicRecovery(nim, note) {
    this.assertReady();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data: student } = await this.supabase.from("students").select("id").eq("nim", nim).maybeSingle();
      if (!student) return { found: false };
      await this.supabase.from("students").update({ recovery_requested_at: now, recovery_note: note, updated_at: now }).eq("id", student.id);
      return { found: true };
    }
    const db = this.sqlite;
    const existing = db.prepare("SELECT id FROM students WHERE nim = ?").get(nim);
    if (!existing) return { found: false };
    db.prepare("UPDATE students SET recovery_requested_at = ?, recovery_note = ?, updated_at = ? WHERE id = ?").run(
      now,
      note,
      now,
      existing.id
    );
    return { found: true };
  }
  async changeAdminPassword(adminId, currentPassword, newPassword) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data: admin2 } = await this.supabase.from("admins").select("id, password_hash").eq("id", adminId).maybeSingle();
      if (!admin2 || !verifySecret(currentPassword, admin2.password_hash)) {
        throw new Error("Password saat ini tidak sesuai.");
      }
      const { error } = await this.supabase.from("admins").update({ password_hash: hashSecret(newPassword), updated_at: now }).eq("id", adminId);
      if (error) throw new Error(error.message);
      return;
    }
    const db = this.sqlite;
    const admin = db.prepare("SELECT id, password_hash FROM admins WHERE id = ?").get(adminId);
    if (!admin || !verifySecret(currentPassword, admin.password_hash)) {
      throw new Error("Password saat ini tidak sesuai.");
    }
    db.prepare("UPDATE admins SET password_hash = ?, updated_at = ? WHERE id = ?").run(hashSecret(newPassword), now, adminId);
  }
  async changeStudentPic(studentId, currentPic, newPic) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data: student2 } = await this.supabase.from("students").select("id, pic_hash").eq("id", studentId).maybeSingle();
      if (!student2 || !verifySecret(currentPic, student2.pic_hash)) {
        throw new Error("PIC saat ini tidak sesuai.");
      }
      const { error } = await this.supabase.from("students").update({
        pic_hash: hashSecret(newPic),
        recovery_requested_at: null,
        recovery_note: null,
        updated_at: now
      }).eq("id", studentId);
      if (error) throw new Error(error.message);
      return;
    }
    const db = this.sqlite;
    const student = db.prepare("SELECT id, pic_hash FROM students WHERE id = ?").get(studentId);
    if (!student || !verifySecret(currentPic, student.pic_hash)) {
      throw new Error("PIC saat ini tidak sesuai.");
    }
    db.prepare(
      "UPDATE students SET pic_hash = ?, recovery_requested_at = NULL, recovery_note = NULL, updated_at = ? WHERE id = ?"
    ).run(hashSecret(newPic), now, studentId);
  }
  async updateSupabaseProfileExtended(profileId, fields, now) {
    if (!this.supabase) return;
    const extendedPayload = {
      full_name: fields.fullName,
      email: fields.email,
      phone: fields.phone,
      bio: fields.bio,
      updated_at: now
    };
    if (fields.avatarUrl !== void 0) {
      extendedPayload.avatar_url = fields.avatarUrl;
      if (fields.avatarUrl === null) {
        extendedPayload.avatar_storage_path = null;
      }
    }
    const { error } = await this.supabase.from("profiles").update(extendedPayload).eq("id", profileId);
    if (error) {
      if (/column .* does not exist/i.test(error.message)) {
        const { error: fallbackErr } = await this.supabase.from("profiles").update({ full_name: fields.fullName, email: fields.email, updated_at: now }).eq("id", profileId);
        if (fallbackErr) throw new Error(fallbackErr.message);
      } else {
        throw new Error(error.message);
      }
    }
  }
  async updateOwnStudentProfile(profileId, studentId, input) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      await this.updateSupabaseProfileExtended(profileId, input, now);
      const { error: sErr } = await this.supabase.from("students").update({
        full_name: input.fullName,
        faculty: input.faculty,
        study_program: input.studyProgram,
        cohort_year: input.cohortYear,
        updated_at: now
      }).eq("id", studentId).eq("profile_id", profileId);
      if (sErr) throw new Error(sErr.message);
      return await this.getAuthUserByProfileId(profileId);
    }
    const db = this.sqlite;
    db.exec("BEGIN");
    try {
      if (input.avatarUrl !== void 0) {
        db.prepare(
          "UPDATE profiles SET full_name = ?, email = ?, phone = ?, bio = ?, avatar_url = ?, avatar_storage_path = CASE WHEN ? IS NULL THEN NULL ELSE avatar_storage_path END, updated_at = ? WHERE id = ?"
        ).run(input.fullName, input.email, input.phone, input.bio, input.avatarUrl, input.avatarUrl, now, profileId);
      } else {
        db.prepare("UPDATE profiles SET full_name = ?, email = ?, phone = ?, bio = ?, updated_at = ? WHERE id = ?").run(
          input.fullName,
          input.email,
          input.phone,
          input.bio,
          now,
          profileId
        );
      }
      db.prepare(
        "UPDATE students SET full_name = ?, faculty = ?, study_program = ?, cohort_year = ?, updated_at = ? WHERE id = ? AND profile_id = ?"
      ).run(input.fullName, input.faculty, input.studyProgram, input.cohortYear, now, studentId, profileId);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return await this.getAuthUserByProfileId(profileId);
  }
  async updateOwnAdminProfile(profileId, adminId, input) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      await this.updateSupabaseProfileExtended(profileId, input, now);
      const { error: aErr } = await this.supabase.from("admins").update({ full_name: input.fullName, unit_name: input.unitName, updated_at: now }).eq("id", adminId).eq("profile_id", profileId);
      if (aErr) throw new Error(aErr.message);
      return await this.getAuthUserByProfileId(profileId);
    }
    const db = this.sqlite;
    db.exec("BEGIN");
    try {
      if (input.avatarUrl !== void 0) {
        db.prepare(
          "UPDATE profiles SET full_name = ?, email = ?, phone = ?, bio = ?, avatar_url = ?, avatar_storage_path = CASE WHEN ? IS NULL THEN NULL ELSE avatar_storage_path END, updated_at = ? WHERE id = ?"
        ).run(input.fullName, input.email, input.phone, input.bio, input.avatarUrl, input.avatarUrl, now, profileId);
      } else {
        db.prepare("UPDATE profiles SET full_name = ?, email = ?, phone = ?, bio = ?, updated_at = ? WHERE id = ?").run(
          input.fullName,
          input.email,
          input.phone,
          input.bio,
          now,
          profileId
        );
      }
      db.prepare("UPDATE admins SET full_name = ?, unit_name = ?, updated_at = ? WHERE id = ? AND profile_id = ?").run(
        input.fullName,
        input.unitName,
        now,
        adminId,
        profileId
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return await this.getAuthUserByProfileId(profileId);
  }
  async saveProfileAvatarUpload(profileId, input) {
    const extMap = {
      "image/png": ".png",
      "image/jpeg": ".jpg",
      "image/webp": ".webp"
    };
    const ext = extMap[input.mimeType];
    if (!ext) throw new Error("Foto profil harus berformat PNG, JPG, atau WEBP.");
    const storagePath = `avatars/${profileId}-${Date.now()}${ext}`;
    const publicUrl = `/api/public/avatar/${encodeURIComponent(profileId)}?v=${Date.now()}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data: prev2 } = await this.supabase.from("profiles").select("avatar_storage_path").eq("id", profileId).maybeSingle();
      const { error: upErr } = await this.supabase.storage.from(this.storageBucket).upload(storagePath, input.buffer, { contentType: input.mimeType, upsert: true });
      if (upErr) throw new Error(`Gagal mengunggah foto profil: ${upErr.message}`);
      const { error: pErr } = await this.supabase.from("profiles").update({ avatar_url: publicUrl, avatar_storage_path: storagePath, updated_at: now }).eq("id", profileId);
      if (pErr) {
        await this.supabase.storage.from(this.storageBucket).remove([storagePath]);
        if (/column .* does not exist/i.test(pErr.message)) {
          throw new Error("Silakan jalankan pembaruan SQL Supabase terlebih dahulu untuk menyimpan foto profil.");
        }
        throw new Error(pErr.message);
      }
      if (prev2?.avatar_storage_path && prev2.avatar_storage_path !== storagePath) {
        await this.supabase.storage.from(this.storageBucket).remove([prev2.avatar_storage_path]);
      }
      return await this.getAuthUserByProfileId(profileId);
    }
    const db = this.sqlite;
    const prev = db.prepare("SELECT avatar_storage_path FROM profiles WHERE id = ?").get(profileId);
    const fullPath = resolveSafeUploadPath(storagePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, input.buffer);
    db.prepare("UPDATE profiles SET avatar_url = ?, avatar_storage_path = ?, updated_at = ? WHERE id = ?").run(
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
      }
    }
    return await this.getAuthUserByProfileId(profileId);
  }
  async readProfileAvatarFile(profileId) {
    let storagePath = null;
    if (this.supabase) {
      const { data } = await this.supabase.from("profiles").select("avatar_storage_path").eq("id", profileId).maybeSingle();
      storagePath = data?.avatar_storage_path ?? null;
    } else {
      const row = this.sqlite.prepare("SELECT avatar_storage_path FROM profiles WHERE id = ?").get(profileId);
      storagePath = row?.avatar_storage_path ?? null;
    }
    if (!storagePath) return null;
    const ext = path.extname(storagePath).toLowerCase();
    const mimeType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
    if (this.supabase) {
      const { data, error } = await this.supabase.storage.from(this.storageBucket).download(storagePath);
      if (error || !data) return null;
      return { buffer: Buffer.from(await data.arrayBuffer()), mimeType };
    }
    const fullPath = resolveSafeUploadPath(storagePath);
    if (!fs.existsSync(fullPath)) return null;
    return { buffer: fs.readFileSync(fullPath), mimeType };
  }
  async removeProfileAvatar(profileId) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data: prev2 } = await this.supabase.from("profiles").select("avatar_storage_path").eq("id", profileId).maybeSingle();
      if (prev2?.avatar_storage_path) {
        await this.supabase.storage.from(this.storageBucket).remove([prev2.avatar_storage_path]);
      }
      const { error } = await this.supabase.from("profiles").update({ avatar_url: null, avatar_storage_path: null, updated_at: now }).eq("id", profileId);
      if (error && !/column .* does not exist/i.test(error.message)) {
        throw new Error(error.message);
      }
      return await this.getAuthUserByProfileId(profileId);
    }
    const db = this.sqlite;
    const prev = db.prepare("SELECT avatar_storage_path FROM profiles WHERE id = ?").get(profileId);
    if (prev?.avatar_storage_path) {
      try {
        const oldFull = resolveSafeUploadPath(prev.avatar_storage_path);
        if (fs.existsSync(oldFull)) fs.unlinkSync(oldFull);
      } catch {
      }
    }
    db.prepare("UPDATE profiles SET avatar_url = NULL, avatar_storage_path = NULL, updated_at = ? WHERE id = ?").run(now, profileId);
    return await this.getAuthUserByProfileId(profileId);
  }
  // ==================== STUDENTS ====================
  async getStudentStatsMap(studentIds) {
    const map = /* @__PURE__ */ new Map();
    if (this.supabase) {
      let query = this.supabase.from("skpi_activities").select("student_id, status");
      if (studentIds && studentIds.length > 0) {
        query = query.in("student_id", studentIds);
      }
      const { data } = await query;
      for (const row of data || []) {
        const cur = map.get(row.student_id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 };
        cur.total += 1;
        if (row.status === "approved") cur.approved += 1;
        else if (row.status === "pending") cur.pending += 1;
        else cur.rejected_or_revision += 1;
        map.set(row.student_id, cur);
      }
      return map;
    }
    const db = this.sqlite;
    const rows = db.prepare("SELECT student_id, status, COUNT(*) as cnt FROM skpi_activities GROUP BY student_id, status").all();
    for (const row of rows) {
      const cur = map.get(row.student_id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 };
      cur.total += row.cnt;
      if (row.status === "approved") cur.approved += row.cnt;
      else if (row.status === "pending") cur.pending += row.cnt;
      else cur.rejected_or_revision += row.cnt;
      map.set(row.student_id, cur);
    }
    return map;
  }
  async getStudentByProfileId(profileId) {
    if (this.supabase) {
      const { data } = await this.supabase.from("students").select("id, profile_id, nim, full_name, faculty, study_program, cohort_year, total_points, recovery_requested_at, recovery_note, profiles(email, is_active, avatar_url)").eq("profile_id", profileId).maybeSingle();
      if (!data) return null;
      const statsMap2 = await this.getStudentStatsMap([data.id]);
      const prof = data.profiles;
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
        stats: statsMap2.get(data.id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 }
      };
    }
    const db = this.sqlite;
    const row = db.prepare(`
        SELECT s.id, s.profile_id, s.nim, s.full_name, s.faculty, s.study_program, s.cohort_year,
               s.total_points, s.recovery_requested_at, s.recovery_note, p.email, p.is_active, p.avatar_url
        FROM students s
        JOIN profiles p ON p.id = s.profile_id
        WHERE s.profile_id = ?
      `).get(profileId);
    if (!row) return null;
    const statsMap = await this.getStudentStatsMap([row.id]);
    return {
      ...row,
      is_active: row.is_active === 1,
      stats: statsMap.get(row.id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 }
    };
  }
  async listStudents(search) {
    const statsMap = await this.getStudentStatsMap();
    if (this.supabase) {
      let query = this.supabase.from("students").select("id, profile_id, nim, full_name, faculty, study_program, cohort_year, total_points, recovery_requested_at, recovery_note, profiles(email, is_active, avatar_url)").order("nim", { ascending: true });
      if (search?.trim()) {
        const s = search.trim().replace(/[,()]/g, "");
        if (s) {
          query = query.or(`nim.ilike.%${s}%,full_name.ilike.%${s}%,study_program.ilike.%${s}%`);
        }
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((row) => {
        const prof = row.profiles;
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
          stats: statsMap.get(row.id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 }
        };
      });
    }
    const db = this.sqlite;
    const rows = search?.trim() ? db.prepare(`
            SELECT s.id, s.profile_id, s.nim, s.full_name, s.faculty, s.study_program, s.cohort_year,
                   s.total_points, s.recovery_requested_at, s.recovery_note, p.email, p.is_active, p.avatar_url
            FROM students s
            JOIN profiles p ON p.id = s.profile_id
            WHERE s.nim LIKE ? OR s.full_name LIKE ? OR s.study_program LIKE ? OR s.faculty LIKE ?
            ORDER BY s.nim ASC
          `).all(`%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`) : db.prepare(`
            SELECT s.id, s.profile_id, s.nim, s.full_name, s.faculty, s.study_program, s.cohort_year,
                   s.total_points, s.recovery_requested_at, s.recovery_note, p.email, p.is_active, p.avatar_url
            FROM students s
            JOIN profiles p ON p.id = s.profile_id
            ORDER BY s.nim ASC
          `).all();
    return rows.map((r) => ({
      ...r,
      is_active: r.is_active === 1,
      stats: statsMap.get(r.id) ?? { total: 0, approved: 0, pending: 0, rejected_or_revision: 0 }
    }));
  }
  async createStudent(input) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const profileId = crypto2.randomUUID();
    const studentId = crypto2.randomUUID();
    const picHash = hashSecret(input.pic);
    if (this.supabase) {
      const { error: pErr } = await this.supabase.from("profiles").insert({
        id: profileId,
        identifier: input.nim,
        role: "student",
        full_name: input.fullName,
        email: input.email || null,
        is_active: true,
        created_at: now,
        updated_at: now
      });
      if (pErr) throw new Error(pErr.message);
      const { error: sErr } = await this.supabase.from("students").insert({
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
        updated_at: now
      });
      if (sErr) throw new Error(sErr.message);
      return await this.getStudentByProfileId(profileId);
    }
    const db = this.sqlite;
    db.exec("BEGIN");
    try {
      db.prepare(`
        INSERT INTO profiles (id, identifier, role, full_name, email, is_active, created_at, updated_at)
        VALUES (?, ?, 'student', ?, ?, 1, ?, ?)
      `).run(profileId, input.nim, input.fullName, input.email || null, now, now);
      db.prepare(`
        INSERT INTO students (id, profile_id, nim, full_name, faculty, study_program, cohort_year, pic_hash, total_points, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `).run(studentId, profileId, input.nim, input.fullName, input.faculty, input.studyProgram, input.cohortYear, picHash, now, now);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return await this.getStudentByProfileId(profileId);
  }
  async registerStudentSelf(input) {
    this.assertReady();
    const cleanNim = input.nim.trim();
    const cleanEmail = input.email?.trim() || null;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const picHash = hashSecret(input.pic);
    if (this.supabase) {
      const [{ data: existingProfile }, { data: existingStudent }] = await Promise.all([
        this.supabase.from("profiles").select("id").ilike("identifier", cleanNim).maybeSingle(),
        this.supabase.from("students").select("id").ilike("nim", cleanNim).maybeSingle()
      ]);
      if (existingProfile || existingStudent) {
        throw new Error("NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda, atau gunakan fitur Lupa PIC.");
      }
      const profileId2 = crypto2.randomUUID();
      const studentId2 = crypto2.randomUUID();
      const { error: pErr } = await this.supabase.from("profiles").insert({
        id: profileId2,
        identifier: cleanNim,
        role: "student",
        full_name: input.fullName,
        email: cleanEmail,
        registered_via: "self_register",
        is_active: true,
        created_at: now,
        updated_at: now
      });
      if (pErr) {
        if (/column .*registered_via.* does not exist/i.test(pErr.message)) {
          const { error: fallbackErr } = await this.supabase.from("profiles").insert({
            id: profileId2,
            identifier: cleanNim,
            role: "student",
            full_name: input.fullName,
            email: cleanEmail,
            is_active: true,
            created_at: now,
            updated_at: now
          });
          if (fallbackErr) {
            if (/duplicate key/i.test(fallbackErr.message)) {
              throw new Error("NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda.");
            }
            throw new Error(fallbackErr.message);
          }
        } else if (/duplicate key/i.test(pErr.message)) {
          throw new Error("NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda.");
        } else {
          throw new Error(pErr.message);
        }
      }
      const { error: sErr } = await this.supabase.from("students").insert({
        id: studentId2,
        profile_id: profileId2,
        nim: cleanNim,
        full_name: input.fullName,
        faculty: input.faculty,
        study_program: input.studyProgram,
        cohort_year: input.cohortYear,
        pic_hash: picHash,
        total_points: 0,
        created_at: now,
        updated_at: now
      });
      if (sErr) {
        await this.supabase.from("profiles").delete().eq("id", profileId2);
        if (/duplicate key/i.test(sErr.message)) {
          throw new Error("NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda.");
        }
        throw new Error(sErr.message);
      }
      return await this.getAuthUserByProfileId(profileId2);
    }
    const db = this.sqlite;
    const dup = db.prepare("SELECT id FROM profiles WHERE LOWER(identifier) = LOWER(?) UNION SELECT id FROM students WHERE LOWER(nim) = LOWER(?)").get(cleanNim, cleanNim);
    if (dup) {
      throw new Error("NIM sudah terdaftar. Silakan masuk menggunakan NIM dan PIC Anda, atau gunakan fitur Lupa PIC.");
    }
    const profileId = crypto2.randomUUID();
    const studentId = crypto2.randomUUID();
    db.exec("BEGIN");
    try {
      db.prepare(`
        INSERT INTO profiles (id, identifier, role, full_name, email, registered_via, is_active, created_at, updated_at)
        VALUES (?, ?, 'student', ?, ?, 'self_register', 1, ?, ?)
      `).run(profileId, cleanNim, input.fullName, cleanEmail, now, now);
      db.prepare(`
        INSERT INTO students (id, profile_id, nim, full_name, faculty, study_program, cohort_year, pic_hash, total_points, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `).run(studentId, profileId, cleanNim, input.fullName, input.faculty, input.studyProgram, input.cohortYear, picHash, now, now);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return await this.getAuthUserByProfileId(profileId);
  }
  async updateStudent(studentId, input) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data: st2 } = await this.supabase.from("students").select("profile_id").eq("id", studentId).single();
      if (!st2) throw new Error("Mahasiswa tidak ditemukan.");
      await this.supabase.from("profiles").update({
        full_name: input.fullName,
        email: input.email ?? null,
        is_active: input.isActive ?? true,
        updated_at: now
      }).eq("id", st2.profile_id);
      const updatePayload = {
        full_name: input.fullName,
        faculty: input.faculty,
        study_program: input.studyProgram,
        cohort_year: input.cohortYear,
        updated_at: now
      };
      if (input.newPic?.trim()) {
        updatePayload.pic_hash = hashSecret(input.newPic.trim());
        updatePayload.recovery_requested_at = null;
        updatePayload.recovery_note = null;
      }
      await this.supabase.from("students").update(updatePayload).eq("id", studentId);
      return await this.getStudentByProfileId(st2.profile_id);
    }
    const db = this.sqlite;
    const st = db.prepare("SELECT profile_id FROM students WHERE id = ?").get(studentId);
    if (!st) throw new Error("Mahasiswa tidak ditemukan.");
    db.exec("BEGIN");
    try {
      db.prepare("UPDATE profiles SET full_name = ?, email = ?, is_active = ?, updated_at = ? WHERE id = ?").run(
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
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return await this.getStudentByProfileId(st.profile_id);
  }
  async deleteStudent(studentId) {
    if (this.supabase) {
      const { data: st2 } = await this.supabase.from("students").select("profile_id").eq("id", studentId).maybeSingle();
      if (!st2) throw new Error("Mahasiswa tidak ditemukan.");
      await this.supabase.from("profiles").delete().eq("id", st2.profile_id);
      return;
    }
    const db = this.sqlite;
    const st = db.prepare("SELECT profile_id FROM students WHERE id = ?").get(studentId);
    if (!st) throw new Error("Mahasiswa tidak ditemukan.");
    db.prepare("DELETE FROM profiles WHERE id = ?").run(st.profile_id);
  }
  // ==================== CATEGORIES ====================
  async listCategories(onlyActive = false) {
    if (this.supabase) {
      let q = this.supabase.from("skpi_categories").select("*").order("sort_order", { ascending: true });
      if (onlyActive) q = q.eq("is_active", true);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data || [];
    }
    const db = this.sqlite;
    const rows = onlyActive ? db.prepare("SELECT * FROM skpi_categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC").all() : db.prepare("SELECT * FROM skpi_categories ORDER BY sort_order ASC, name ASC").all();
    return rows.map((r) => ({ ...r, is_active: r.is_active === 1 }));
  }
  async createCategory(input) {
    const id = crypto2.randomUUID();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase.from("skpi_categories").insert({
        id,
        code: input.code.toUpperCase(),
        name: input.name,
        description: input.description,
        sort_order: input.sortOrder,
        is_active: input.isActive,
        created_at: now,
        updated_at: now
      }).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const db = this.sqlite;
    db.prepare(`
      INSERT INTO skpi_categories (id, code, name, description, is_active, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.code.toUpperCase(), input.name, input.description, input.isActive ? 1 : 0, input.sortOrder, now, now);
    const row = db.prepare("SELECT * FROM skpi_categories WHERE id = ?").get(id);
    return { ...row, is_active: row.is_active === 1 };
  }
  async updateCategory(id, input) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase.from("skpi_categories").update({
        code: input.code.toUpperCase(),
        name: input.name,
        description: input.description,
        sort_order: input.sortOrder,
        is_active: input.isActive,
        updated_at: now
      }).eq("id", id).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const db = this.sqlite;
    db.prepare(`
      UPDATE skpi_categories
      SET code = ?, name = ?, description = ?, is_active = ?, sort_order = ?, updated_at = ?
      WHERE id = ?
    `).run(input.code.toUpperCase(), input.name, input.description, input.isActive ? 1 : 0, input.sortOrder, now, id);
    const row = db.prepare("SELECT * FROM skpi_categories WHERE id = ?").get(id);
    return { ...row, is_active: row.is_active === 1 };
  }
  async deleteCategory(id) {
    if (this.supabase) {
      const { count } = await this.supabase.from("skpi_activities").select("*", { count: "exact", head: true }).eq("category_id", id);
      if ((count ?? 0) > 0) throw new Error("Kategori sedang digunakan pada aktivitas mahasiswa. Nonaktifkan kategori sebagai gantinya.");
      const { error } = await this.supabase.from("skpi_categories").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return;
    }
    const db = this.sqlite;
    const used = db.prepare("SELECT COUNT(*) as cnt FROM skpi_activities WHERE category_id = ?").get(id);
    if (used.cnt > 0) throw new Error("Kategori sedang digunakan pada aktivitas mahasiswa. Nonaktifkan kategori sebagai gantinya.");
    db.prepare("DELETE FROM skpi_categories WHERE id = ?").run(id);
  }
  // ==================== POINT RULES ====================
  async listPointRules() {
    if (this.supabase) {
      const { data, error } = await this.supabase.from("skpi_point_rules").select("*, skpi_categories(name)").order("level", { ascending: true });
      if (error) throw new Error(error.message);
      return (data || []).map((r) => ({
        ...r,
        category_name: r.skpi_categories?.name || ""
      }));
    }
    const db = this.sqlite;
    const rows = db.prepare(`
        SELECT r.*, c.name as category_name
        FROM skpi_point_rules r
        JOIN skpi_categories c ON c.id = r.category_id
        ORDER BY c.sort_order ASC, r.level ASC, r.base_points DESC
      `).all();
    return rows.map((r) => ({ ...r, is_active: r.is_active === 1 }));
  }
  async createPointRule(input) {
    const id = crypto2.randomUUID();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase.from("skpi_point_rules").insert({
        id,
        category_id: input.categoryId,
        level: input.level,
        achievement_type: input.achievementType,
        base_points: input.basePoints,
        criteria_notes: input.criteriaNotes,
        is_active: input.isActive,
        created_at: now,
        updated_at: now
      }).select("*, skpi_categories(name)").single();
      if (error) throw new Error(error.message);
      return {
        ...data,
        category_name: data.skpi_categories?.name || ""
      };
    }
    const db = this.sqlite;
    db.prepare(`
      INSERT INTO skpi_point_rules (id, category_id, level, achievement_type, base_points, criteria_notes, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.categoryId, input.level, input.achievementType, input.basePoints, input.criteriaNotes, input.isActive ? 1 : 0, now, now);
    const row = db.prepare("SELECT r.*, c.name as category_name FROM skpi_point_rules r JOIN skpi_categories c ON c.id = r.category_id WHERE r.id = ?").get(id);
    return { ...row, is_active: row.is_active === 1 };
  }
  async updatePointRule(id, input) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase.from("skpi_point_rules").update({
        category_id: input.categoryId,
        level: input.level,
        achievement_type: input.achievementType,
        base_points: input.basePoints,
        criteria_notes: input.criteriaNotes,
        is_active: input.isActive,
        updated_at: now
      }).eq("id", id).select("*, skpi_categories(name)").single();
      if (error) throw new Error(error.message);
      return {
        ...data,
        category_name: data.skpi_categories?.name || ""
      };
    }
    const db = this.sqlite;
    db.prepare(`
      UPDATE skpi_point_rules
      SET category_id = ?, level = ?, achievement_type = ?, base_points = ?, criteria_notes = ?, is_active = ?, updated_at = ?
      WHERE id = ?
    `).run(input.categoryId, input.level, input.achievementType, input.basePoints, input.criteriaNotes, input.isActive ? 1 : 0, now, id);
    const row = db.prepare("SELECT r.*, c.name as category_name FROM skpi_point_rules r JOIN skpi_categories c ON c.id = r.category_id WHERE r.id = ?").get(id);
    return { ...row, is_active: row.is_active === 1 };
  }
  async deletePointRule(id) {
    if (this.supabase) {
      const { error } = await this.supabase.from("skpi_point_rules").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return;
    }
    this.sqlite.prepare("DELETE FROM skpi_point_rules WHERE id = ?").run(id);
  }
  // ==================== ACTIVITIES & DOCUMENTS ====================
  async listActivities(filters) {
    if (this.supabase) {
      let query = this.supabase.from("skpi_activities").select(`
          *,
          students!inner(nim, full_name, faculty, study_program, cohort_year),
          skpi_categories!inner(name),
          skpi_documents(*),
          skpi_verifications(*, admins(full_name))
        `).order("created_at", { ascending: false });
      if (filters?.studentId) query = query.eq("student_id", filters.studentId);
      if (filters?.status) query = query.eq("status", filters.status);
      if (filters?.faculty) query = query.eq("students.faculty", filters.faculty);
      if (filters?.studyProgram) query = query.eq("students.study_program", filters.studyProgram);
      if (filters?.cohortYear) query = query.eq("students.cohort_year", filters.cohortYear);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((row) => {
        const st = row.students;
        const cat = row.skpi_categories;
        const docs2 = row.skpi_documents || [];
        const vers2 = (row.skpi_verifications || []).map((v) => ({
          ...v,
          admin_name: v.admins?.full_name || "Admin SKPI"
        }));
        return {
          ...row,
          student_nim: st?.nim,
          student_name: st?.full_name,
          student_faculty: st?.faculty,
          student_prodi: st?.study_program,
          student_cohort: st?.cohort_year,
          category_name: cat?.name,
          documents: docs2,
          verifications: vers2.sort((a, b) => b.created_at.localeCompare(a.created_at))
        };
      });
    }
    const db = this.sqlite;
    const clauses = [];
    const params = [];
    if (filters?.studentId) {
      clauses.push("a.student_id = ?");
      params.push(filters.studentId);
    }
    if (filters?.status) {
      clauses.push("a.status = ?");
      params.push(filters.status);
    }
    if (filters?.faculty) {
      clauses.push("s.faculty = ?");
      params.push(filters.faculty);
    }
    if (filters?.studyProgram) {
      clauses.push("s.study_program = ?");
      params.push(filters.studyProgram);
    }
    if (filters?.cohortYear) {
      clauses.push("s.cohort_year = ?");
      params.push(filters.cohortYear);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const activities = db.prepare(`
        SELECT a.*, s.nim as student_nim, s.full_name as student_name, s.faculty as student_faculty,
               s.study_program as student_prodi, s.cohort_year as student_cohort, c.name as category_name
        FROM skpi_activities a
        JOIN students s ON s.id = a.student_id
        JOIN skpi_categories c ON c.id = a.category_id
        ${whereSql}
        ORDER BY a.created_at DESC
      `).all(...params);
    if (activities.length === 0) return [];
    const docs = db.prepare("SELECT * FROM skpi_documents ORDER BY created_at DESC").all();
    const vers = db.prepare(`
        SELECT v.*, ad.full_name as admin_name
        FROM skpi_verifications v
        LEFT JOIN admins ad ON ad.id = v.admin_id
        ORDER BY v.created_at DESC
      `).all();
    const docsMap = /* @__PURE__ */ new Map();
    for (const d of docs) {
      const list = docsMap.get(d.activity_id) ?? [];
      list.push(d);
      docsMap.set(d.activity_id, list);
    }
    const versMap = /* @__PURE__ */ new Map();
    for (const v of vers) {
      const list = versMap.get(v.activity_id) ?? [];
      list.push(v);
      versMap.set(v.activity_id, list);
    }
    return activities.map((a) => ({
      ...a,
      documents: docsMap.get(a.id) ?? [],
      verifications: versMap.get(a.id) ?? []
    }));
  }
  async getActivityById(activityId) {
    const all = await this.listActivities();
    return all.find((a) => a.id === activityId) ?? null;
  }
  async createActivity(input) {
    const id = crypto2.randomUUID();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { error } = await this.supabase.from("skpi_activities").insert({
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
        status: "pending",
        awarded_points: 0,
        latest_admin_note: "",
        created_at: now,
        updated_at: now
      });
      if (error) throw new Error(error.message);
      return await this.getActivityById(id);
    }
    const db = this.sqlite;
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
    return await this.getActivityById(id);
  }
  async updateStudentActivity(activityId, studentId, input) {
    const existing = await this.getActivityById(activityId);
    if (!existing || existing.student_id !== studentId) {
      throw new Error("Aktivitas tidak ditemukan.");
    }
    if (existing.status !== "pending" && existing.status !== "revision_required") {
      throw new Error("Aktivitas yang sudah diverifikasi tidak dapat diubah.");
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { error } = await this.supabase.from("skpi_activities").update({
        category_id: input.categoryId,
        title: input.title,
        organizer: input.organizer,
        activity_date: input.activityDate,
        certificate_number: input.certificateNumber,
        level: input.level,
        achievement_type: input.achievementType,
        description: input.description,
        status: "pending",
        awarded_points: 0,
        updated_at: now
      }).eq("id", activityId).eq("student_id", studentId);
      if (error) throw new Error(error.message);
      return await this.getActivityById(activityId);
    }
    const db = this.sqlite;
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
    return await this.getActivityById(activityId);
  }
  async deleteStudentActivity(activityId, studentId) {
    const existing = await this.getActivityById(activityId);
    if (!existing || existing.student_id !== studentId) {
      throw new Error("Aktivitas tidak ditemukan.");
    }
    if (existing.status !== "pending" && existing.status !== "revision_required") {
      throw new Error("Hanya aktivitas berstatus Menunggu atau Perlu Perbaikan yang dapat dihapus.");
    }
    for (const doc of existing.documents || []) {
      await this.deleteDocumentFile(doc);
    }
    if (this.supabase) {
      const { error } = await this.supabase.from("skpi_activities").delete().eq("id", activityId).eq("student_id", studentId);
      if (error) throw new Error(error.message);
      return;
    }
    this.sqlite.prepare("DELETE FROM skpi_activities WHERE id = ? AND student_id = ?").run(activityId, studentId);
  }
  async recalculateStudentPoints(studentId) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { data, error } = await this.supabase.from("skpi_activities").select("awarded_points").eq("student_id", studentId).eq("status", "approved");
      if (error) throw new Error(error.message);
      const total = (data || []).reduce((sum, item) => sum + (Number(item.awarded_points) || 0), 0);
      await this.supabase.from("students").update({ total_points: total, updated_at: now }).eq("id", studentId);
      return total;
    }
    const db = this.sqlite;
    const sumRow = db.prepare("SELECT COALESCE(SUM(awarded_points), 0) as total FROM skpi_activities WHERE student_id = ? AND status = 'approved'").get(studentId);
    db.prepare("UPDATE students SET total_points = ?, updated_at = ? WHERE id = ?").run(sumRow.total, now, studentId);
    return sumRow.total;
  }
  async verifyActivity(input) {
    const existing = await this.getActivityById(input.activityId);
    if (!existing) throw new Error("Aktivitas tidak ditemukan.");
    const effectivePoints = input.newStatus === "approved" ? Math.max(0, Math.round(input.awardedPoints)) : 0;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const verificationId = crypto2.randomUUID();
    if (this.supabase) {
      const { error: uErr } = await this.supabase.from("skpi_activities").update({
        status: input.newStatus,
        awarded_points: effectivePoints,
        latest_admin_note: input.notes,
        verified_by: input.adminId,
        verified_at: now,
        updated_at: now
      }).eq("id", input.activityId);
      if (uErr) throw new Error(uErr.message);
      const { error: vErr } = await this.supabase.from("skpi_verifications").insert({
        id: verificationId,
        activity_id: input.activityId,
        admin_id: input.adminId,
        previous_status: existing.status,
        new_status: input.newStatus,
        points_assigned: effectivePoints,
        notes: input.notes,
        created_at: now
      });
      if (vErr) throw new Error(vErr.message);
      await this.recalculateStudentPoints(existing.student_id);
      return await this.getActivityById(input.activityId);
    }
    const db = this.sqlite;
    db.exec("BEGIN");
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
      const sumRow = db.prepare("SELECT COALESCE(SUM(awarded_points), 0) as total FROM skpi_activities WHERE student_id = ? AND status = 'approved'").get(existing.student_id);
      db.prepare("UPDATE students SET total_points = ?, updated_at = ? WHERE id = ?").run(sumRow.total, now, existing.student_id);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return await this.getActivityById(input.activityId);
  }
  // ==================== DOCUMENT STORAGE ====================
  async saveActivityDocument(input) {
    const extMap = {
      "application/pdf": ".pdf",
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp"
    };
    const ext = extMap[input.mimeType];
    if (!ext) throw new Error("Format file harus PDF, JPG, PNG, atau WEBP.");
    const docId = crypto2.randomUUID();
    const safeStoragePath = `${input.studentId}/${docId}${ext}`;
    const cleanFileName = path.basename(input.originalName).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || `dokumen${ext}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const { error: upErr } = await this.supabase.storage.from(this.storageBucket).upload(safeStoragePath, input.buffer, { contentType: input.mimeType, upsert: false });
      if (upErr) throw new Error(`Gagal unggah ke Supabase Storage: ${upErr.message}`);
      const { data, error: dbErr } = await this.supabase.from("skpi_documents").insert({
        id: docId,
        activity_id: input.activityId,
        storage_path: safeStoragePath,
        file_name: cleanFileName,
        mime_type: input.mimeType,
        file_size: input.buffer.length,
        uploaded_by: input.uploadedByProfileId,
        created_at: now
      }).select().single();
      if (dbErr) throw new Error(dbErr.message);
      return data;
    }
    const fullPath = resolveSafeUploadPath(safeStoragePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, input.buffer);
    const db = this.sqlite;
    db.prepare(`
      INSERT INTO skpi_documents (id, activity_id, storage_path, file_name, mime_type, file_size, uploaded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(docId, input.activityId, safeStoragePath, cleanFileName, input.mimeType, input.buffer.length, input.uploadedByProfileId, now);
    return db.prepare("SELECT * FROM skpi_documents WHERE id = ?").get(docId);
  }
  async getDocumentRecord(documentId) {
    if (this.supabase) {
      const { data } = await this.supabase.from("skpi_documents").select("*, skpi_activities!inner(student_id)").eq("id", documentId).maybeSingle();
      if (!data) return null;
      return {
        ...data,
        student_id: data.skpi_activities.student_id
      };
    }
    const db = this.sqlite;
    const row = db.prepare(`
        SELECT d.*, a.student_id
        FROM skpi_documents d
        JOIN skpi_activities a ON a.id = d.activity_id
        WHERE d.id = ?
      `).get(documentId);
    return row ?? null;
  }
  async readDocumentBuffer(doc) {
    if (this.supabase) {
      const { data, error } = await this.supabase.storage.from(this.storageBucket).download(doc.storage_path);
      if (error || !data) throw new Error("Berkas tidak ditemukan di penyimpanan.");
      const arrayBuf = await data.arrayBuffer();
      return Buffer.from(arrayBuf);
    }
    const fullPath = resolveSafeUploadPath(doc.storage_path);
    if (!fs.existsSync(fullPath)) throw new Error("Berkas tidak ditemukan di penyimpanan.");
    return fs.readFileSync(fullPath);
  }
  async deleteDocumentFile(doc) {
    if (this.supabase) {
      await this.supabase.storage.from(this.storageBucket).remove([doc.storage_path]);
      return;
    }
    try {
      const fullPath = resolveSafeUploadPath(doc.storage_path);
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } catch {
    }
  }
  async deleteDocument(documentId, studentId) {
    const doc = await this.getDocumentRecord(documentId);
    if (!doc) throw new Error("Dokumen tidak ditemukan.");
    if (studentId && doc.student_id !== studentId) throw new Error("Akses ditolak.");
    await this.deleteDocumentFile(doc);
    if (this.supabase) {
      await this.supabase.from("skpi_documents").delete().eq("id", documentId);
      return;
    }
    this.sqlite.prepare("DELETE FROM skpi_documents WHERE id = ?").run(documentId);
  }
  // ==================== SETTINGS & SUMMARY ====================
  async listSettings() {
    if (this.supabase) {
      const { data } = await this.supabase.from("skpi_settings").select("*").order("key");
      return data || [];
    }
    return this.sqlite.prepare("SELECT key, value, description, updated_at FROM skpi_settings ORDER BY key").all();
  }
  async updateSetting(key, value, updatedByProfileId, description) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (this.supabase) {
      const payload = { key, value, updated_by: updatedByProfileId, updated_at: now };
      if (typeof description === "string") payload.description = description;
      const { data, error } = await this.supabase.from("skpi_settings").upsert(payload, { onConflict: "key" }).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const db = this.sqlite;
    db.prepare(`
      INSERT INTO skpi_settings (key, value, description, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        description = CASE WHEN excluded.description != '' THEN excluded.description ELSE skpi_settings.description END,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `).run(key, value, description ?? "", updatedByProfileId, now);
    return db.prepare("SELECT key, value, description, updated_at FROM skpi_settings WHERE key = ?").get(key);
  }
  async getSettingValue(key) {
    if (this.supabase) {
      const { data } = await this.supabase.from("skpi_settings").select("value").eq("key", key).maybeSingle();
      return data?.value ?? null;
    }
    const row = this.sqlite.prepare("SELECT value FROM skpi_settings WHERE key = ?").get(key);
    return row?.value ?? null;
  }
  async removeStoredFaviconIfPresent() {
    const oldPath = await this.getSettingValue("favicon_storage_path");
    if (!oldPath) return;
    if (this.supabase) {
      await this.supabase.storage.from(this.storageBucket).remove([oldPath]);
      return;
    }
    try {
      const fullPath = resolveSafeUploadPath(oldPath);
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } catch {
    }
  }
  async saveSystemFaviconUrl(url, updatedByProfileId) {
    await this.removeStoredFaviconIfPresent();
    await this.updateSetting("favicon_storage_path", "", updatedByProfileId, "Path berkas favicon yang diunggah");
    await this.updateSetting("favicon_mime_type", "", updatedByProfileId, "Tipe MIME berkas favicon yang diunggah");
    await this.updateSetting("favicon_url", url, updatedByProfileId, "URL atau path favicon aplikasi SKPI UMM");
    return url;
  }
  async saveSystemFaviconUpload(input) {
    const extMap = {
      "image/png": ".png",
      "image/jpeg": ".jpg",
      "image/webp": ".webp",
      "image/x-icon": ".ico",
      "image/vnd.microsoft.icon": ".ico",
      "image/svg+xml": ".svg"
    };
    const ext = extMap[input.mimeType];
    if (!ext) {
      throw new Error("Format favicon harus PNG, JPG, WEBP, ICO, atau SVG.");
    }
    const storagePath = `system/favicon-${Date.now()}${ext}`;
    if (this.supabase) {
      const { error: upErr } = await this.supabase.storage.from(this.storageBucket).upload(storagePath, input.buffer, { contentType: input.mimeType, upsert: true });
      if (upErr) throw new Error(`Gagal mengunggah favicon ke Supabase Storage: ${upErr.message}`);
    } else {
      const fullPath = resolveSafeUploadPath(storagePath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, input.buffer);
    }
    await this.removeStoredFaviconIfPresent();
    const publicUrl = `/api/public/favicon?v=${Date.now()}`;
    await this.updateSetting("favicon_storage_path", storagePath, input.updatedByProfileId, "Path berkas favicon yang diunggah");
    await this.updateSetting("favicon_mime_type", input.mimeType, input.updatedByProfileId, "Tipe MIME berkas favicon yang diunggah");
    await this.updateSetting("favicon_url", publicUrl, input.updatedByProfileId, "URL atau path favicon aplikasi SKPI UMM");
    return publicUrl;
  }
  async readSystemFaviconFile() {
    const storagePath = await this.getSettingValue("favicon_storage_path");
    if (!storagePath) return null;
    const mimeType = await this.getSettingValue("favicon_mime_type") || "image/png";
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
  async resetSystemFavicon(updatedByProfileId) {
    return this.saveSystemFaviconUrl("/favicon.svg", updatedByProfileId);
  }
  async getAdminDashboardSummary() {
    if (this.supabase) {
      const [studentsRes, activitiesRes, recoveryRes] = await Promise.all([
        this.supabase.from("students").select("*", { count: "exact", head: true }),
        this.supabase.from("skpi_activities").select("status"),
        this.supabase.from("students").select("*", { count: "exact", head: true }).not("recovery_requested_at", "is", null)
      ]);
      const acts = activitiesRes.data || [];
      return {
        totalStudents: studentsRes.count ?? 0,
        totalActivities: acts.length,
        pendingActivities: acts.filter((a) => a.status === "pending").length,
        approvedActivities: acts.filter((a) => a.status === "approved").length,
        rejectedOrRevisionActivities: acts.filter((a) => a.status === "rejected" || a.status === "revision_required").length,
        recoveryRequestsCount: recoveryRes.count ?? 0
      };
    }
    const db = this.sqlite;
    const stCount = db.prepare("SELECT COUNT(*) as cnt FROM students").get().cnt;
    const recCount = db.prepare("SELECT COUNT(*) as cnt FROM students WHERE recovery_requested_at IS NOT NULL").get().cnt;
    const actRows = db.prepare("SELECT status, COUNT(*) as cnt FROM skpi_activities GROUP BY status").all();
    let total = 0;
    let pending = 0;
    let approved = 0;
    let rejectedOrRev = 0;
    for (const r of actRows) {
      total += r.cnt;
      if (r.status === "pending") pending += r.cnt;
      else if (r.status === "approved") approved += r.cnt;
      else rejectedOrRev += r.cnt;
    }
    return {
      totalStudents: stCount,
      totalActivities: total,
      pendingActivities: pending,
      approvedActivities: approved,
      rejectedOrRevisionActivities: rejectedOrRev,
      recoveryRequestsCount: recCount
    };
  }
};
var skpiRepo = new SkpiRepository();

// server/app.ts
var ALLOWED_MIME_TYPES = /* @__PURE__ */ new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
var AVATAR_MIME_TYPES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp"]);
var FAVICON_MIME_TYPES = /* @__PURE__ */ new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/svg+xml"
]);
var VALID_LEVELS = /* @__PURE__ */ new Set(["universitas", "regional", "nasional", "internasional"]);
var upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error("Format dokumen harus PDF, JPG, PNG, atau WEBP (maks. 5 MB)."));
      return;
    }
    cb(null, true);
  }
});
var avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!AVATAR_MIME_TYPES.has(file.mimetype)) {
      cb(new Error("Foto profil harus berformat PNG, JPG, atau WEBP (maks. 2 MB)."));
      return;
    }
    cb(null, true);
  }
});
var faviconUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!FAVICON_MIME_TYPES.has(file.mimetype)) {
      cb(new Error("Format favicon harus PNG, JPG, WEBP, ICO, atau SVG (maks. 1 MB)."));
      return;
    }
    cb(null, true);
  }
});
var profileSubscribers = /* @__PURE__ */ new Map();
async function notifyProfileSubscribers(profileId) {
  const listeners = profileSubscribers.get(profileId);
  if (!listeners || listeners.size === 0) return;
  try {
    const freshUser = await skpiRepo.getAuthUserByProfileId(profileId);
    if (!freshUser) return;
    for (const emit of listeners) {
      try {
        emit(freshUser);
      } catch {
      }
    }
  } catch {
  }
}
function validateFaviconUrlInput(rawUrl) {
  if (typeof rawUrl !== "string") throw new Error("URL favicon wajib diisi.");
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    throw new Error("URL favicon harus antara 1 hingga 500 karakter.");
  }
  if (trimmed === "/favicon.svg" || trimmed.startsWith("/api/public/favicon")) {
    return trimmed;
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Format URL favicon tidak valid. Gunakan URL http:// atau https:// yang benar.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("URL favicon hanya mendukung protokol http:// atau https://.");
  }
  return parsed.toString();
}
function assertSafeSvgBuffer(buf) {
  const text = buf.toString("utf8");
  if (!/<svg[\s>]/i.test(text)) {
    throw new Error("Berkas SVG tidak valid.");
  }
  if (/<script[\s>]|<foreignObject[\s>]|<iframe[\s>]|<object[\s>]|<embed[\s>]|on[a-z]+\s*=|javascript\s*:/i.test(text)) {
    throw new Error("Berkas SVG mengandung elemen aktif atau skrip yang tidak diizinkan.");
  }
}
function getClientKey(req, identifier) {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || "unknown";
  return `${ip}:${identifier.toLowerCase()}`;
}
async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Sesi tidak ditemukan. Silakan login kembali." });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Sesi telah kedaluwarsa atau tidak valid. Silakan login kembali." });
    return;
  }
  try {
    const user = await skpiRepo.getAuthUserByProfileId(payload.profileId);
    if (!user || user.role !== payload.role) {
      res.status(401).json({ error: "Akun tidak aktif atau akses ditolak." });
      return;
    }
    req.auth = user;
    next();
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memverifikasi sesi." });
  }
}
function requireAdmin(req, res, next) {
  if (!req.auth || req.auth.role !== "admin" || !req.auth.admin) {
    res.status(403).json({ error: "Akses khusus Administrator SKPI." });
    return;
  }
  next();
}
function requireStudent(req, res, next) {
  if (!req.auth || req.auth.role !== "student" || !req.auth.student) {
    res.status(403).json({ error: "Akses khusus Mahasiswa SKPI." });
    return;
  }
  next();
}
function validateNonEmptyString(val, label, min = 1, max = 300) {
  if (typeof val !== "string") throw new Error(`${label} wajib diisi.`);
  const trimmed = val.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new Error(`${label} harus antara ${min} hingga ${max} karakter.`);
  }
  return trimmed;
}
function createApiApp() {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "2mb" }));
  app.get("/api/bootstrap", async (_req, res) => {
    try {
      const status = await skpiRepo.getBootstrapStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat status sistem." });
    }
  });
  app.get("/api/public/favicon", async (_req, res) => {
    try {
      const file = await skpiRepo.readSystemFaviconFile();
      if (file) {
        res.setHeader("Content-Type", file.mimeType);
        res.setHeader("Cache-Control", "public, max-age=300");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
        res.send(file.buffer);
        return;
      }
      res.redirect("/favicon.svg");
    } catch {
      res.redirect("/favicon.svg");
    }
  });
  app.get("/api/public/avatar/:profileId", async (req, res) => {
    try {
      const file = await skpiRepo.readProfileAvatarFile(String(req.params.profileId));
      if (!file) {
        res.status(404).end();
        return;
      }
      res.setHeader("Content-Type", file.mimeType);
      res.setHeader("Cache-Control", "public, max-age=300");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(file.buffer);
    } catch {
      res.status(404).end();
    }
  });
  app.post("/api/auth/setup-admin", async (req, res) => {
    try {
      const nidnNip = validateNonEmptyString(req.body?.nidnNip, "NIDN/NIP", 5, 30);
      const fullName = validateNonEmptyString(req.body?.fullName, "Nama Lengkap Admin", 3, 120);
      const unitName = validateNonEmptyString(req.body?.unitName || "Biro Kemahasiswaan dan Alumni (BKA) UMM", "Unit Kerja", 2, 120);
      const password = validateNonEmptyString(req.body?.password, "Password", 8, 100);
      const user = await skpiRepo.setupFirstAdmin({ nidnNip, fullName, unitName, password });
      const token = signSessionToken(user.profileId, user.role);
      res.status(201).json({ token, user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal membuat akun admin awal." });
    }
  });
  app.post("/api/auth/login", async (req, res) => {
    try {
      const loginType = req.body?.loginType;
      const identifier = typeof req.body?.identifier === "string" ? req.body.identifier.trim() : "";
      const secret = typeof req.body?.secret === "string" ? req.body.secret : "";
      if (loginType !== "student" && loginType !== "admin" || !identifier || !secret) {
        res.status(400).json({ error: "Identitas dan kode autentikasi wajib diisi." });
        return;
      }
      const rateKey = getClientKey(req, `${loginType}:${identifier}`);
      const limitCheck = checkRateLimit(rateKey);
      if (!limitCheck.allowed) {
        res.status(429).json({
          error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${limitCheck.retryAfterSeconds} detik.`
        });
        return;
      }
      const user = loginType === "student" ? await skpiRepo.authenticateStudent(identifier, secret) : await skpiRepo.authenticateAdmin(identifier, secret);
      if (!user) {
        recordAuthFailure(rateKey);
        res.status(401).json({
          error: loginType === "student" ? "NIM atau PIC tidak sesuai, atau akun mahasiswa belum diaktifkan." : "NIDN/NIP atau password admin tidak sesuai."
        });
        return;
      }
      clearAuthFailures(rateKey);
      const token = signSessionToken(user.profileId, user.role);
      res.json({ token, user });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Terjadi kesalahan saat proses login." });
    }
  });
  app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.auth });
  });
  app.post("/api/auth/recovery/student", async (req, res) => {
    try {
      const nim = validateNonEmptyString(req.body?.nim, "NIM", 5, 30);
      const note = validateNonEmptyString(req.body?.note || "Permintaan reset PIC oleh mahasiswa", "Keterangan", 3, 250);
      const rateKey = getClientKey(req, `rec:${nim}`);
      const limit = checkRateLimit(rateKey);
      if (!limit.allowed) {
        res.status(429).json({ error: `Terlalu banyak permintaan pemulihan. Tunggu ${limit.retryAfterSeconds} detik.` });
        return;
      }
      recordAuthFailure(rateKey);
      await skpiRepo.requestStudentPicRecovery(nim, note);
      res.json({
        message: "Permintaan pemulihan PIC telah dicatat. Jika NIM terdaftar, Administrator BKA akan menerbitkan PIC baru untuk akun Anda."
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal mengirim permintaan pemulihan." });
    }
  });
  app.post("/api/auth/register/student", async (req, res) => {
    const rawNim = typeof req.body?.nim === "string" ? req.body.nim.trim() : "";
    const rateKey = getClientKey(req, `reg:${rawNim || "anon"}`);
    const limit = checkRateLimit(rateKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Terlalu banyak percobaan pendaftaran. Silakan coba lagi dalam ${limit.retryAfterSeconds} detik.`
      });
      return;
    }
    try {
      const nim = validateNonEmptyString(req.body?.nim, "NIM", 5, 30);
      if (!/^[a-zA-Z0-9._-]+$/.test(nim)) {
        throw new Error("NIM hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.");
      }
      const fullName = validateNonEmptyString(req.body?.fullName, "Nama Lengkap", 3, 120);
      const faculty = validateNonEmptyString(req.body?.faculty, "Fakultas", 2, 120);
      const studyProgram = validateNonEmptyString(req.body?.studyProgram, "Program Studi", 2, 120);
      const cohortYear = Number(req.body?.cohortYear);
      if (!Number.isInteger(cohortYear) || cohortYear < 2e3 || cohortYear > 2100) {
        throw new Error("Tahun angkatan tidak valid (2000\u20132100).");
      }
      const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim() : "";
      let email;
      if (rawEmail) {
        if (rawEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          throw new Error("Format alamat email tidak valid.");
        }
        email = rawEmail;
      }
      const pic = typeof req.body?.pic === "string" ? req.body.pic : "";
      if (pic.length < 4 || pic.length > 60) {
        throw new Error("PIC harus antara 4 hingga 60 karakter.");
      }
      const user = await skpiRepo.registerStudentSelf({
        nim,
        fullName,
        faculty,
        studyProgram,
        cohortYear,
        email,
        pic
      });
      clearAuthFailures(rateKey);
      const token = signSessionToken(user.profileId, "student");
      res.status(201).json({ token, user });
    } catch (err) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal mendaftarkan akun mahasiswa." });
    }
  });
  app.get("/api/profile/stream", requireAuth, (req, res) => {
    if (process.env.VERCEL) {
      res.status(204).end();
      return;
    }
    const profileId = req.auth.profileId;
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const sendUser = (user) => {
      res.write(`event: profile
data: ${JSON.stringify({ user })}

`);
    };
    sendUser(req.auth);
    let listeners = profileSubscribers.get(profileId);
    if (!listeners) {
      listeners = /* @__PURE__ */ new Set();
      profileSubscribers.set(profileId, listeners);
    }
    listeners.add(sendUser);
    const heartbeat = setInterval(() => {
      res.write(": ping\n\n");
    }, 25e3);
    req.on("close", () => {
      clearInterval(heartbeat);
      listeners?.delete(sendUser);
      if (listeners && listeners.size === 0) {
        profileSubscribers.delete(profileId);
      }
    });
  });
  app.put("/api/profile", requireAuth, async (req, res) => {
    try {
      const auth = req.auth;
      const fullName = validateNonEmptyString(req.body?.fullName, "Nama Lengkap", 3, 120);
      const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim() : "";
      let email = null;
      if (rawEmail) {
        if (rawEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          throw new Error("Format alamat email tidak valid.");
        }
        email = rawEmail;
      }
      const rawPhone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
      let phone = null;
      if (rawPhone) {
        if (rawPhone.length > 30 || !/^[0-9+\-\s()]+$/.test(rawPhone)) {
          throw new Error("Nomor telepon hanya boleh berisi angka, spasi, +, -, atau tanda kurung.");
        }
        phone = rawPhone;
      }
      const rawBio = typeof req.body?.bio === "string" ? req.body.bio.trim().slice(0, 300) : "";
      const bio = rawBio || null;
      let avatarUrl = void 0;
      if (req.body?.avatarUrl !== void 0) {
        const rawAvatar = typeof req.body.avatarUrl === "string" ? req.body.avatarUrl.trim() : "";
        if (!rawAvatar) {
          avatarUrl = null;
        } else if (rawAvatar.startsWith("/api/public/avatar/")) {
          avatarUrl = rawAvatar;
        } else {
          avatarUrl = validateFaviconUrlInput(rawAvatar);
        }
      }
      if (auth.role === "student" && auth.student) {
        const faculty = validateNonEmptyString(req.body?.faculty, "Fakultas", 2, 120);
        const studyProgram = validateNonEmptyString(req.body?.studyProgram, "Program Studi", 2, 120);
        const cohortYear = Number(req.body?.cohortYear);
        if (!Number.isInteger(cohortYear) || cohortYear < 2e3 || cohortYear > 2100) {
          throw new Error("Angkatan harus berupa tahun yang valid.");
        }
        const user = await skpiRepo.updateOwnStudentProfile(auth.profileId, auth.student.id, {
          fullName,
          email,
          phone,
          bio,
          avatarUrl,
          faculty,
          studyProgram,
          cohortYear
        });
        void notifyProfileSubscribers(auth.profileId);
        res.json({ user });
        return;
      }
      if (auth.role === "admin" && auth.admin) {
        const unitName = validateNonEmptyString(req.body?.unitName, "Unit Kerja", 2, 120);
        const user = await skpiRepo.updateOwnAdminProfile(auth.profileId, auth.admin.id, {
          fullName,
          email,
          phone,
          bio,
          avatarUrl,
          unitName
        });
        void notifyProfileSubscribers(auth.profileId);
        res.json({ user });
        return;
      }
      res.status(403).json({ error: "Role akun tidak valid." });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal memperbarui profil." });
    }
  });
  app.post(
    "/api/profile/avatar",
    requireAuth,
    avatarUpload.single("avatar"),
    async (req, res) => {
      try {
        if (!req.file) {
          throw new Error("Pilih file foto profil terlebih dahulu.");
        }
        const user = await skpiRepo.saveProfileAvatarUpload(req.auth.profileId, {
          mimeType: req.file.mimetype,
          buffer: req.file.buffer
        });
        void notifyProfileSubscribers(req.auth.profileId);
        res.json({ user });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : "Gagal mengunggah foto profil." });
      }
    }
  );
  app.delete("/api/profile/avatar", requireAuth, async (req, res) => {
    try {
      const user = await skpiRepo.removeProfileAvatar(req.auth.profileId);
      void notifyProfileSubscribers(req.auth.profileId);
      res.json({ user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menghapus foto profil." });
    }
  });
  app.put("/api/student/pic", requireAuth, requireStudent, async (req, res) => {
    try {
      const currentPic = validateNonEmptyString(req.body?.currentPic, "PIC Saat Ini", 1, 60);
      const newPic = validateNonEmptyString(req.body?.newPic, "PIC Baru", 4, 60);
      await skpiRepo.changeStudentPic(req.auth.student.id, currentPic, newPic);
      res.json({ message: "PIC login mahasiswa berhasil diperbarui." });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal memperbarui PIC." });
    }
  });
  app.put("/api/admin/password", requireAuth, requireAdmin, async (req, res) => {
    try {
      const currentPassword = validateNonEmptyString(req.body?.currentPassword, "Password Saat Ini", 1, 100);
      const newPassword = validateNonEmptyString(req.body?.newPassword, "Password Baru", 8, 100);
      await skpiRepo.changeAdminPassword(req.auth.admin.id, currentPassword, newPassword);
      res.json({ message: "Password administrator berhasil diperbarui." });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal memperbarui password." });
    }
  });
  app.get("/api/categories", requireAuth, async (req, res) => {
    try {
      const onlyActive = req.query.active === "true";
      const categories = await skpiRepo.listCategories(onlyActive);
      res.json({ categories });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat kategori." });
    }
  });
  app.get("/api/point-rules", requireAuth, async (_req, res) => {
    try {
      const rules = await skpiRepo.listPointRules();
      res.json({ rules });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat aturan poin." });
    }
  });
  app.get("/api/settings", requireAuth, async (_req, res) => {
    try {
      const settings = await skpiRepo.listSettings();
      res.json({ settings });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat pengaturan." });
    }
  });
  app.get("/api/documents/:id/file", requireAuth, async (req, res) => {
    try {
      const doc = await skpiRepo.getDocumentRecord(String(req.params.id));
      if (!doc) {
        res.status(404).json({ error: "Dokumen tidak ditemukan." });
        return;
      }
      const isAdmin = req.auth.role === "admin";
      const isOwner = req.auth.role === "student" && req.auth.student?.id === doc.student_id;
      if (!isAdmin && !isOwner) {
        res.status(403).json({ error: "Anda tidak memiliki akses ke dokumen ini." });
        return;
      }
      const buffer = await skpiRepo.readDocumentBuffer(doc);
      res.setHeader("Content-Type", doc.mime_type);
      res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(doc.file_name)}"`);
      res.setHeader("Cache-Control", "private, max-age=300");
      res.send(buffer);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : "Gagal membaca file dokumen." });
    }
  });
  app.get("/api/student/activities", requireAuth, requireStudent, async (req, res) => {
    try {
      const activities = await skpiRepo.listActivities({ studentId: req.auth.student.id });
      res.json({ activities });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat aktivitas." });
    }
  });
  app.post(
    "/api/student/activities",
    requireAuth,
    requireStudent,
    upload.single("certificate"),
    async (req, res) => {
      try {
        const categoryId = validateNonEmptyString(req.body?.categoryId, "Kategori aktivitas", 1, 80);
        const title = validateNonEmptyString(req.body?.title, "Nama kegiatan atau prestasi", 3, 200);
        const organizer = validateNonEmptyString(req.body?.organizer, "Penyelenggara", 2, 160);
        const activityDate = validateNonEmptyString(req.body?.activityDate, "Tanggal pelaksanaan", 8, 20);
        const certificateNumber = validateNonEmptyString(req.body?.certificateNumber, "Nomor sertifikat / SK", 2, 120);
        const level = req.body?.level;
        if (!VALID_LEVELS.has(level)) throw new Error("Tingkat kegiatan tidak valid.");
        const achievementType = validateNonEmptyString(req.body?.achievementType || "Peserta / Anggota", "Peran / Jenis Prestasi", 2, 120);
        const description = typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 2e3) : "";
        if (!req.file) {
          throw new Error("Dokumen sertifikat atau bukti kegiatan wajib diunggah (PDF, JPG, PNG, maks. 5 MB).");
        }
        const activity = await skpiRepo.createActivity({
          studentId: req.auth.student.id,
          categoryId,
          title,
          organizer,
          activityDate,
          certificateNumber,
          level,
          achievementType,
          description
        });
        await skpiRepo.saveActivityDocument({
          activityId: activity.id,
          studentId: req.auth.student.id,
          uploadedByProfileId: req.auth.profileId,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          buffer: req.file.buffer
        });
        const fresh = await skpiRepo.getActivityById(activity.id);
        res.status(201).json({ activity: fresh });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : "Gagal mengajukan aktivitas." });
      }
    }
  );
  app.put(
    "/api/student/activities/:id",
    requireAuth,
    requireStudent,
    upload.single("certificate"),
    async (req, res) => {
      try {
        const activityId = String(req.params.id);
        const categoryId = validateNonEmptyString(req.body?.categoryId, "Kategori aktivitas", 1, 80);
        const title = validateNonEmptyString(req.body?.title, "Nama kegiatan atau prestasi", 3, 200);
        const organizer = validateNonEmptyString(req.body?.organizer, "Penyelenggara", 2, 160);
        const activityDate = validateNonEmptyString(req.body?.activityDate, "Tanggal pelaksanaan", 8, 20);
        const certificateNumber = validateNonEmptyString(req.body?.certificateNumber, "Nomor sertifikat / SK", 2, 120);
        const level = req.body?.level;
        if (!VALID_LEVELS.has(level)) throw new Error("Tingkat kegiatan tidak valid.");
        const achievementType = validateNonEmptyString(req.body?.achievementType || "Peserta / Anggota", "Peran / Jenis Prestasi", 2, 120);
        const description = typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 2e3) : "";
        await skpiRepo.updateStudentActivity(activityId, req.auth.student.id, {
          categoryId,
          title,
          organizer,
          activityDate,
          certificateNumber,
          level,
          achievementType,
          description
        });
        if (req.file) {
          await skpiRepo.saveActivityDocument({
            activityId,
            studentId: req.auth.student.id,
            uploadedByProfileId: req.auth.profileId,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            buffer: req.file.buffer
          });
        }
        const fresh = await skpiRepo.getActivityById(activityId);
        res.json({ activity: fresh });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : "Gagal memperbarui aktivitas." });
      }
    }
  );
  app.delete("/api/student/activities/:id", requireAuth, requireStudent, async (req, res) => {
    try {
      await skpiRepo.deleteStudentActivity(String(req.params.id), req.auth.student.id);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menghapus aktivitas." });
    }
  });
  app.delete("/api/student/documents/:docId", requireAuth, requireStudent, async (req, res) => {
    try {
      const doc = await skpiRepo.getDocumentRecord(String(req.params.docId));
      if (!doc || doc.student_id !== req.auth.student.id) {
        res.status(404).json({ error: "Dokumen tidak ditemukan." });
        return;
      }
      const act = await skpiRepo.getActivityById(doc.activity_id);
      if (!act || act.status !== "pending" && act.status !== "revision_required") {
        res.status(400).json({ error: "Dokumen dari aktivitas yang sudah diverifikasi tidak dapat dihapus." });
        return;
      }
      await skpiRepo.deleteDocument(doc.id, req.auth.student.id);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menghapus dokumen." });
    }
  });
  app.get("/api/admin/summary", requireAuth, requireAdmin, async (_req, res) => {
    try {
      const summary = await skpiRepo.getAdminDashboardSummary();
      res.json({ summary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat ringkasan admin." });
    }
  });
  app.get("/api/admin/students", requireAuth, requireAdmin, async (req, res) => {
    try {
      const search = typeof req.query.search === "string" ? req.query.search : "";
      const students = await skpiRepo.listStudents(search);
      res.json({ students });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat data mahasiswa." });
    }
  });
  app.post("/api/admin/students", requireAuth, requireAdmin, async (req, res) => {
    try {
      const nim = validateNonEmptyString(req.body?.nim, "NIM", 5, 30);
      const fullName = validateNonEmptyString(req.body?.fullName, "Nama Mahasiswa", 3, 120);
      const faculty = validateNonEmptyString(req.body?.faculty, "Fakultas", 2, 120);
      const studyProgram = validateNonEmptyString(req.body?.studyProgram, "Program Studi", 2, 120);
      const cohortYear = Number(req.body?.cohortYear);
      if (!Number.isInteger(cohortYear) || cohortYear < 2e3 || cohortYear > 2100) {
        throw new Error("Angkatan harus berupa tahun yang valid.");
      }
      const email = typeof req.body?.email === "string" ? req.body.email.trim() : void 0;
      const pic = validateNonEmptyString(req.body?.pic, "PIC Mahasiswa", 4, 60);
      const student = await skpiRepo.createStudent({
        nim,
        fullName,
        faculty,
        studyProgram,
        cohortYear,
        email,
        pic
      });
      res.status(201).json({ student });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menambahkan mahasiswa." });
    }
  });
  app.put("/api/admin/students/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const fullName = validateNonEmptyString(req.body?.fullName, "Nama Mahasiswa", 3, 120);
      const faculty = validateNonEmptyString(req.body?.faculty, "Fakultas", 2, 120);
      const studyProgram = validateNonEmptyString(req.body?.studyProgram, "Program Studi", 2, 120);
      const cohortYear = Number(req.body?.cohortYear);
      if (!Number.isInteger(cohortYear) || cohortYear < 2e3 || cohortYear > 2100) {
        throw new Error("Angkatan harus berupa tahun yang valid.");
      }
      const email = typeof req.body?.email === "string" ? req.body.email.trim() : void 0;
      const isActive = req.body?.isActive !== false;
      const newPic = typeof req.body?.newPic === "string" && req.body.newPic.trim() ? validateNonEmptyString(req.body.newPic, "PIC Baru", 4, 60) : void 0;
      const student = await skpiRepo.updateStudent(String(req.params.id), {
        fullName,
        faculty,
        studyProgram,
        cohortYear,
        email,
        isActive,
        newPic
      });
      void notifyProfileSubscribers(student.profile_id);
      res.json({ student });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal memperbarui data mahasiswa." });
    }
  });
  app.delete("/api/admin/students/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      await skpiRepo.deleteStudent(String(req.params.id));
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menghapus mahasiswa." });
    }
  });
  app.get("/api/admin/students/:id/activities", requireAuth, requireAdmin, async (req, res) => {
    try {
      const activities = await skpiRepo.listActivities({ studentId: String(req.params.id) });
      res.json({ activities });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat aktivitas mahasiswa." });
    }
  });
  app.get("/api/admin/activities", requireAuth, requireAdmin, async (req, res) => {
    try {
      const status = typeof req.query.status === "string" && req.query.status !== "all" ? req.query.status : void 0;
      const faculty = typeof req.query.faculty === "string" && req.query.faculty !== "all" ? req.query.faculty : void 0;
      const studyProgram = typeof req.query.studyProgram === "string" && req.query.studyProgram !== "all" ? req.query.studyProgram : void 0;
      const cohortYear = req.query.cohortYear && req.query.cohortYear !== "all" ? Number(req.query.cohortYear) : void 0;
      const activities = await skpiRepo.listActivities({
        status,
        faculty,
        studyProgram,
        cohortYear: Number.isInteger(cohortYear) ? cohortYear : void 0
      });
      res.json({ activities });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat daftar aktivitas." });
    }
  });
  app.post("/api/admin/activities/:id/verify", requireAuth, requireAdmin, async (req, res) => {
    try {
      const newStatus = req.body?.newStatus;
      if (newStatus !== "approved" && newStatus !== "rejected" && newStatus !== "revision_required") {
        throw new Error("Status verifikasi tidak valid.");
      }
      const awardedPoints = Number(req.body?.awardedPoints ?? 0);
      if (!Number.isFinite(awardedPoints) || awardedPoints < 0) {
        throw new Error("Poin aktivitas tidak valid.");
      }
      const notes = typeof req.body?.notes === "string" ? req.body.notes.trim().slice(0, 1e3) : "";
      if ((newStatus === "rejected" || newStatus === "revision_required") && notes.length < 3) {
        throw new Error("Harap sertakan catatan alasan penolakan atau arahan perbaikan minimal 3 karakter.");
      }
      const activity = await skpiRepo.verifyActivity({
        activityId: String(req.params.id),
        adminId: req.auth.admin.id,
        newStatus,
        awardedPoints,
        notes
      });
      res.json({ activity });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menyimpan hasil verifikasi." });
    }
  });
  app.post("/api/admin/categories", requireAuth, requireAdmin, async (req, res) => {
    try {
      const code = validateNonEmptyString(req.body?.code, "Kode Kategori", 2, 16);
      const name = validateNonEmptyString(req.body?.name, "Nama Kategori", 3, 120);
      const description = typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 500) : "";
      const sortOrder = Number(req.body?.sortOrder ?? 0);
      const isActive = req.body?.isActive !== false;
      const category = await skpiRepo.createCategory({ code, name, description, sortOrder, isActive });
      res.status(201).json({ category });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menambah kategori." });
    }
  });
  app.put("/api/admin/categories/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const code = validateNonEmptyString(req.body?.code, "Kode Kategori", 2, 16);
      const name = validateNonEmptyString(req.body?.name, "Nama Kategori", 3, 120);
      const description = typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 500) : "";
      const sortOrder = Number(req.body?.sortOrder ?? 0);
      const isActive = req.body?.isActive !== false;
      const category = await skpiRepo.updateCategory(String(req.params.id), { code, name, description, sortOrder, isActive });
      res.json({ category });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal memperbarui kategori." });
    }
  });
  app.delete("/api/admin/categories/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      await skpiRepo.deleteCategory(String(req.params.id));
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menghapus kategori." });
    }
  });
  app.post("/api/admin/point-rules", requireAuth, requireAdmin, async (req, res) => {
    try {
      const categoryId = validateNonEmptyString(req.body?.categoryId, "Kategori", 1, 80);
      const level = req.body?.level;
      if (!VALID_LEVELS.has(level)) throw new Error("Tingkat kegiatan tidak valid.");
      const achievementType = validateNonEmptyString(req.body?.achievementType, "Jenis Prestasi / Peran", 2, 120);
      const basePoints = Number(req.body?.basePoints);
      if (!Number.isInteger(basePoints) || basePoints < 0 || basePoints > 1e3) {
        throw new Error("Nilai poin harus bilangan bulat positif.");
      }
      const criteriaNotes = typeof req.body?.criteriaNotes === "string" ? req.body.criteriaNotes.trim().slice(0, 500) : "";
      const isActive = req.body?.isActive !== false;
      const rule = await skpiRepo.createPointRule({
        categoryId,
        level,
        achievementType,
        basePoints,
        criteriaNotes,
        isActive
      });
      res.status(201).json({ rule });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menambah aturan poin." });
    }
  });
  app.put("/api/admin/point-rules/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const categoryId = validateNonEmptyString(req.body?.categoryId, "Kategori", 1, 80);
      const level = req.body?.level;
      if (!VALID_LEVELS.has(level)) throw new Error("Tingkat kegiatan tidak valid.");
      const achievementType = validateNonEmptyString(req.body?.achievementType, "Jenis Prestasi / Peran", 2, 120);
      const basePoints = Number(req.body?.basePoints);
      if (!Number.isInteger(basePoints) || basePoints < 0 || basePoints > 1e3) {
        throw new Error("Nilai poin harus bilangan bulat positif.");
      }
      const criteriaNotes = typeof req.body?.criteriaNotes === "string" ? req.body.criteriaNotes.trim().slice(0, 500) : "";
      const isActive = req.body?.isActive !== false;
      const rule = await skpiRepo.updatePointRule(String(req.params.id), {
        categoryId,
        level,
        achievementType,
        basePoints,
        criteriaNotes,
        isActive
      });
      res.json({ rule });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal memperbarui aturan poin." });
    }
  });
  app.delete("/api/admin/point-rules/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      await skpiRepo.deletePointRule(String(req.params.id));
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menghapus aturan poin." });
    }
  });
  app.put("/api/admin/settings", requireAuth, requireAdmin, async (req, res) => {
    try {
      const entries = Array.isArray(req.body?.settings) ? req.body.settings : [];
      const blockedKeys = /* @__PURE__ */ new Set(["favicon_storage_path", "favicon_mime_type"]);
      const updated = [];
      for (const item of entries) {
        if (typeof item?.key === "string" && typeof item?.value === "string") {
          const key = item.key.trim();
          if (blockedKeys.has(key)) continue;
          const val = key === "favicon_url" ? validateFaviconUrlInput(item.value) : item.value.trim();
          updated.push(await skpiRepo.updateSetting(key, val, req.auth.profileId));
        }
      }
      res.json({ settings: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menyimpan pengaturan." });
    }
  });
  app.put("/api/admin/favicon/url", requireAuth, requireAdmin, async (req, res) => {
    try {
      const validatedUrl = validateFaviconUrlInput(req.body?.url);
      const faviconUrl = await skpiRepo.saveSystemFaviconUrl(validatedUrl, req.auth.profileId);
      res.json({ faviconUrl });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal menyimpan URL favicon." });
    }
  });
  app.post(
    "/api/admin/favicon/upload",
    requireAuth,
    requireAdmin,
    faviconUpload.single("favicon"),
    async (req, res) => {
      try {
        if (!req.file) {
          throw new Error("Pilih file gambar/ikon favicon terlebih dahulu.");
        }
        if (req.file.mimetype === "image/svg+xml") {
          assertSafeSvgBuffer(req.file.buffer);
        }
        const faviconUrl = await skpiRepo.saveSystemFaviconUpload({
          mimeType: req.file.mimetype,
          buffer: req.file.buffer,
          updatedByProfileId: req.auth.profileId
        });
        res.json({ faviconUrl });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : "Gagal mengunggah favicon." });
      }
    }
  );
  app.post("/api/admin/favicon/reset", requireAuth, requireAdmin, async (req, res) => {
    try {
      const faviconUrl = await skpiRepo.resetSystemFavicon(req.auth.profileId);
      res.json({ faviconUrl });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Gagal mereset favicon bawaan." });
    }
  });
  app.use("/api", (req, res) => {
    res.status(404).json({ error: `Endpoint API tidak ditemukan: ${req.method} ${req.originalUrl}` });
  });
  app.use("/api", (err, _req, res, _next) => {
    res.status(400).json({ error: err.message || "Permintaan tidak valid." });
  });
  return app;
}

// server/vercel-entry.ts
var cachedApp = null;
function normalizeVercelApiUrl(req) {
  const rawUrl = req.url || "/";
  const parsed = new URL(rawUrl, "http://localhost");
  const forwardedParts = parsed.searchParams.getAll("__skpi_path").map((part) => part.replace(/^\/+/, "").trim()).filter(Boolean);
  if (parsed.searchParams.has("__skpi_path")) {
    parsed.searchParams.delete("__skpi_path");
    const cleanPath = forwardedParts.join("/");
    const qs = parsed.searchParams.toString();
    req.url = cleanPath ? `/api/${cleanPath}${qs ? `?${qs}` : ""}` : `/api${qs ? `?${qs}` : ""}`;
    return;
  }
  const currentPathname = parsed.pathname.replace(/\/+$/, "");
  if (currentPathname === "" || currentPathname === "/" || currentPathname === "/api" || currentPathname === "/api/index" || currentPathname === "/api/index.ts") {
    const routeMatchesHeader = typeof req.headers["x-now-route-matches"] === "string" ? req.headers["x-now-route-matches"] : "";
    if (routeMatchesHeader) {
      const matchParams = new URLSearchParams(routeMatchesHeader);
      const matchedPath = matchParams.get("1") || matchParams.get("path") || "";
      const cleanMatched = matchedPath.replace(/^\/+/, "").trim();
      if (cleanMatched && cleanMatched !== "index" && cleanMatched !== "index.ts") {
        const qs = parsed.searchParams.toString();
        req.url = `/api/${cleanMatched}${qs ? `?${qs}` : ""}`;
        return;
      }
    }
    const originalHeader = typeof req.headers["x-vercel-original-url"] === "string" && req.headers["x-vercel-original-url"] || typeof req.headers["x-invoke-path"] === "string" && req.headers["x-invoke-path"] || typeof req.headers["x-forwarded-uri"] === "string" && req.headers["x-forwarded-uri"] || "";
    if (originalHeader.startsWith("/api/") && originalHeader !== "/api/index" && originalHeader !== "/api/index.ts") {
      const qs = parsed.searchParams.toString();
      req.url = originalHeader.includes("?") || !qs ? originalHeader : `${originalHeader}?${qs}`;
      return;
    }
  }
  if (!rawUrl.startsWith("/api")) {
    req.url = rawUrl.startsWith("/") ? `/api${rawUrl}` : `/api/${rawUrl}`;
  }
}
function handler(req, res) {
  try {
    if (!cachedApp) {
      cachedApp = createApiApp();
    }
    normalizeVercelApiUrl(req);
    return cachedApp(req, res);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat layanan API SKPI.";
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: message }));
  }
}
export {
  handler as default
};
