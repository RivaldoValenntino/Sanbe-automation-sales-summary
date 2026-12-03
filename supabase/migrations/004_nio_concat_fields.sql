-- Migrasi Tambahan: Kolom Kode RS, Kode Tim, Urut Dokter untuk Otomatisasi NIO & Footer Dokter PDF
begin;

alter table public.hospitals
  add column if not exists nio_hospital_code text not null default '003R',
  add column if not exists default_team_code text not null default 'BF1';

alter table public.hospital_doctors
  add column if not exists doctor_seq_code text not null default '001';

alter table public.sales_recaps
  add column if not exists show_doctor_footer boolean not null default true,
  add column if not exists doctor_footer_text text not null default '';

commit;
