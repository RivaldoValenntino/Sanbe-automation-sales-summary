import React, { useState } from 'react';
import { Database, X, CheckCircle2, UploadCloud } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

export default function SupabaseGuideModal({
  open,
  onClose,
  dbMode,
  onSeedSupabase,
}) {
  const [seeding, setSeeding] = useState(false);
  const [message, setMessage] = useState('');

  if (!open) return null;

  const handleSeed = async () => {
    setSeeding(true);
    setMessage('');
    try {
      await onSeedSupabase();
      setMessage('Berhasil mengisi & menyinkronkan 341 Produk SANBE, 83 RS/Outlet, 769 Dokter Masterlist BF1, Diskon BF1-1, & Padanan Obat ke Supabase!');
    } catch (err) {
      setMessage(`Gagal mengisi data: ${err.message}`);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-emerald-600" />
            <h3 className="text-base font-bold text-slate-900">
              Konfigurasi & Sinkronisasi Supabase
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs text-slate-700">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="font-semibold text-slate-900">
              Status Saat Ini:{' '}
              {dbMode === 'supabase' ? (
                <span className="text-emerald-700">Terhubung Penuh ke Supabase</span>
              ) : dbMode === 'supabase_unseeded' ? (
                <span className="text-amber-700">
                  Terhubung ke Supabase (Tabel masih kosong — klik tombol Isi Data di bawah)
                </span>
              ) : (
                <span className="text-amber-700">
                  Mode Offline (Penyimpanan browser lokal — isi pengaturan koneksi untuk hubungkan ke Supabase)
                </span>
              )}
            </div>
          </div>

          <ol className="list-decimal space-y-2 pl-5 leading-relaxed">
            <li>
              Buat project baru di <strong>Supabase Dashboard</strong>, lalu buka menu <strong>SQL Editor</strong>.
            </li>
            <li>
              Jalankan file{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-900">
                supabase/migrations/001_initial_schema.sql
              </code>{' '}
              untuk membuat seluruh tabel (<code className="rounded bg-slate-100 px-1">sanbe_products</code>,{' '}
              <code className="rounded bg-slate-100 px-1">hospitals</code>,{' '}
              <code className="rounded bg-slate-100 px-1">doctors</code>,{' '}
              <code className="rounded bg-slate-100 px-1">hospital_doctors</code>,{' '}
              <code className="rounded bg-slate-100 px-1">hospital_drug_mappings</code>,{' '}
              <code className="rounded bg-slate-100 px-1">hospital_discounts</code>,{' '}
              <code className="rounded bg-slate-100 px-1">sales_recaps</code>,{' '}
              <code className="rounded bg-slate-100 px-1">sales_recap_items</code>). (Atau jalankan{' '}
              <code className="rounded bg-slate-100 px-1">003_doctors_and_hospital_doctors.sql</code> dan{' '}
              <code className="rounded bg-slate-100 px-1">004_nio_concat_fields.sql</code> bila DB lama sudah dibuat sebelumnya).
            </li>
            <li>
              Untuk pembaruan <strong>MASTERLIST BF1 2020 UPDATE ALDI</strong> (83 Outlet/RS, 769 Dokter, 859 Relasi RS-Dokter) ke database Supabase yang sudah ada, jalankan{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-900">
                supabase/migrations/005_masterlist_bf1_2020.sql
              </code>{' '}
              atau klik tombol <strong>Isi Data Awal ke Supabase</strong> di bawah.
            </li>
            <li>
              File <code className="rounded bg-slate-100 px-1">.env</code> berisi{' '}
              <code className="rounded bg-slate-100 px-1">VITE_SUPABASE_URL</code> dan{' '}
              <code className="rounded bg-slate-100 px-1">VITE_SUPABASE_ANON_KEY</code>.
            </li>
          </ol>

          {isSupabaseConfigured && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <div className="text-emerald-900">
                Kredensial <code>.env</code> terdeteksi. Klik tombol di samping untuk sinkronisasi langsung Masterlist BF1, Obat, &amp; Diskon ke Supabase.
              </div>
              <button
                type="button"
                onClick={handleSeed}
                disabled={seeding}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <UploadCloud className="h-4 w-4" />
                {seeding ? 'Menyinkronkan...' : 'Isi Data Awal ke Supabase'}
              </button>
            </div>
          )}

          {message && (
            <div className="flex items-center gap-2 rounded-lg bg-blue-50 p-3 font-medium text-blue-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
