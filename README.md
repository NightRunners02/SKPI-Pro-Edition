<div align="center">
  <img src="./public/favicon.svg" alt="Logo SKPI UMM" width="72" height="72" />
  <h1>SKPI UMM — Sistem Informasi Surat Keterangan Pendamping Ijazah</h1>
  <p>
    Portal akademik mandiri untuk pengelolaan aktivitas, prestasi, sertifikat kompetensi, verifikasi dokumen, dan penyusunan rekap poin SKPI mahasiswa <strong>Universitas Muhammadiyah Malang</strong>.
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19.0-149ECA?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Express.js-4.21-1E293B?style=for-the-badge&logo=express&logoColor=white" alt="Express.js" />
    <img src="https://img.shields.io/badge/Supabase-PostgreSQL_%26_Storage-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Vite-8.3-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Architecture-Standalone_Fullstack-1D4ED8?style=flat-square" alt="Standalone Fullstack" />
    <img src="https://img.shields.io/badge/Auth-scrypt_%2B_HMAC_Bearer-0F766E?style=flat-square" alt="Security" />
    <img src="https://img.shields.io/badge/Export-PDF_%26_Excel-475569?style=flat-square" alt="PDF and Excel Export" />
    <img src="https://img.shields.io/badge/Theme-Light_%26_Dark_Mode-334155?style=flat-square" alt="Light and Dark Mode" />
  </p>
</div>

---

## Ringkasan Sistem

**SKPI UMM** adalah aplikasi web mandiri (*standalone*) yang dirancang untuk memfasilitasi proses pengajuan, validasi, dan pelaporan **Surat Keterangan Pendamping Ijazah (SKPI)** antara **Mahasiswa** dan **Administrator / Verifikator BKA**. Seluruh data aktivitas, dokumen bukti, kategori, aturan poin, hingga pengaturan sistem disimpan secara terstruktur pada **Supabase (PostgreSQL & Supabase Storage)** dengan lapisan otentikasi dan validasi di sisi backend Express.

---

## Fitur Utama

### 1. Autentikasi, Registrasi & Pemulihan Akun
- **Login Mahasiswa (`NIM` + `PIC`)**: Validasi kode *Personal Identification Code* terenkripsi (`scrypt`) di server, dilengkapi tombol tampilkan/sembunyikan PIC.
- **Daftar Mahasiswa Mandiri**: Calon pengguna mahasiswa dapat mendaftarkan akun baru (*NIM, Nama Lengkap, Fakultas, Program Studi, Angkatan, Email, dan PIC*) langsung sebelum masuk ke portal SKPI.
- **Pemulihan PIC (Lupa PIC)**: Mahasiswa dapat mengajukan permintaan reset PIC yang tercatat pada dashboard admin untuk diterbitkan ulang secara aman.
- **Login Admin (`NIDN/NIP` + `Password`)**: Hak akses admin diverifikasi berdasarkan `role` pada database server, lengkap dengan aktivasi administrator utama saat instalasi awal.
- **Pembatasan Percobaan (*Rate Limiting*)**: Proteksi otomatis terhadap percobaan login, pendaftaran, dan permintaan pemulihan berulang.

### 2. Dashboard Mahasiswa
- **Beranda Ringkasan**: Menampilkan identitas akademik (NIM, Program Studi, Fakultas, Angkatan), progres target poin SKPI, serta statistik pengajuan (diajukan, disetujui, menunggu, ditolak/revisi).
- **Data Aktivitas & Pengajuan**: Formulir pengajuan lengkap beserta unggah dokumen bukti (`PDF`, `JPG`, `PNG`, `WEBP` maks. 5 MB), edit pengajuan sebelum diverifikasi, hapus pengajuan yang diizinkan, serta unggah ulang dokumen saat diminta revisi oleh admin.
- **Rekap & Transkrip SKPI**: Rincian poin per kategori, daftar aktivitas terverifikasi, dan unduh laporan rekap SKPI dalam format **PDF**.
- **Profil Saya & Keamanan**: Pembaruan profil realtime (nama, email, nomor HP, bio, foto profil, data akademik) dan fitur ubah PIC secara mandiri.

