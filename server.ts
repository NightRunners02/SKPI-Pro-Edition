import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type { ActivityLevel, AuthUser } from './src/types/skpi.ts';
import {
  checkRateLimit,
  clearAuthFailures,
  recordAuthFailure,
  signSessionToken,
  verifySessionToken,
} from './server/crypto.ts';
import { skpiRepo } from './server/db.ts';

interface AuthenticatedRequest extends Request {
  auth?: AuthUser;
}

const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const AVATAR_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const FAVICON_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/svg+xml',
]);
const VALID_LEVELS = new Set<ActivityLevel>(['universitas', 'regional', 'nasional', 'internasional']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Format dokumen harus PDF, JPG, PNG, atau WEBP (maks. 5 MB).'));
      return;
    }
    cb(null, true);
  },
});

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!AVATAR_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Foto profil harus berformat PNG, JPG, atau WEBP (maks. 2 MB).'));
      return;
    }
    cb(null, true);
  },
});

const faviconUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!FAVICON_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Format favicon harus PNG, JPG, WEBP, ICO, atau SVG (maks. 1 MB).'));
      return;
    }
    cb(null, true);
  },
});

const profileSubscribers = new Map<string, Set<(user: AuthUser) => void>>();

async function notifyProfileSubscribers(profileId: string): Promise<void> {
  const listeners = profileSubscribers.get(profileId);
  if (!listeners || listeners.size === 0) return;
  try {
    const freshUser = await skpiRepo.getAuthUserByProfileId(profileId);
    if (!freshUser) return;
    for (const emit of listeners) {
      try {
        emit(freshUser);
      } catch {
        // ignore closed listener
      }
    }
  } catch {
    // ignore transient lookup error
  }
}

function validateFaviconUrlInput(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') throw new Error('URL favicon wajib diisi.');
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    throw new Error('URL favicon harus antara 1 hingga 500 karakter.');
  }
  if (trimmed === '/favicon.svg' || trimmed.startsWith('/api/public/favicon')) {
    return trimmed;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL favicon tidak valid. Gunakan URL http:// atau https:// yang benar.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('URL favicon hanya mendukung protokol http:// atau https://.');
  }
  return parsed.toString();
}

function assertSafeSvgBuffer(buf: Buffer): void {
  const text = buf.toString('utf8');
  if (!/<svg[\s>]/i.test(text)) {
    throw new Error('Berkas SVG tidak valid.');
  }
  if (/<script[\s>]|<foreignObject[\s>]|<iframe[\s>]|<object[\s>]|<embed[\s>]|on[a-z]+\s*=|javascript\s*:/i.test(text)) {
    throw new Error('Berkas SVG mengandung elemen aktif atau skrip yang tidak diizinkan.');
  }
}

function getClientKey(req: Request, identifier: string): string {
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
  return `${ip}:${identifier.toLowerCase()}`;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan login kembali.' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi telah kedaluwarsa atau tidak valid. Silakan login kembali.' });
    return;
  }
  const user = await skpiRepo.getAuthUserByProfileId(payload.profileId);
  if (!user || user.role !== payload.role) {
    res.status(401).json({ error: 'Akun tidak aktif atau akses ditolak.' });
    return;
  }
  req.auth = user;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== 'admin' || !req.auth.admin) {
    res.status(403).json({ error: 'Akses khusus Administrator SKPI.' });
    return;
  }
  next();
}

function requireStudent(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== 'student' || !req.auth.student) {
    res.status(403).json({ error: 'Akses khusus Mahasiswa SKPI.' });
    return;
  }
  next();
}

