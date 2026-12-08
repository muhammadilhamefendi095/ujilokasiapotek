# Uji Lokasi Apotek Pratama

Aplikasi web (Next.js) untuk menguji calon lokasi outlet baru atau mitra franchise. Hasil hitung sama dengan notebook `evaluasi_apotek_parangtritis.ipynb` (diuji dengan `npm test`).

## Fitur
- Input calon lokasi (koordinat, radius), outlet pembanding (unggah Excel REALISASI atau isi manual), margin (unggah Excel mutasi persediaan), biaya, sewa, skema franchise.
- Apotek dan fasilitas kesehatan sekitar dari OpenStreetMap (gratis), data Google 1 Des 2026 (Sewon–Sleman), atau input manual.
- Model Huff untuk faktor persaingan, tiga skenario, titik impas, laba tahun pertama, biaya kesempatan bangunan, sensitivitas margin x elastisitas.
- Simpan dan muat skenario sebagai file JSON; login satu kata sandi untuk tim.

## Menjalankan lokal
```bash
npm install
cp .env.example .env.local   # isi APP_PASSWORD dan AUTH_SECRET
npm run dev                  # http://localhost:3000
npm test                     # uji model terhadap hasil notebook
```

## Deploy ke Vercel
1. Dorong folder ini ke repo GitHub.
2. Di Vercel: Add New > Project > pilih repo (Framework: Next.js, otomatis).
3. Settings > Environment Variables: tambahkan `APP_PASSWORD` dan `AUTH_SECRET` (string acak minimal 32 karakter) untuk Production dan Preview.
4. Deploy.

## Catatan
- Data penjualan yang diunggah hanya diproses di browser; tidak dikirim ke server. Yang dikirim ke server hanya koordinat (untuk mengambil data OpenStreetMap).
- Pengaturan terakhir tersimpan di localStorage browser Anda.
- Parameter berlabel ASUMSI (pengali merek/dokter, elastisitas, ramp-up) belum terbukti oleh data.