### 3. Dashboard Administrator (BKA)
- **Ringkasan Eksekutif**: Pemantauan jumlah mahasiswa terdaftar, total pengajuan, antrean verifikasi, pengajuan disetujui, dan pengajuan revisi/ditolak.
- **Manajemen Data Mahasiswa**: Pencarian cepat berdasarkan NIM/nama, tambah/ubah/hapus mahasiswa, aktivasi/nonaktifkan akun, terbitkan ulang PIC (termasuk penanganan permintaan lupa PIC), dan lihat detail aktivitas tiap mahasiswa.
- **Verifikasi Aktivitas & Pratinjau Dokumen**: Peninjau dokumen terintegrasi langsung di halaman, tindakan **Setujui**, **Minta Perbaikan**, atau **Tolak** dengan catatan verifikasi serta penetapan poin otomatis/terhitung ulang tanpa duplikasi.
- **Kategori & Aturan Poin Dinamis**: Pengelolaan penuh kategori SKPI dan matriks poin berdasarkan kategori, tingkat kegiatan (*Universitas, Regional, Nasional, Internasional*), dan jenis prestasi tanpa nilai hardcode.
- **Laporan SKPI**: Filter laporan berdasarkan fakultas, program studi, angkatan, dan status verifikasi serta ekspor langsung ke **PDF** dan **Excel (.xlsx)**.
- **Pengaturan Sistem & Favicon**: Pengaturan nama institusi, unit verifikator, target poin minimal, tahun akademik, serta pengelolaan **Favicon Kustom** (pratinjau tab browser/mode terang/gelap, input URL, atau unggah media lokal).
- **Mode Siang & Malam**: Dukungan penuh *Light/Dark Mode* di seluruh halaman login dan dashboard.

---

## Arsitektur & Keamanan

| Lapisan | Implementasi Keamanan |
| :--- | :--- |
| **Kredensial Supabase** | Hanya `SUPABASE_URL` dan `SUPABASE_ANON_KEY` yang disimpan di environment backend (`process.env`), tidak pernah diekspos ke bundle frontend. |
| **Penyimpanan Rahasia** | Seluruh PIC mahasiswa dan password admin di-hash menggunakan `crypto.scryptSync` + salt acak per pengguna dan diverifikasi via `crypto.timingSafeEqual`. |
| **Sesi Autentikasi** | Token sesi bertanda tangan `HMAC-SHA256` dikirim melalui header `Authorization: Bearer` dan disimpan eksklusif di memori aplikasi (*no localStorage*). |
| **Kontrol Akses (RBAC)** | Role (`student` / `admin`) dan kepemilikan sumber daya diperiksa ulang oleh middleware server pada setiap permintaan API terlindungi. |
| **Perhitungan Poin** | Fungsi `recalculateStudentPoints` & trigger PostgreSQL menjamin total poin mahasiswa selalu sinkron dan bebas duplikasi saat verifikasi ulang. |
| **Unggahan Berkas & SVG** | Validasi MIME type, batas ukuran berkas, sanitasi konten SVG dari skrip aktif, serta penyimpanan privat pada bucket `skpi-documents`. |

---

## Teknologi yang Digunakan

| Kategori | Teknologi |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Motion |
| **Backend** | Node.js, Express.js (`tsx`), Multer, Server-Sent Events (SSE) |
| **Database & Storage** | Supabase (PostgreSQL, Row Level Security, Realtime, Private Storage) |
| **Fallback Lokal** | Node `node:sqlite` otomatis aktif apabila env Supabase belum diisi saat preview |
| **Ekspor Dokumen** | `jspdf`, `jspdf-autotable` (PDF), `exceljs` (Excel `.xlsx`) |
| **Build Tool** | Vite 8, `tsc` TypeScript Compiler |

---

## Struktur Basis Data Supabase

Skema database lengkap tersedia di `supabase/schema.sql` dan mencakup:

- **Tabel Inti**: `profiles`, `students`, `admins`, `skpi_categories`, `skpi_point_rules`, `skpi_activities`, `skpi_documents`, `skpi_verifications`, `skpi_settings`
- **Fungsi & Trigger**: `touch_updated_at()`, `sync_profile_full_name()`, `recalculate_student_skpi_points()`, dan `register_student_account()`
- **Supabase Storage**: Bucket privat `skpi-documents` beserta kebijakan akses objek
- **Supabase Realtime**: Publikasi `supabase_realtime` untuk `profiles`, `students`, `admins`, `skpi_activities`, dan `skpi_settings`