function validateNonEmptyString(val: unknown, label: string, min = 1, max = 300): string {
  if (typeof val !== 'string') throw new Error(`${label} wajib diisi.`);
  const trimmed = val.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new Error(`${label} harus antara ${min} hingga ${max} karakter.`);
  }
  return trimmed;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '2mb' }));

  // ==================== PUBLIC & AUTH ROUTES ====================

  app.get('/api/bootstrap', async (_req, res) => {
    try {
      const status = await skpiRepo.getBootstrapStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat status sistem.' });
    }
  });

  app.get('/api/public/favicon', async (_req, res) => {
    try {
      const file = await skpiRepo.readSystemFaviconFile();
      if (file) {
        res.setHeader('Content-Type', file.mimeType);
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        res.send(file.buffer);
        return;
      }
      res.redirect('/favicon.svg');
    } catch {
      res.redirect('/favicon.svg');
    }
  });

  app.get('/api/public/avatar/:profileId', async (req, res) => {
    try {
      const file = await skpiRepo.readProfileAvatarFile(String(req.params.profileId));
      if (!file) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(file.buffer);
    } catch {
      res.status(404).end();
    }
  });

  app.post('/api/auth/setup-admin', async (req, res) => {
    try {
      const nidnNip = validateNonEmptyString(req.body?.nidnNip, 'NIDN/NIP', 5, 30);
      const fullName = validateNonEmptyString(req.body?.fullName, 'Nama Lengkap Admin', 3, 120);
      const unitName = validateNonEmptyString(req.body?.unitName || 'Biro Kemahasiswaan dan Alumni (BKA) UMM', 'Unit Kerja', 2, 120);
      const password = validateNonEmptyString(req.body?.password, 'Password', 8, 100);

      const user = await skpiRepo.setupFirstAdmin({ nidnNip, fullName, unitName, password });
      const token = signSessionToken(user.profileId, user.role);
      res.status(201).json({ token, user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat akun admin awal.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const loginType = req.body?.loginType;
      const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
      const secret = typeof req.body?.secret === 'string' ? req.body.secret : '';

      if ((loginType !== 'student' && loginType !== 'admin') || !identifier || !secret) {
        res.status(400).json({ error: 'Identitas dan kode autentikasi wajib diisi.' });
        return;
      }

      const rateKey = getClientKey(req, `${loginType}:${identifier}`);
      const limitCheck = checkRateLimit(rateKey);
      if (!limitCheck.allowed) {
        res.status(429).json({
          error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${limitCheck.retryAfterSeconds} detik.`,
        });
        return;
      }

      const user =
        loginType === 'student'
          ? await skpiRepo.authenticateStudent(identifier, secret)
          : await skpiRepo.authenticateAdmin(identifier, secret);

      if (!user) {
        recordAuthFailure(rateKey);
        res.status(401).json({
          error:
            loginType === 'student'
              ? 'NIM atau PIC tidak sesuai, atau akun mahasiswa belum diaktifkan.'
              : 'NIDN/NIP atau password admin tidak sesuai.',
        });
        return;
      }

      clearAuthFailures(rateKey);
      const token = signSessionToken(user.profileId, user.role);
      res.json({ token, user });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Terjadi kesalahan saat proses login.' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.auth });
  });

  app.post('/api/auth/recovery/student', async (req, res) => {
    try {
      const nim = validateNonEmptyString(req.body?.nim, 'NIM', 5, 30);
      const note = validateNonEmptyString(req.body?.note || 'Permintaan reset PIC oleh mahasiswa', 'Keterangan', 3, 250);
      const rateKey = getClientKey(req, `rec:${nim}`);
      const limit = checkRateLimit(rateKey);
      if (!limit.allowed) {
        res.status(429).json({ error: `Terlalu banyak permintaan pemulihan. Tunggu ${limit.retryAfterSeconds} detik.` });
        return;
      }
      recordAuthFailure(rateKey);
      await skpiRepo.requestStudentPicRecovery(nim, note);
      // Selalu kembalikan pesan netral agar tidak membocorkan daftar NIM terdaftar
      res.json({
        message:
          'Permintaan pemulihan PIC telah dicatat. Jika NIM terdaftar, Administrator BKA akan menerbitkan PIC baru untuk akun Anda.',
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengirim permintaan pemulihan.' });
    }
  });

  app.post('/api/auth/register/student', async (req, res) => {
    const rawNim = typeof req.body?.nim === 'string' ? req.body.nim.trim() : '';
    const rateKey = getClientKey(req, `reg:${rawNim || 'anon'}`);
    const limit = checkRateLimit(rateKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Terlalu banyak percobaan pendaftaran. Silakan coba lagi dalam ${limit.retryAfterSeconds} detik.`,
      });
      return;
    }

    try {
      const nim = validateNonEmptyString(req.body?.nim, 'NIM', 5, 30);
      if (!/^[a-zA-Z0-9._-]+$/.test(nim)) {
        throw new Error('NIM hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.');
      }
      const fullName = validateNonEmptyString(req.body?.fullName, 'Nama Lengkap', 3, 120);
      const faculty = validateNonEmptyString(req.body?.faculty, 'Fakultas', 2, 120);
      const studyProgram = validateNonEmptyString(req.body?.studyProgram, 'Program Studi', 2, 120);
      const cohortYear = Number(req.body?.cohortYear);
      if (!Number.isInteger(cohortYear) || cohortYear < 2000 || cohortYear > 2100) {
        throw new Error('Tahun angkatan tidak valid (2000–2100).');
      }

      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      let email: string | undefined;
      if (rawEmail) {
        if (rawEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          throw new Error('Format alamat email tidak valid.');
        }
        email = rawEmail;
      }

      const pic = typeof req.body?.pic === 'string' ? req.body.pic : '';
      if (pic.length < 4 || pic.length > 60) {
        throw new Error('PIC harus antara 4 hingga 60 karakter.');
      }

      const user = await skpiRepo.registerStudentSelf({
        nim,
        fullName,
        faculty,
        studyProgram,
        cohortYear,
        email,
        pic,
      });

      clearAuthFailures(rateKey);
      const token = signSessionToken(user.profileId, 'student');
      res.status(201).json({ token, user });
    } catch (err) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mendaftarkan akun mahasiswa.' });
    }
  });

  app.get('/api/profile/stream', requireAuth, (req: AuthenticatedRequest, res) => {
    const profileId = req.auth!.profileId;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendUser = (user: AuthUser) => {
      res.write(`event: profile\ndata: ${JSON.stringify({ user })}\n\n`);
    };

    sendUser(req.auth!);

    let listeners = profileSubscribers.get(profileId);
    if (!listeners) {
      listeners = new Set();
      profileSubscribers.set(profileId, listeners);
    }
    listeners.add(sendUser);

    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      listeners?.delete(sendUser);
      if (listeners && listeners.size === 0) {
        profileSubscribers.delete(profileId);
      }
    });
  });

  app.put('/api/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const auth = req.auth!;
      const fullName = validateNonEmptyString(req.body?.fullName, 'Nama Lengkap', 3, 120);
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      let email: string | null = null;
      if (rawEmail) {
        if (rawEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          throw new Error('Format alamat email tidak valid.');
        }
        email = rawEmail;
      }

      const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
      let phone: string | null = null;
      if (rawPhone) {
        if (rawPhone.length > 30 || !/^[0-9+\-\s()]+$/.test(rawPhone)) {
          throw new Error('Nomor telepon hanya boleh berisi angka, spasi, +, -, atau tanda kurung.');
        }
        phone = rawPhone;
      }

      const rawBio = typeof req.body?.bio === 'string' ? req.body.bio.trim().slice(0, 300) : '';
      const bio: string | null = rawBio || null;

      let avatarUrl: string | null | undefined = undefined;
      if (req.body?.avatarUrl !== undefined) {
        const rawAvatar = typeof req.body.avatarUrl === 'string' ? req.body.avatarUrl.trim() : '';
        if (!rawAvatar) {
          avatarUrl = null;
        } else if (rawAvatar.startsWith('/api/public/avatar/')) {
          avatarUrl = rawAvatar;
        } else {
          avatarUrl = validateFaviconUrlInput(rawAvatar);
        }
      }

      if (auth.role === 'student' && auth.student) {
        const faculty = validateNonEmptyString(req.body?.faculty, 'Fakultas', 2, 120);
        const studyProgram = validateNonEmptyString(req.body?.studyProgram, 'Program Studi', 2, 120);
        const cohortYear = Number(req.body?.cohortYear);
        if (!Number.isInteger(cohortYear) || cohortYear < 2000 || cohortYear > 2100) {
          throw new Error('Angkatan harus berupa tahun yang valid.');
        }
        const user = await skpiRepo.updateOwnStudentProfile(auth.profileId, auth.student.id, {
          fullName,
          email,
          phone,
          bio,
          avatarUrl,
          faculty,
          studyProgram,
          cohortYear,
        });
        void notifyProfileSubscribers(auth.profileId);
        res.json({ user });
        return;
      }

      if (auth.role === 'admin' && auth.admin) {
        const unitName = validateNonEmptyString(req.body?.unitName, 'Unit Kerja', 2, 120);
        const user = await skpiRepo.updateOwnAdminProfile(auth.profileId, auth.admin.id, {
          fullName,
          email,
          phone,
          bio,
          avatarUrl,
          unitName,
        });
        void notifyProfileSubscribers(auth.profileId);
        res.json({ user });
        return;
      }

      res.status(403).json({ error: 'Role akun tidak valid.' });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui profil.' });
    }
  });

  app.post(
    '/api/profile/avatar',
    requireAuth,
    avatarUpload.single('avatar'),
    async (req: AuthenticatedRequest, res) => {
      try {
        if (!req.file) {
          throw new Error('Pilih file foto profil terlebih dahulu.');
        }
        const user = await skpiRepo.saveProfileAvatarUpload(req.auth!.profileId, {
          mimeType: req.file.mimetype,
          buffer: req.file.buffer,
        });
        void notifyProfileSubscribers(req.auth!.profileId);
        res.json({ user });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengunggah foto profil.' });
      }
    }
  );

  app.delete('/api/profile/avatar', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = await skpiRepo.removeProfileAvatar(req.auth!.profileId);
      void notifyProfileSubscribers(req.auth!.profileId);
      res.json({ user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus foto profil.' });
    }
  });

  app.put('/api/student/pic', requireAuth, requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const currentPic = validateNonEmptyString(req.body?.currentPic, 'PIC Saat Ini', 1, 60);
      const newPic = validateNonEmptyString(req.body?.newPic, 'PIC Baru', 4, 60);
      await skpiRepo.changeStudentPic(req.auth!.student!.id, currentPic, newPic);
      res.json({ message: 'PIC login mahasiswa berhasil diperbarui.' });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui PIC.' });
    }
  });

  app.put('/api/admin/password', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const currentPassword = validateNonEmptyString(req.body?.currentPassword, 'Password Saat Ini', 1, 100);
      const newPassword = validateNonEmptyString(req.body?.newPassword, 'Password Baru', 8, 100);
      await skpiRepo.changeAdminPassword(req.auth!.admin!.id, currentPassword, newPassword);
      res.json({ message: 'Password administrator berhasil diperbarui.' });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui password.' });
    }
  });

  // ==================== SHARED CATALOG & DOCUMENTS ====================

  app.get('/api/categories', requireAuth, async (req, res) => {
    try {
      const onlyActive = req.query.active === 'true';
      const categories = await skpiRepo.listCategories(onlyActive);
      res.json({ categories });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat kategori.' });
    }
  });

  app.get('/api/point-rules', requireAuth, async (_req, res) => {
    try {
      const rules = await skpiRepo.listPointRules();
      res.json({ rules });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat aturan poin.' });
    }
  });

  app.get('/api/settings', requireAuth, async (_req, res) => {
    try {
      const settings = await skpiRepo.listSettings();
      res.json({ settings });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat pengaturan.' });
    }
  });

  app.get('/api/documents/:id/file', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const doc = await skpiRepo.getDocumentRecord(String(req.params.id));
      if (!doc) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      const isAdmin = req.auth!.role === 'admin';
      const isOwner = req.auth!.role === 'student' && req.auth!.student?.id === doc.student_id;
      if (!isAdmin && !isOwner) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke dokumen ini.' });
        return;
      }

      const buffer = await skpiRepo.readDocumentBuffer(doc);
      res.setHeader('Content-Type', doc.mime_type);
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.file_name)}"`);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buffer);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Gagal membaca file dokumen.' });
    }
  });

  // ==================== STUDENT ROUTES ====================

  app.get('/api/student/activities', requireAuth, requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const activities = await skpiRepo.listActivities({ studentId: req.auth!.student!.id });
      res.json({ activities });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat aktivitas.' });
    }
  });

  app.post(
    '/api/student/activities',
    requireAuth,
    requireStudent,
    upload.single('certificate'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const categoryId = validateNonEmptyString(req.body?.categoryId, 'Kategori aktivitas', 1, 80);
        const title = validateNonEmptyString(req.body?.title, 'Nama kegiatan atau prestasi', 3, 200);
        const organizer = validateNonEmptyString(req.body?.organizer, 'Penyelenggara', 2, 160);
        const activityDate = validateNonEmptyString(req.body?.activityDate, 'Tanggal pelaksanaan', 8, 20);
        const certificateNumber = validateNonEmptyString(req.body?.certificateNumber, 'Nomor sertifikat / SK', 2, 120);
        const level = req.body?.level as ActivityLevel;
        if (!VALID_LEVELS.has(level)) throw new Error('Tingkat kegiatan tidak valid.');
        const achievementType = validateNonEmptyString(req.body?.achievementType || 'Peserta / Anggota', 'Peran / Jenis Prestasi', 2, 120);
        const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 2000) : '';

        if (!req.file) {
          throw new Error('Dokumen sertifikat atau bukti kegiatan wajib diunggah (PDF, JPG, PNG, maks. 5 MB).');
        }

        const activity = await skpiRepo.createActivity({
          studentId: req.auth!.student!.id,
          categoryId,
          title,
          organizer,
          activityDate,
          certificateNumber,
          level,
          achievementType,
          description,
        });

        await skpiRepo.saveActivityDocument({
          activityId: activity.id,
          studentId: req.auth!.student!.id,
          uploadedByProfileId: req.auth!.profileId,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          buffer: req.file.buffer,
        });

        const fresh = await skpiRepo.getActivityById(activity.id);
        res.status(201).json({ activity: fresh });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengajukan aktivitas.' });
      }
    }
  );

  app.put(
    '/api/student/activities/:id',
    requireAuth,
    requireStudent,
    upload.single('certificate'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const activityId = String(req.params.id);
        const categoryId = validateNonEmptyString(req.body?.categoryId, 'Kategori aktivitas', 1, 80);
        const title = validateNonEmptyString(req.body?.title, 'Nama kegiatan atau prestasi', 3, 200);
        const organizer = validateNonEmptyString(req.body?.organizer, 'Penyelenggara', 2, 160);
        const activityDate = validateNonEmptyString(req.body?.activityDate, 'Tanggal pelaksanaan', 8, 20);
        const certificateNumber = validateNonEmptyString(req.body?.certificateNumber, 'Nomor sertifikat / SK', 2, 120);
        const level = req.body?.level as ActivityLevel;
        if (!VALID_LEVELS.has(level)) throw new Error('Tingkat kegiatan tidak valid.');
        const achievementType = validateNonEmptyString(req.body?.achievementType || 'Peserta / Anggota', 'Peran / Jenis Prestasi', 2, 120);
        const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 2000) : '';

        await skpiRepo.updateStudentActivity(activityId, req.auth!.student!.id, {
          categoryId,
          title,
          organizer,
          activityDate,
          certificateNumber,
          level,
          achievementType,
          description,
        });

        if (req.file) {
          await skpiRepo.saveActivityDocument({
            activityId,
            studentId: req.auth!.student!.id,
            uploadedByProfileId: req.auth!.profileId,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            buffer: req.file.buffer,
          });
        }

        const fresh = await skpiRepo.getActivityById(activityId);
        res.json({ activity: fresh });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui aktivitas.' });
      }
    }
  );

  app.delete('/api/student/activities/:id', requireAuth, requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      await skpiRepo.deleteStudentActivity(String(req.params.id), req.auth!.student!.id);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus aktivitas.' });
    }
  });

  app.delete('/api/student/documents/:docId', requireAuth, requireStudent, async (req: AuthenticatedRequest, res) => {
    try {
      const doc = await skpiRepo.getDocumentRecord(String(req.params.docId));
      if (!doc || doc.student_id !== req.auth!.student!.id) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      const act = await skpiRepo.getActivityById(doc.activity_id);
      if (!act || (act.status !== 'pending' && act.status !== 'revision_required')) {
        res.status(400).json({ error: 'Dokumen dari aktivitas yang sudah diverifikasi tidak dapat dihapus.' });
        return;
      }
      await skpiRepo.deleteDocument(doc.id, req.auth!.student!.id);
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus dokumen.' });
    }
  });

  // ==================== ADMIN ROUTES ====================

  app.get('/api/admin/summary', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const summary = await skpiRepo.getAdminDashboardSummary();
      res.json({ summary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat ringkasan admin.' });
    }
  });

  app.get('/api/admin/students', requireAuth, requireAdmin, async (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const students = await skpiRepo.listStudents(search);
      res.json({ students });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat data mahasiswa.' });
    }
  });

  app.post('/api/admin/students', requireAuth, requireAdmin, async (req, res) => {
    try {
      const nim = validateNonEmptyString(req.body?.nim, 'NIM', 5, 30);
      const fullName = validateNonEmptyString(req.body?.fullName, 'Nama Mahasiswa', 3, 120);
      const faculty = validateNonEmptyString(req.body?.faculty, 'Fakultas', 2, 120);
      const studyProgram = validateNonEmptyString(req.body?.studyProgram, 'Program Studi', 2, 120);
      const cohortYear = Number(req.body?.cohortYear);
      if (!Number.isInteger(cohortYear) || cohortYear < 2000 || cohortYear > 2100) {
        throw new Error('Angkatan harus berupa tahun yang valid.');
      }
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : undefined;
      const pic = validateNonEmptyString(req.body?.pic, 'PIC Mahasiswa', 4, 60);

      const student = await skpiRepo.createStudent({
        nim,
        fullName,
        faculty,
        studyProgram,
        cohortYear,
        email,
        pic,
      });
      res.status(201).json({ student });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambahkan mahasiswa.' });
    }
  });

  app.put('/api/admin/students/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const fullName = validateNonEmptyString(req.body?.fullName, 'Nama Mahasiswa', 3, 120);
      const faculty = validateNonEmptyString(req.body?.faculty, 'Fakultas', 2, 120);
      const studyProgram = validateNonEmptyString(req.body?.studyProgram, 'Program Studi', 2, 120);
      const cohortYear = Number(req.body?.cohortYear);
      if (!Number.isInteger(cohortYear) || cohortYear < 2000 || cohortYear > 2100) {
        throw new Error('Angkatan harus berupa tahun yang valid.');
      }
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : undefined;
      const isActive = req.body?.isActive !== false;
      const newPic = typeof req.body?.newPic === 'string' && req.body.newPic.trim() ? validateNonEmptyString(req.body.newPic, 'PIC Baru', 4, 60) : undefined;

      const student = await skpiRepo.updateStudent(String(req.params.id), {
        fullName,
        faculty,
        studyProgram,
        cohortYear,
        email,
        isActive,
        newPic,
      });
      void notifyProfileSubscribers(student.profile_id);
      res.json({ student });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui data mahasiswa.' });
    }
  });

  app.delete('/api/admin/students/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      await skpiRepo.deleteStudent(String(req.params.id));
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus mahasiswa.' });
    }
  });

  app.get('/api/admin/students/:id/activities', requireAuth, requireAdmin, async (req, res) => {
    try {
      const activities = await skpiRepo.listActivities({ studentId: String(req.params.id) });
      res.json({ activities });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat aktivitas mahasiswa.' });
    }
  });

  app.get('/api/admin/activities', requireAuth, requireAdmin, async (req, res) => {
    try {
      const status = typeof req.query.status === 'string' && req.query.status !== 'all' ? req.query.status : undefined;
      const faculty = typeof req.query.faculty === 'string' && req.query.faculty !== 'all' ? req.query.faculty : undefined;
      const studyProgram = typeof req.query.studyProgram === 'string' && req.query.studyProgram !== 'all' ? req.query.studyProgram : undefined;
      const cohortYear = req.query.cohortYear && req.query.cohortYear !== 'all' ? Number(req.query.cohortYear) : undefined;

      const activities = await skpiRepo.listActivities({
        status,
        faculty,
        studyProgram,
        cohortYear: Number.isInteger(cohortYear) ? cohortYear : undefined,
      });
      res.json({ activities });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat daftar aktivitas.' });
    }
  });

  app.post('/api/admin/activities/:id/verify', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const newStatus = req.body?.newStatus;
      if (newStatus !== 'approved' && newStatus !== 'rejected' && newStatus !== 'revision_required') {
        throw new Error('Status verifikasi tidak valid.');
      }
      const awardedPoints = Number(req.body?.awardedPoints ?? 0);
      if (!Number.isFinite(awardedPoints) || awardedPoints < 0) {
        throw new Error('Poin aktivitas tidak valid.');
      }
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 1000) : '';
      if ((newStatus === 'rejected' || newStatus === 'revision_required') && notes.length < 3) {
        throw new Error('Harap sertakan catatan alasan penolakan atau arahan perbaikan minimal 3 karakter.');
      }

      const activity = await skpiRepo.verifyActivity({
        activityId: String(req.params.id),
        adminId: req.auth!.admin!.id,
        newStatus,
        awardedPoints,
        notes,
      });
      res.json({ activity });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan hasil verifikasi.' });
    }
  });

  // Categories CRUD
  app.post('/api/admin/categories', requireAuth, requireAdmin, async (req, res) => {
    try {
      const code = validateNonEmptyString(req.body?.code, 'Kode Kategori', 2, 16);
      const name = validateNonEmptyString(req.body?.name, 'Nama Kategori', 3, 120);
      const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
      const sortOrder = Number(req.body?.sortOrder ?? 0);
      const isActive = req.body?.isActive !== false;

      const category = await skpiRepo.createCategory({ code, name, description, sortOrder, isActive });
      res.status(201).json({ category });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah kategori.' });
    }
  });

  app.put('/api/admin/categories/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const code = validateNonEmptyString(req.body?.code, 'Kode Kategori', 2, 16);
      const name = validateNonEmptyString(req.body?.name, 'Nama Kategori', 3, 120);
      const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
      const sortOrder = Number(req.body?.sortOrder ?? 0);
      const isActive = req.body?.isActive !== false;

      const category = await skpiRepo.updateCategory(String(req.params.id), { code, name, description, sortOrder, isActive });
      res.json({ category });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui kategori.' });
    }
  });

  app.delete('/api/admin/categories/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      await skpiRepo.deleteCategory(String(req.params.id));
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus kategori.' });
    }
  });

  // Point Rules CRUD
  app.post('/api/admin/point-rules', requireAuth, requireAdmin, async (req, res) => {
    try {
      const categoryId = validateNonEmptyString(req.body?.categoryId, 'Kategori', 1, 80);
      const level = req.body?.level as ActivityLevel;
      if (!VALID_LEVELS.has(level)) throw new Error('Tingkat kegiatan tidak valid.');
      const achievementType = validateNonEmptyString(req.body?.achievementType, 'Jenis Prestasi / Peran', 2, 120);
      const basePoints = Number(req.body?.basePoints);
      if (!Number.isInteger(basePoints) || basePoints < 0 || basePoints > 1000) {
        throw new Error('Nilai poin harus bilangan bulat positif.');
      }
      const criteriaNotes = typeof req.body?.criteriaNotes === 'string' ? req.body.criteriaNotes.trim().slice(0, 500) : '';
      const isActive = req.body?.isActive !== false;

      const rule = await skpiRepo.createPointRule({
        categoryId,
        level,
        achievementType,
        basePoints,
        criteriaNotes,
        isActive,
      });
      res.status(201).json({ rule });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah aturan poin.' });
    }
  });

  app.put('/api/admin/point-rules/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const categoryId = validateNonEmptyString(req.body?.categoryId, 'Kategori', 1, 80);
      const level = req.body?.level as ActivityLevel;
      if (!VALID_LEVELS.has(level)) throw new Error('Tingkat kegiatan tidak valid.');
      const achievementType = validateNonEmptyString(req.body?.achievementType, 'Jenis Prestasi / Peran', 2, 120);
      const basePoints = Number(req.body?.basePoints);
      if (!Number.isInteger(basePoints) || basePoints < 0 || basePoints > 1000) {
        throw new Error('Nilai poin harus bilangan bulat positif.');
      }
      const criteriaNotes = typeof req.body?.criteriaNotes === 'string' ? req.body.criteriaNotes.trim().slice(0, 500) : '';
      const isActive = req.body?.isActive !== false;

      const rule = await skpiRepo.updatePointRule(String(req.params.id), {
        categoryId,
        level,
        achievementType,
        basePoints,
        criteriaNotes,
        isActive,
      });
      res.json({ rule });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui aturan poin.' });
    }
  });

  app.delete('/api/admin/point-rules/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      await skpiRepo.deletePointRule(String(req.params.id));
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus aturan poin.' });
    }
  });

  app.put('/api/admin/settings', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const entries = Array.isArray(req.body?.settings) ? req.body.settings : [];
      const blockedKeys = new Set(['favicon_storage_path', 'favicon_mime_type']);
      const updated = [];
      for (const item of entries) {
        if (typeof item?.key === 'string' && typeof item?.value === 'string') {
          const key = item.key.trim();
          if (blockedKeys.has(key)) continue;
          const val = key === 'favicon_url' ? validateFaviconUrlInput(item.value) : item.value.trim();
          updated.push(await skpiRepo.updateSetting(key, val, req.auth!.profileId));
        }
      }
      res.json({ settings: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.' });
    }
  });

  app.put('/api/admin/favicon/url', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const validatedUrl = validateFaviconUrlInput(req.body?.url);
      const faviconUrl = await skpiRepo.saveSystemFaviconUrl(validatedUrl, req.auth!.profileId);
      res.json({ faviconUrl });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan URL favicon.' });
    }
  });

  app.post(
    '/api/admin/favicon/upload',
    requireAuth,
    requireAdmin,
    faviconUpload.single('favicon'),
    async (req: AuthenticatedRequest, res) => {
      try {
        if (!req.file) {
          throw new Error('Pilih file gambar/ikon favicon terlebih dahulu.');
        }
        if (req.file.mimetype === 'image/svg+xml') {
          assertSafeSvgBuffer(req.file.buffer);
        }
        const faviconUrl = await skpiRepo.saveSystemFaviconUpload({
          mimeType: req.file.mimetype,
          buffer: req.file.buffer,
          updatedByProfileId: req.auth!.profileId,
        });
        res.json({ faviconUrl });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengunggah favicon.' });
      }
    }
  );

  app.post('/api/admin/favicon/reset', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const faviconUrl = await skpiRepo.resetSystemFavicon(req.auth!.profileId);
      res.json({ faviconUrl });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mereset favicon bawaan.' });
    }
  });

  // Multer & global API error handler
  app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(400).json({ error: err.message || 'Permintaan tidak valid.' });
  });

  // ==================== VITE / STATIC SERVING ====================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  skpiRepo.watchSupabaseProfiles((profileId) => {
    void notifyProfileSubscribers(profileId);
  });
  app.listen(port, '0.0.0.0', () => {
    console.log(`SKPI UMM server running on http://0.0.0.0:${port} (storage: ${skpiRepo.mode})`);
  });
}

startServer();
