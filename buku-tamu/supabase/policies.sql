-- ============================================================================
-- Row Level Security & hak akses
-- Jalankan setelah supabase/schema.sql
-- ============================================================================

begin;

alter table public.buku_tamu add column if not exists deleted_at timestamptz;
create index if not exists idx_tamu_sampah on public.buku_tamu (deleted_at desc, id)
  where deleted_at is not null;

alter table public.buku_tamu enable row level security;
alter table public.profiles enable row level security;

-- ----------------------------------------------------------------------------
-- Helper: cek apakah user yang login adalah admin.
-- SECURITY DEFINER agar tidak memicu rekursi RLS pada tabel profiles.
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ----------------------------------------------------------------------------
-- Hak akses tabel
-- ----------------------------------------------------------------------------
revoke all on public.buku_tamu from anon, authenticated;

grant usage on schema public to anon, authenticated;
grant insert (tanggal, nama, asal_instansi, tujuan) on public.buku_tamu to anon, authenticated;
grant select, update (tanggal, nama, asal_instansi, tujuan) on public.buku_tamu to authenticated;
grant select on public.profiles to authenticated;

grant execute on function public.kunjungan_harian(date, date) to authenticated;
grant execute on function public.kunjungan_bulanan(int) to authenticated;

-- Fungsi agregasi tidak boleh dipanggil tamu (anon).
revoke all on function public.kunjungan_harian(date, date) from public, anon;
revoke all on function public.kunjungan_bulanan(int) from public, anon;

-- ----------------------------------------------------------------------------
-- Policy buku_tamu
-- Tamu (anon): hanya boleh INSERT, tidak boleh membaca data siapa pun.
-- Admin      : baca dan edit data aktif, hapus dan pulihkan melalui RPC.
-- ----------------------------------------------------------------------------
drop policy if exists "buku_tamu_insert_publik" on public.buku_tamu;
create policy "buku_tamu_insert_publik"
  on public.buku_tamu
  for insert
  to anon, authenticated
  with check (deleted_at is null);

drop policy if exists "buku_tamu_select_admin" on public.buku_tamu;
create policy "buku_tamu_select_admin"
  on public.buku_tamu
  for select
  to authenticated
  using (public.is_admin() and deleted_at is null);

drop policy if exists "buku_tamu_update_admin" on public.buku_tamu;
create policy "buku_tamu_update_admin"
  on public.buku_tamu
  for update
  to authenticated
  using (public.is_admin() and deleted_at is null)
  with check (public.is_admin() and deleted_at is null);

drop policy if exists "buku_tamu_delete_admin" on public.buku_tamu;
-- ----------------------------------------------------------------------------
-- Policy profiles
-- Setiap user hanya dapat membaca profilnya sendiri.
-- ----------------------------------------------------------------------------
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

-- ----------------------------------------------------------------------------
-- Catatan operasional:
-- 1. Di Supabase Dashboard -> Authentication -> Providers -> Email,
--    matikan "Enable sign ups" agar tidak ada pendaftaran publik.
-- 2. Buat akun admin melalui Authentication -> Users -> Add user.
-- 3. Promosikan akun tersebut menjadi admin:
--      update public.profiles set role = 'admin' where id = '<USER_UUID>';
-- 4. Jangan pernah memakai service_role key di frontend.
-- ----------------------------------------------------------------------------

-- Sampah hanya dapat dibaca lewat RPC. RLS menyembunyikannya dari semua
-- kueri biasa, termasuk agregasi grafik yang berjalan sebagai pemanggil.
create or replace function public.daftar_sampah()
returns setof public.buku_tamu
language sql stable security definer set search_path = ''
as $$
  select * from public.buku_tamu
  where public.is_admin() and deleted_at is not null
  order by deleted_at desc, id;
$$;

create or replace function public.ubah_status_tamu(p_id uuid, p_hapus boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise insufficient_privilege;
  end if;
  update public.buku_tamu
  set deleted_at = case when p_hapus then now() else null end
  where id = p_id and (deleted_at is null) = p_hapus;
  if not found then
    raise exception 'Status data sudah berubah atau data tidak ditemukan.';
  end if;
end;
$$;

-- Simpan identitas admin dan ID kunjungan tanpa menyalin isi formulir.
create table if not exists public.aktivitas_admin (
  id bigint generated always as identity primary key,
  waktu timestamptz not null default now(),
  admin_id uuid not null,
  admin_nama text not null,
  aksi text not null,
  tamu_id uuid
);
alter table public.aktivitas_admin enable row level security;
revoke all on public.aktivitas_admin from public, anon, authenticated;
grant select on public.aktivitas_admin to authenticated;
drop policy if exists "aktivitas_select_admin" on public.aktivitas_admin;
create policy "aktivitas_select_admin" on public.aktivitas_admin
  for select to authenticated using (public.is_admin());

-- Perubahan data tercatat dalam transaksi yang sama, termasuk lewat API.
create or replace function public.log_perubahan_tamu()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  tindakan text;
begin
  if not public.is_admin() then return new; end if;
  tindakan := case
    when tg_op = 'INSERT' then 'tambah'
    when old.deleted_at is null and new.deleted_at is not null then 'hapus'
    when old.deleted_at is not null and new.deleted_at is null then 'pulihkan'
    else 'edit' end;
  insert into public.aktivitas_admin (admin_id, admin_nama, aksi, tamu_id)
    select id, nama, tindakan, new.id from public.profiles where id = auth.uid();
  return new;
end;
$$;
drop trigger if exists log_perubahan_tamu on public.buku_tamu;
create trigger log_perubahan_tamu after insert or update on public.buku_tamu
  for each row execute function public.log_perubahan_tamu();

-- Peristiwa antarmuka dilaporkan aplikasi. Identitas selalu dari sesi.
create or replace function public.catat_aktivitas(p_aksi text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() or p_aksi not in
    ('masuk','keluar','password','reset','ekspor_tamu','ekspor_laporan') then
    raise insufficient_privilege;
  end if;
  insert into public.aktivitas_admin (admin_id, admin_nama, aksi)
    select id, nama, p_aksi from public.profiles where id = auth.uid();
end;
$$;

revoke all on function public.daftar_sampah(), public.ubah_status_tamu(uuid, boolean),
  public.catat_aktivitas(text), public.log_perubahan_tamu() from public, anon, authenticated;
grant execute on function public.daftar_sampah(), public.ubah_status_tamu(uuid, boolean),
  public.catat_aktivitas(text) to authenticated;

commit;