---

## Struktur Proyek

```text
.
├── public/
│   └── favicon.svg                 # Ikon default aplikasi SKPI UMM
├── server/
│   ├── crypto.ts                   # Hashing scrypt, token sesi HMAC, dan rate limiter
│   └── db.ts                       # Repositori data Supabase PostgreSQL & fallback SQLite
├── src/
│   ├── components/
│   │   ├── AdminDashboard.tsx      # Dashboard admin, verifikasi, aturan poin, & laporan
│   │   ├── DocumentViewerModal.tsx # Modal peninjau sertifikat PDF & gambar
│   │   ├── LoginPage.tsx           # Halaman login, Daftar Mahasiswa, Lupa PIC, & setup admin
│   │   ├── ProfileSettingsPanel.tsx# Panel Profil Saya (edit realtime, avatar, ubah PIC/password)
│   │   ├── StatusLabel.tsx         # Label status verifikasi & tingkat kegiatan
│   │   ├── StudentDashboard.tsx    # Dashboard mahasiswa, pengajuan aktivitas, & rekap SKPI
│   │   ├── ThemeToggle.tsx         # Pengalih mode siang/malam
│   │   └── ToastBanner.tsx         # Notifikasi umpan balik aksi pengguna
│   ├── lib/
│   │   ├── api.ts                  # Klien API terpusat dengan Bearer token di memori
│   │   └── export.ts               # Generator laporan PDF & Excel (.xlsx)
│   ├── types/
│   │   └── skpi.ts                 # Definisi tipe TypeScript domain SKPI
│   ├── App.tsx                     # Root aplikasi, sinkronisasi SSE profil, & manajemen tema
│   ├── index.css                   # Konfigurasi Tailwind CSS v4 & token tema
│   └── main.tsx                    # Entry point React
├── supabase/
│   └── schema.sql                  # Skema PostgreSQL, migrasi idempoten, RLS, Storage, & Realtime
├── .env.example                    # Template variabel lingkungan (2 variabel Supabase)
├── index.html                      # Entry point HTML & metadata portal
├── package.json                    # Dependensi dan skrip npm
└── server.ts                       # Server Express API & integrasi Vite middleware
```

---

## Panduan Instalasi & Menjalankan

### 1. Instalasi Dependensi
```bash
npm install
```

### 2. Konfigurasi Variabel Lingkungan
Salin `.env.example` menjadi `.env`, lalu isi kredensial proyek Supabase khusus aplikasi SKPI ini:
```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
```
> **Catatan:** Cukup konfigurasi 2 variabel di atas (`SUPABASE_URL` dan `SUPABASE_ANON_KEY`). Jangan pernah menyimpan kunci rahasia di sisi frontend.

### 3. Inisialisasi Database Supabase
1. Buka **SQL Editor** pada dashboard proyek Supabase Anda.
2. Salin seluruh isi berkas `supabase/schema.sql` dan jalankan (*Run*).
3. Pastikan bucket `skpi-documents` dan seluruh tabel berhasil dibuat tanpa galat.

### 4. Jalankan Aplikasi
```bash
# Mode pengembangan (Express + Vite pada port 3000)
npm run dev

# Build produksi & jalankan server
npm run build
npm start
```

---

## Daftar Perintah NPM

| Perintah | Deskripsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server Express dan Vite dev middleware pada port `3000`. |
| `npm run build` | Mem-build aset frontend produksi ke direktori `dist/`. |
| `npm start` | Menjalankan server aplikasi pada mode produksi. |
| `npm run lint` | Menjalankan pengecekan tipe TypeScript (`tsc --noEmit`). |
| `npm run preview` | Menjalankan pratinjau hasil build Vite. |
| `npm run clean` | Menghapus direktori hasil build sementara (`dist`). |

---

<div align="center">
  <sub><strong>SKPI UMM</strong> — Proyek Mandiri Sistem Informasi Surat Keterangan Pendamping Ijazah Universitas Muhammadiyah Malang</sub>
</div>
