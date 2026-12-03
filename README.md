# SANBE Monitor Sales & Rekap BT Apotek RS

Sistem rekap penggunaan obat SANBE per dokter & per rumah sakit menggunakan **React JS**, **Tailwind CSS**, **Handsontable**, dan **Supabase**, yang menghasilkan **Web Preview**, **PDF Output**, dan **Excel (.xlsx)** identik dengan format `003R 031 09.26-10.26.pdf`.

## Fitur Utama
1. **Input Copy-Paste Excel via Handsontable**
   - Mendukung paste langsung dari Excel laporan penjualan dokter (`nov26m1.xlsx`, `nov26m2.xlsx`, `nov26m3.xlsx`):
     - Paste **2 kolom** (`Nama Item | Jumlah`), **3 kolom** (`Nama Item | Satuan | Jumlah`), atau **baris penuh Excel** (`A:Q` / `A:S`).
   - Otomatis membersihkan baris header/footer laporan dan memecah per dokter jika banyak dokter di-paste sekaligus.
2. **Mapping Rumah Sakit ↔ Dokter (Many-to-Many) & Mapping Obat RS**
   - Satu Rumah Sakit dapat memiliki banyak Dokter praktik, dan satu Dokter dapat praktik di banyak Rumah Sakit (pre-seeded `185` dokter & `217` relasi di grup RS Melinda, termasuk `29` dokter multi-RS seperti `Yulia Suryakusuma`, `Franky Angijaya Tumiwa`, `Sindy Atmadja`, dll).
   - Mapping Obat RS: pre-seeded dari `DAFTAR HARGA 2 FEB 2026.xlsx` (`Sheet2` — HNA satuan paten) serta mapping awal `RSIA MELINDA`, `RS MELINDA 2`, dan `RS MELINDA 3 CVC`.
3. **Rekap & Input Obat Diskon (`TOTAL BT`)**
   - Mendukung rekap detail **1 Dokter** maupun **Seluruh Dokter di 1 Rumah Sakit** sekaligus.
   - Menampilkan referensi diskon dari `REKAP DISCOUNT BF1-1.xlsx` per RS (`DISC ON`, `R4`, `USER`, `BO`).
   - `VALUE = UNIT × HNA`, `TOTAL = Σ VALUE`, `TOTAL BT = % BT × Σ VALUE obat dicentang`.
4. **Output PDF, Web Preview, & Excel (.xlsx)**
   - **PDF Per Dokter** (identik `003R 031 09.26-10.26.pdf`, bisa single atau multi-periode).
   - **PDF & Excel Laporan Rumah Sakit** (Ringkasan Per Dokter di RS tersebut + Total Obat RS + halaman detail masing-masing dokter).

## Menjalankan Secara Lokal
```bash
npm install
npm run dev
```

## Menghubungkan ke Supabase
1. Buat project baru di Supabase Dashboard.
2. Buka **SQL Editor** dan jalankan secara berurutan:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_seed_data.sql`
   - *(Opsional jika mengupgrade database lama)* `supabase/migrations/003_doctors_and_hospital_doctors.sql`
3. Salin `.env.example` menjadi `.env` lalu isi:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```
4. Restart `npm run dev`. Jika `.env` belum diisi, aplikasi otomatis berjalan dalam **Mode Lokal (LocalStorage)** dengan data master dan mapping awal yang sama.
