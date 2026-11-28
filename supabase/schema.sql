-- ============================================================================
-- SKPI UMM - Supabase PostgreSQL Schema, Triggers, Storage & RLS Policies
-- Proyek mandiri (standalone) Sistem Informasi SKPI Universitas Muhammadiyah Malang
-- Aman dijalankan ulang (idempotent) baik untuk database baru maupun pembaruan.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES: Identitas pengguna, role, profil dasar, dan status akun
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  identifier text not null unique, -- NIM untuk mahasiswa, NIDN/NIP untuk admin
  role text not null check (role in ('student', 'admin')),
  full_name text not null,
  email text,
  phone text,
  bio text,
  avatar_url text,
  avatar_storage_path text,
  registered_via text not null default 'admin' check (registered_via in ('admin', 'self_register')),
  theme_preference text not null default 'light' check (theme_preference in ('light', 'dark')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. STUDENTS: Informasi mahasiswa (NIM, nama, fakultas, prodi, angkatan, total poin)
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  nim text not null unique,
  full_name text not null,
  faculty text not null,
  study_program text not null,
  cohort_year integer not null check (cohort_year >= 2000 and cohort_year <= 2100),
  pic_hash text not null, -- scrypt salted hash (salt:hash), tidak pernah plaintext
  total_points integer not null default 0 check (total_points >= 0),
  recovery_requested_at timestamptz,
  recovery_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. ADMINS: Informasi admin dengan NIDN/NIP
create table if not exists public.admins (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  nidn_nip text not null unique,
  full_name text not null,
  unit_name text not null default 'Biro Kemahasiswaan UMM',
  password_hash text not null, -- scrypt salted hash (salt:hash)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. SKPI CATEGORIES: Kategori aktivitas dinamis
create table if not exists public.skpi_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  description text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. SKPI POINT RULES: Aturan penilaian poin dinamis (bukan hardcode di kode)
create table if not exists public.skpi_point_rules (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.skpi_categories(id) on delete cascade,
  level text not null check (level in ('universitas', 'regional', 'nasional', 'internasional')),
  achievement_type text not null, -- misal: Juara / Terbaik, Peserta / Anggota, Pemakalah
  base_points integer not null check (base_points >= 0),
  criteria_notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category_id, level, achievement_type)
);

-- 6. SKPI ACTIVITIES: Data aktivitas yang diajukan mahasiswa
create table if not exists public.skpi_activities (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  category_id uuid not null references public.skpi_categories(id) on delete restrict,
  title text not null,
  organizer text not null,
  activity_date date not null,
  certificate_number text not null,
  level text not null check (level in ('universitas', 'regional', 'nasional', 'internasional')),
  achievement_type text not null default 'Peserta / Anggota',
  description text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'revision_required')),
  awarded_points integer not null default 0 check (awarded_points >= 0),
  latest_admin_note text not null default '',
  verified_by uuid references public.admins(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. SKPI DOCUMENTS: Dokumen sertifikat dan bukti kegiatan
create table if not exists public.skpi_documents (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.skpi_activities(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  file_size integer not null check (file_size > 0),
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 8. SKPI VERIFICATIONS: Riwayat verifikasi dan catatan admin
create table if not exists public.skpi_verifications (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.skpi_activities(id) on delete cascade,
  admin_id uuid not null references public.admins(id) on delete restrict,
  previous_status text not null,
  new_status text not null check (new_status in ('pending', 'approved', 'rejected', 'revision_required')),
  points_assigned integer not null default 0 check (points_assigned >= 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 9. SKPI SETTINGS: Pengaturan sistem dinamis
create table if not exists public.skpi_settings (
  key text primary key,
  value text not null,
  description text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- MIGRASI IDEMPOTEN KOLOM TAMBAHAN (Aman untuk pembaruan schema yang sudah ada)
-- ============================================================================
alter table public.profiles
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists bio text,
  add column if not exists avatar_url text,
  add column if not exists avatar_storage_path text,
  add column if not exists registered_via text not null default 'admin',
  add column if not exists theme_preference text not null default 'light',
  add column if not exists is_active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_theme_preference_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_theme_preference_check
      check (theme_preference in ('light', 'dark'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_registered_via_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_registered_via_check
      check (registered_via in ('admin', 'self_register'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_identifier_min_len'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_identifier_min_len
      check (length(trim(identifier)) >= 5);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'students_nim_min_len'
      and conrelid = 'public.students'::regclass
  ) then
    alter table public.students
      add constraint students_nim_min_len
      check (length(trim(nim)) >= 5);
  end if;
end $$;

alter table public.students
  add column if not exists recovery_requested_at timestamptz,
  add column if not exists recovery_note text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.admins
  add column if not exists unit_name text not null default 'Biro Kemahasiswaan UMM',
  add column if not exists updated_at timestamptz not null default now();

alter table public.skpi_activities
  add column if not exists achievement_type text not null default 'Peserta / Anggota',
  add column if not exists latest_admin_note text not null default '',
  add column if not exists verified_by uuid references public.admins(id) on delete set null,
  add column if not exists verified_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- ============================================================================
-- INDEKS PENCARIAN & FILTER
-- ============================================================================
create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_identifier on public.profiles(identifier);
create index if not exists idx_profiles_identifier_lower on public.profiles(lower(identifier));
create index if not exists idx_students_nim on public.students(nim);
create index if not exists idx_students_nim_lower on public.students(lower(nim));
create index if not exists idx_students_faculty_prodi on public.students(faculty, study_program, cohort_year);
create index if not exists idx_students_recovery on public.students(recovery_requested_at) where recovery_requested_at is not null;
create index if not exists idx_activities_student on public.skpi_activities(student_id);
create index if not exists idx_activities_category on public.skpi_activities(category_id);
create index if not exists idx_activities_status on public.skpi_activities(status);
create index if not exists idx_activities_date on public.skpi_activities(activity_date desc);
create index if not exists idx_documents_activity on public.skpi_documents(activity_id);
create index if not exists idx_verifications_activity on public.skpi_verifications(activity_id);

-- ============================================================================
-- TRIGGER OTOMATIS updated_at & SINKRONISASI NAMA PROFIL
-- ============================================================================
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

drop trigger if exists trg_students_updated_at on public.students;
create trigger trg_students_updated_at
before update on public.students
for each row execute function public.touch_updated_at();

drop trigger if exists trg_admins_updated_at on public.admins;
create trigger trg_admins_updated_at
before update on public.admins
for each row execute function public.touch_updated_at();

drop trigger if exists trg_categories_updated_at on public.skpi_categories;
create trigger trg_categories_updated_at
before update on public.skpi_categories
for each row execute function public.touch_updated_at();

drop trigger if exists trg_point_rules_updated_at on public.skpi_point_rules;
create trigger trg_point_rules_updated_at
before update on public.skpi_point_rules
for each row execute function public.touch_updated_at();

drop trigger if exists trg_activities_updated_at on public.skpi_activities;
create trigger trg_activities_updated_at
before update on public.skpi_activities
for each row execute function public.touch_updated_at();

drop trigger if exists trg_settings_updated_at on public.skpi_settings;
create trigger trg_settings_updated_at
before update on public.skpi_settings
for each row execute function public.touch_updated_at();

create or replace function public.sync_profile_full_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if new.full_name is distinct from old.full_name then
    if tg_table_name = 'profiles' then
      update public.students set full_name = new.full_name, updated_at = now() where profile_id = new.id and full_name is distinct from new.full_name;
      update public.admins set full_name = new.full_name, updated_at = now() where profile_id = new.id and full_name is distinct from new.full_name;
    elsif tg_table_name in ('students', 'admins') then
      update public.profiles set full_name = new.full_name, updated_at = now() where id = new.profile_id and full_name is distinct from new.full_name;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_profile_name on public.profiles;
create trigger trg_sync_profile_name
after update of full_name on public.profiles
for each row execute function public.sync_profile_full_name();

drop trigger if exists trg_sync_student_name on public.students;
create trigger trg_sync_student_name
after update of full_name on public.students
for each row execute function public.sync_profile_full_name();

drop trigger if exists trg_sync_admin_name on public.admins;
create trigger trg_sync_admin_name
after update of full_name on public.admins
for each row execute function public.sync_profile_full_name();

-- ============================================================================
-- TRIGGER ANTI-DUPLIKASI POIN: Selalu hitung ulang total_points dari aktivitas
-- berstatus 'approved' agar verifikasi ulang atau perubahan status tidak
-- pernah menggandakan poin mahasiswa.
-- ============================================================================
create or replace function public.recalculate_student_skpi_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_student_id uuid;
begin
  target_student_id := coalesce(new.student_id, old.student_id);

  update public.students
  set
    total_points = coalesce((
      select sum(a.awarded_points)
      from public.skpi_activities a
      where a.student_id = target_student_id
        and a.status = 'approved'
    ), 0),
    updated_at = now()
  where id = target_student_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_recalculate_skpi_points on public.skpi_activities;
create trigger trg_recalculate_skpi_points
after insert or update of status, awarded_points or delete
on public.skpi_activities
for each row
execute function public.recalculate_student_skpi_points();

-- ============================================================================
-- FUNGSI PENDAFTARAN MANDIRI MAHASISWA (Atomik: profiles + students)
-- Selalu menetapkan role = 'student' dan total_points = 0 di sisi database.
-- ============================================================================
create or replace function public.register_student_account(
  p_nim text,
  p_full_name text,
  p_faculty text,
  p_study_program text,
  p_cohort_year integer,
  p_email text,
  p_pic_hash text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nim text := trim(p_nim);
  v_profile_id uuid := gen_random_uuid();
begin
  if length(v_nim) < 5 then
    raise exception 'NIM minimal 5 karakter.';
  end if;

  if exists (select 1 from public.profiles where lower(identifier) = lower(v_nim))
     or exists (select 1 from public.students where lower(nim) = lower(v_nim)) then
    raise exception 'NIM sudah terdaftar.';
  end if;

  insert into public.profiles (
    id, identifier, role, full_name, email, registered_via, is_active, created_at, updated_at
  ) values (
    v_profile_id, v_nim, 'student', trim(p_full_name), nullif(trim(coalesce(p_email, '')), ''), 'self_register', true, now(), now()
  );

  insert into public.students (
    id, profile_id, nim, full_name, faculty, study_program, cohort_year, pic_hash, total_points, created_at, updated_at
  ) values (
    gen_random_uuid(), v_profile_id, v_nim, trim(p_full_name), trim(p_faculty), trim(p_study_program), p_cohort_year, p_pic_hash, 0, now(), now()
  );

  return v_profile_id;
end;
$$;

-- ============================================================================
-- PENGATURAN DASAR SISTEM (Aman jika sudah ada)
-- ============================================================================
insert into public.skpi_settings (key, value, description)
values
  ('institution_name', 'Universitas Muhammadiyah Malang', 'Nama perguruan tinggi penerbit SKPI'),
  ('skpi_unit_name', 'Biro Kemahasiswaan dan Alumni (BKA) UMM', 'Unit verifikator resmi SKPI'),
  ('min_points_target', '100', 'Target minimal poin SKPI kelulusan mahasiswa'),
  ('academic_year', '2026/2027', 'Tahun akademik berjalan'),
  ('favicon_url', '/favicon.svg', 'URL atau path favicon aplikasi SKPI UMM')
on conflict (key) do nothing;

-- ============================================================================
-- HAK AKSES TABEL POSTGRESQL & ROW LEVEL SECURITY (RLS)
-- Catatan Arsitektur: SUPABASE_URL dan SUPABASE_ANON_KEY hanya disimpan di
-- backend Express (process.env) dan tidak pernah diekspos ke browser.
-- Seluruh validasi sesi, hash scrypt, dan pembatasan role dijalankan oleh
-- backend Express sebelum mengakses Supabase.
-- ============================================================================
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated, service_role;

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.admins enable row level security;
alter table public.skpi_categories enable row level security;
alter table public.skpi_point_rules enable row level security;
alter table public.skpi_activities enable row level security;
alter table public.skpi_documents enable row level security;
alter table public.skpi_verifications enable row level security;
alter table public.skpi_settings enable row level security;

drop policy if exists "profiles_server_access" on public.profiles;
create policy "profiles_server_access" on public.profiles
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "students_server_access" on public.students;
create policy "students_server_access" on public.students
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "admins_server_access" on public.admins;
create policy "admins_server_access" on public.admins
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "categories_server_access" on public.skpi_categories;
create policy "categories_server_access" on public.skpi_categories
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "point_rules_server_access" on public.skpi_point_rules;
create policy "point_rules_server_access" on public.skpi_point_rules
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "activities_server_access" on public.skpi_activities;
create policy "activities_server_access" on public.skpi_activities
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "documents_server_access" on public.skpi_documents;
create policy "documents_server_access" on public.skpi_documents
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "verifications_server_access" on public.skpi_verifications;
create policy "verifications_server_access" on public.skpi_verifications
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "settings_server_access" on public.skpi_settings;
create policy "settings_server_access" on public.skpi_settings
  for all to anon, authenticated using (true) with check (true);

-- ============================================================================
-- SUPABASE STORAGE BUCKET & RLS POLICIES
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'skpi-documents',
  'skpi-documents',
  false,
  5242880,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/x-icon',
    'image/vnd.microsoft.icon',
    'image/svg+xml'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "skpi_storage_server_read" on storage.objects;
create policy "skpi_storage_server_read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'skpi-documents');

drop policy if exists "skpi_storage_server_insert" on storage.objects;
create policy "skpi_storage_server_insert" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'skpi-documents');

drop policy if exists "skpi_storage_server_update" on storage.objects;
create policy "skpi_storage_server_update" on storage.objects
  for update to anon, authenticated using (bucket_id = 'skpi-documents') with check (bucket_id = 'skpi-documents');

drop policy if exists "skpi_storage_server_delete" on storage.objects;
create policy "skpi_storage_server_delete" on storage.objects
  for delete to anon, authenticated using (bucket_id = 'skpi-documents');

-- ============================================================================
-- SUPABASE REALTIME: Aktifkan replikasi perubahan profil & aktivitas realtime
-- ============================================================================
alter table public.profiles replica identity full;
alter table public.students replica identity full;
alter table public.admins replica identity full;

do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array['profiles', 'students', 'admins', 'skpi_activities', 'skpi_settings'] loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end $$;
