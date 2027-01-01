<div align="center">
  <img src="./public/favicon.svg" alt="Logo SKPI UMM" width="72" height="72" />
  <h1>SKPI UMM - Sistem Informasi Surat Keterangan Pendamping Ijazah</h1>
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
    <img src="https://img.shields.io/badge/Vercel-Serverless-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Architecture-Standalone_Fullstack-1D4ED8?style=flat-square" alt="Standalone Fullstack" />
    <img src="https://img.shields.io/badge/Auth-scrypt_%2B_HMAC_Bearer-0F766E?style=flat-square" alt="Security" />
    <img src="https://img.shields.io/badge/Export-PDF_%26_Excel-475569?style=flat-square" alt="PDF and Excel Export" />
    <img src="https://img.shields.io/badge/Theme-Light_%26_Dark_Mode-334155?style=flat-square" alt="Light and Dark Mode" />
  </p>
</div>

---

## Daftar Isi

- [Ringkasan Sistem](#ringkasan-sistem)
- [Fitur Utama](#fitur-utama)
- [Pemetaan Folder & Rute Sidebar](#pemetaan-folder--rute-sidebar)
- [Arsitektur & Keamanan](#arsitektur--keamanan)
- [Teknologi yang Digunakan](#teknologi-yang-digunakan)
- [Struktur Basis Data Supabase](#struktur-basis-data-supabase)
- [Struktur Proyek](#struktur-proyek)
- [Panduan Instalasi & Menjalankan](#panduan-instalasi--menjalankan)
- [Daftar Perintah NPM](#daftar-perintah-npm)
- [Daftar Pustaka](#daftar-pustaka)

---

## Ringkasan Sistem

**SKPI UMM** adalah aplikasi web mandiri (*standalone*) yang dirancang untuk memfasilitasi proses pengajuan, validasi, dan pelaporan **Surat Keterangan Pendamping Ijazah (SKPI)** antara **Mahasiswa** dan **Administrator / Verifikator BKA**. Seluruh data aktivitas, dokumen bukti, kategori, aturan poin, hingga pengaturan sistem disimpan secara terstruktur pada **Supabase (PostgreSQL & Supabase Storage)** dengan lapisan otentikasi dan validasi di sisi backend Express serta dukungan deployment serverless di **Vercel**.

---

## Fitur Utama

### 1. Autentikasi, Registrasi & Pemulihan Akun
- **Login Mahasiswa (`NIM` + `PIC`)**: Validasi kode *Personal Identification Code* terenkripsi (`scrypt`) di server, dilengkapi tombol tampilkan/sembunyikan PIC.
- **Daftar Mahasiswa Mandiri**: Calon pengguna mahasiswa dapat mendaftarkan akun baru (*NIM, Nama Lengkap, Fakultas, Program Studi, Angkatan, Email, dan PIC*) langsung sebelum masuk ke portal SKPI.
- **Pemulihan PIC (Lupa PIC)**: Mahasiswa dapat mengajukan permintaan reset PIC yang tercatat pada dashboard admin untuk diterbitkan ulang secara aman.
- **Login Admin (`NIDN/NIP` + `Password`)**: Hak akses admin diverifikasi berdasarkan `role` pada database server, lengkap dengan aktivasi administrator utama saat instalasi awal.
- **Pembatasan Percobaan (*Rate Limiting*)**: Proteksi otomatis terhadap percobaan login, pendaftaran, dan permintaan pemulihan berulang.

### 2. Dashboard Mahasiswa
- **Beranda (`beranda`)**: Menampilkan identitas akademik (NIM, Program Studi, Fakultas, Angkatan), progres target poin SKPI, serta statistik pengajuan (diajukan, disetujui, menunggu, ditolak/revisi).
- **Data Aktivitas (`data-aktivitas`)**: Daftar aktivitas terfilter, pratinjau dokumen bukti (`PDF`, `JPG`, `PNG`, `WEBP`), edit pengajuan sebelum diverifikasi, hapus pengajuan yang diizinkan, serta lihat riwayat catatan verifikasi.
- **Tambah Aktivitas (`tambah-aktivitas`)**: Formulir pengajuan lengkap beserta unggah dokumen bukti (maks. 5 MB), saran peran/poin otomatis dari aturan aktif, dan fitur kirim ulang saat revisi.
- **Rekap SKPI (`rekap-skpi`)**: Rincian poin per kategori, daftar aktivitas terverifikasi, dan unduh laporan rekap SKPI dalam format **PDF**.
- **Profil Saya (`profil-saya`)**: Mode pratinjau (*read-only*) secara default dan mode edit interaktif saat tombol **Edit Profil** ditekan (pembaruan nama, email, nomor HP, bio, foto profil, data akademik, dan ubah PIC).

### 3. Dashboard Administrator (BKA)
- **Ringkasan (`ringkasan`)**: Pemantauan jumlah mahasiswa terdaftar, total pengajuan, antrean verifikasi, pengajuan disetujui, pengajuan revisi/ditolak, dan notifikasi permintaan reset PIC.
- **Verifikasi Aktivitas (`verifikasi-aktivitas`)**: Peninjau dokumen terintegrasi langsung di halaman, tindakan **Setujui**, **Minta Perbaikan**, atau **Tolak** dengan catatan verifikasi serta penetapan poin otomatis/terhitung ulang tanpa duplikasi.
- **Data Mahasiswa (`data-mahasiswa`)**: Pencarian cepat berdasarkan NIM/nama, pratinjau foto profil mahasiswa pada tabel secara *realtime*, tambah/ubah/hapus mahasiswa, aktivasi/nonaktifkan akun, terbitkan ulang PIC, dan lihat detail aktivitas tiap mahasiswa.
- **Kategori Aktivitas (`kategori-aktivitas`)**: Pengelolaan kategori SKPI lengkap dengan kode, urutan tampil, deskripsi, dan status aktif.
- **Pengaturan Poin (`pengaturan-poin`)**: Matriks aturan poin dinamis berdasarkan kategori, tingkat kegiatan (*Universitas, Regional, Nasional, Internasional*), dan jenis prestasi tanpa nilai *hardcode*.
- **Laporan SKPI (`laporan-skpi`)**: Filter laporan berdasarkan fakultas, program studi, angkatan, dan status verifikasi serta ekspor langsung ke **PDF** dan **Excel (.xlsx)**.
- **Pengaturan Sistem (`pengaturan-sistem`)**: Pengaturan nama institusi, unit verifikator, target poin minimal, serta pengelolaan **Favicon Kustom** (pratinjau tab browser/mode terang/gelap, input URL, atau unggah media lokal).
- **Profil Saya (`profil-saya`)**: Pratinjau profil admin (*read-only*) dengan tombol **Edit Profil** dan pengelolaan ubah password aman.

---

## Pemetaan Folder & Rute Sidebar

Setiap menu pada sidebar kini dipisahkan ke dalam folder modul masing-masing di bawah `src/components/student/` dan `src/components/admin/`, serta disinkronkan dengan rute URL SPA melalui `vercel.json`:

### Sidebar Mahasiswa
| Menu Sidebar | Folder Komponen | Rute URL |
| :--- | :--- | :--- |
| **Beranda** | [`src/components/student/beranda/`](./src/components/student/beranda) | `/mahasiswa/beranda` |
| **Data Aktivitas** | [`src/components/student/data-aktivitas/`](./src/components/student/data-aktivitas) | `/mahasiswa/data-aktivitas` |
| **Tambah Aktivitas** | [`src/components/student/tambah-aktivitas/`](./src/components/student/tambah-aktivitas) | `/mahasiswa/tambah-aktivitas` |
| **Rekap SKPI** | [`src/components/student/rekap-skpi/`](./src/components/student/rekap-skpi) | `/mahasiswa/rekap-skpi` |
| **Profil Saya** | [`src/components/student/profil-saya/`](./src/components/student/profil-saya) | `/mahasiswa/profil-saya` |

### Sidebar Administrator
| Menu Sidebar | Folder Komponen | Rute URL |
| :--- | :--- | :--- |
| **Ringkasan** | [`src/components/admin/ringkasan/`](./src/components/admin/ringkasan) | `/admin/ringkasan` |
| **Verifikasi Aktivitas** | [`src/components/admin/verifikasi-aktivitas/`](./src/components/admin/verifikasi-aktivitas) | `/admin/verifikasi-aktivitas` |
| **Data Mahasiswa** | [`src/components/admin/data-mahasiswa/`](./src/components/admin/data-mahasiswa) | `/admin/data-mahasiswa` |
| **Kategori Aktivitas** | [`src/components/admin/kategori-aktivitas/`](./src/components/admin/kategori-aktivitas) | `/admin/kategori-aktivitas` |
| **Pengaturan Poin** | [`src/components/admin/pengaturan-poin/`](./src/components/admin/pengaturan-poin) | `/admin/pengaturan-poin` |
| **Laporan SKPI** | [`src/components/admin/laporan-skpi/`](./src/components/admin/laporan-skpi) | `/admin/laporan-skpi` |
| **Pengaturan Sistem** | [`src/components/admin/pengaturan-sistem/`](./src/components/admin/pengaturan-sistem) | `/admin/pengaturan-sistem` |
| **Profil Saya** | [`src/components/admin/profil-saya/`](./src/components/admin/profil-saya) | `/admin/profil-saya` |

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
| **Build & Deployment** | Vite 8, `tsc` TypeScript Compiler, `esbuild`, Vercel Serverless (`vercel.json`) |

---

## Struktur Basis Data Supabase

Skema database lengkap tersedia di [`supabase/schema.sql`](./supabase/schema.sql) dan mencakup:

- **Tabel Inti**: `profiles`, `students`, `admins`, `skpi_categories`, `skpi_point_rules`, `skpi_activities`, `skpi_documents`, `skpi_verifications`, `skpi_settings`
- **Fungsi & Trigger**: `touch_updated_at()`, `sync_profile_full_name()`, `recalculate_student_skpi_points()`, dan `register_student_account()`
- **Supabase Storage**: Bucket privat `skpi-documents` beserta kebijakan akses objek
- **Supabase Realtime**: Publikasi `supabase_realtime` untuk `profiles`, `students`, `admins`, `skpi_activities`, dan `skpi_settings`

---

## Struktur Proyek

```text
.
├── api/
│   └── index.ts                          # Entry point Vercel Serverless Function (Express API bundle)
├── public/
│   └── favicon.svg                       # Ikon default aplikasi SKPI UMM
├── server/
│   ├── app.ts                            # Router Express API, autentikasi, upload & SSE
│   ├── crypto.ts                         # Hashing scrypt, token sesi HMAC, dan rate limiter
│   └── db.ts                             # Repositori data Supabase PostgreSQL & fallback SQLite
├── src/
│   ├── components/
│   │   ├── admin/                        # Folder modul tiap menu sidebar Administrator
│   │   │   ├── data-mahasiswa/           # Manajemen data mahasiswa & foto profil realtime
│   │   │   ├── kategori-aktivitas/       # CRUD kategori SKPI
│   │   │   ├── laporan-skpi/             # Filter laporan & ekspor PDF/Excel
│   │   │   ├── pengaturan-poin/          # Matriks aturan poin SKPI
│   │   │   ├── pengaturan-sistem/        # Konfigurasi sistem & manajemen favicon
│   │   │   ├── profil-saya/              # Profil admin (mode pratinjau & edit)
│   │   │   ├── ringkasan/                # Statistik eksekutif & antrean verifikasi
│   │   │   └── verifikasi-aktivitas/     # Verifikasi pengajuan & dokumen bukti
│   │   ├── student/                      # Folder modul tiap menu sidebar Mahasiswa
│   │   │   ├── beranda/                  # Ringkasan poin, progres, & aktivitas terbaru
│   │   │   ├── data-aktivitas/           # Daftar pengajuan, filter status, & riwayat
│   │   │   ├── profil-saya/              # Profil mahasiswa (mode pratinjau & edit)
│   │   │   ├── rekap-skpi/               # Rekap poin per kategori & unduh PDF
│   │   │   └── tambah-aktivitas/         # Formulir pengajuan & revisi aktivitas
│   │   ├── AdminDashboard.tsx            # Shell dashboard admin & sinkronisasi rute sidebar
│   │   ├── DocumentViewerModal.tsx       # Modal peninjau sertifikat PDF & gambar
│   │   ├── LoginPage.tsx                 # Halaman login, Daftar Mahasiswa, Lupa PIC, & setup admin
│   │   ├── ProfileSettingsPanel.tsx      # Komponen profil (mode pratinjau terkunci & mode edit)
│   │   ├── StatusLabel.tsx               # Label status verifikasi & tingkat kegiatan
│   │   ├── StudentDashboard.tsx          # Shell dashboard mahasiswa & sinkronisasi rute sidebar
│   │   ├── ThemeToggle.tsx               # Pengalih mode siang/malam
│   │   └── ToastBanner.tsx               # Notifikasi umpan balik aksi pengguna
│   ├── lib/
│   │   ├── api.ts                        # Klien API terpusat dengan Bearer token di memori
│   │   └── export.ts                     # Generator laporan PDF & Excel (.xlsx)
│   ├── types/
│   │   └── skpi.ts                       # Definisi tipe TypeScript domain SKPI
│   ├── App.tsx                           # Root aplikasi, sinkronisasi SSE profil, & manajemen tema
│   ├── index.css                         # Konfigurasi Tailwind CSS v4 & token tema
│   └── main.tsx                          # Entry point React
├── supabase/
│   └── schema.sql                        # Skema PostgreSQL, migrasi idempoten, RLS, Storage, & Realtime
├── .env.example                          # Template variabel lingkungan (2 variabel Supabase)
├── index.html                            # Entry point HTML & metadata portal
├── package.json                          # Dependensi dan skrip npm
├── server.ts                             # Server Express API & integrasi Vite middleware
└── vercel.json                           # Konfigurasi build, serverless function, & rewrites rute sidebar Vercel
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
| `npm run build` | Mem-build aset frontend produksi ke `dist/` serta mem-bundle serverless API `api/index.ts`. |
| `npm start` | Menjalankan server aplikasi pada mode produksi. |
| `npm run lint` | Menjalankan pengecekan tipe TypeScript (`tsc --noEmit`). |
| `npm run preview` | Menjalankan pratinjau hasil build Vite. |
| `npm run clean` | Menghapus direktori hasil build sementara (`dist`). |

---

## Daftar Pustaka

Seluruh tautan referensi akademik, regulasi pendidikan tinggi, dan dokumentasi teknis di bawah ini dapat diklik langsung:

1. **Regulasi Nasional SKPI — Kemendikbud RI**  
   Kementerian Pendidikan dan Kebudayaan Republik Indonesia. (2014). *Peraturan Menteri Pendidikan dan Kebudayaan Nomor 81 Tahun 2014 tentang Ijazah, Sertifikat Kompetensi, dan Sertifikat Profesi Pendidikan Tinggi*.  
   🔗 [Buka Dokumen Permendikbud No. 81 Tahun 2014 (JDIH Kemendikbudristek)](https://jdih.kemdikbud.go.id/detail_peraturan?main=1489)

2. **Standar Nasional Pendidikan Tinggi — Kemendikbudristek**  
   Kementerian Pendidikan, Kebudayaan, Riset, dan Teknologi Republik Indonesia. (2023). *Permendikbudristek Nomor 53 Tahun 2023 tentang Penjaminan Mutu Pendidikan Tinggi*.  
   🔗 [Buka Dokumen Permendikbudristek No. 53 Tahun 2023 (JDIH Kemendikbudristek)](https://jdih.kemdikbud.go.id/sjdih/siperpu/dokumen_salinan/Permendikbudristek%20Nomor%2053%20Tahun%202023.pdf)

3. **Portal Resmi Universitas Muhammadiyah Malang (UMM)**  
   Universitas Muhammadiyah Malang. *Informasi Akademik & Kemahasiswaan UMM*.  
   🔗 [Kunjungi Website Resmi Universitas Muhammadiyah Malang](https://www.umm.ac.id/)

4. **Biro Kemahasiswaan dan Alumni (BKA) UMM**  
   Biro Kemahasiswaan dan Alumni Universitas Muhammadiyah Malang. *Layanan Kemahasiswaan & Pengembangan Prestasi Mahasiswa*.  
   🔗 [Kunjungi Portal Kemahasiswaan UMM](https://kemahasiswaan.umm.ac.id/)

5. **Dokumentasi React 19**  
   Meta Open Source. *React — The Library for Web and Native User Interfaces*.  
   🔗 [Buka Dokumentasi Resmi React](https://react.dev/)

6. **Dokumentasi TypeScript**  
   Microsoft. *TypeScript — JavaScript with Syntax for Types*.  
   🔗 [Buka Dokumentasi Resmi TypeScript](https://www.typescriptlang.org/docs/)

7. **Dokumentasi Tailwind CSS v4**  
   Tailwind Labs. *Tailwind CSS — Rapidly Build Modern Websites Without Ever Leaving Your HTML*.  
   🔗 [Buka Dokumentasi Resmi Tailwind CSS](https://tailwindcss.com/docs)

8. **Dokumentasi Express.js**  
   OpenJS Foundation. *Express — Fast, Unopinionated, Minimalist Web Framework for Node.js*.  
   🔗 [Buka Dokumentasi Resmi Express.js](https://expressjs.com/)

9. **Dokumentasi Supabase (PostgreSQL, Storage, RLS & Realtime)**  
   Supabase Inc. *The Open Source Postgres Development Platform*.  
   🔗 [Buka Dokumentasi Resmi Supabase](https://supabase.com/docs)

10. **Dokumentasi Vercel & Konfigurasi `vercel.json`**  
    Vercel Inc. *Configuring Projects with `vercel.json` & Serverless Functions*.  
    🔗 [Buka Dokumentasi Konfigurasi Vercel](https://vercel.com/docs/projects/project-configuration)

11. **Dokumentasi Vite**  
    VoidZero & Vite Contributors. *Vite — Next Generation Frontend Tooling*.  
    🔗 [Buka Dokumentasi Resmi Vite](https://vite.dev/)

12. **Dokumentasi Ekspor PDF (`jsPDF`) & Excel (`ExcelJS`)**  
    - Parallax. *jsPDF — Client-side JavaScript PDF Generation*. 🔗 [Buka Repositori & Dokumentasi jsPDF](https://github.com/parallax/jsPDF)  
    - ExcelJS Contributors. *ExcelJS — Excel Workbook Manager*. 🔗 [Buka Repositori & Dokumentasi ExcelJS](https://github.com/exceljs/exceljs)

---

<div align="center">
  <sub><strong>SKPI UMM</strong> — Proyek Mandiri Sistem Informasi Surat Keterangan Pendamping Ijazah Universitas Muhammadiyah Malang · <a href="#daftar-isi">Kembali ke Atas</a></sub>
</div>
