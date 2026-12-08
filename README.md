# Screener Crypto dan Saham

Frontend statis di GitHub Pages dan API data di Supabase Edge Functions. Paket mencakup 12 koin Binance Spot, 8 saham AS, dan 8 saham Indonesia. Sinyal, zona beli, target jual, dan stop-loss dihitung di browser. Analisis saham memakai candle harian Yahoo Finance dan data dapat tertunda. Strategi belum diuji lewat backtest.

## Deploy melalui GitHub

1. Buat proyek Supabase dan salin **Project Ref** serta **Project URL**. Buat personal access token melalui [Supabase Access Tokens](https://supabase.com/dashboard/account/tokens).
2. Ekstrak ZIP dan unggah **isi folder** ke root repositori GitHub pada branch `main`. Pastikan folder tersembunyi `.github` ikut terunggah. Contoh untuk repositori kosong dari terminal setelah ekstraksi:

   ```sh
   git init -b main
   git add .
   git commit -m "Add market screener"
   git remote add origin https://github.com/USERNAME/NAMA-REPO.git
   git push -u origin main
   ```

3. Di GitHub, buka **Settings → Secrets and variables → Actions**. Di tab **Variables**, buat `SUPABASE_PROJECT_REF` (misalnya `abcdefghijklmnopqrst`) dan `SUPABASE_URL` (misalnya `https://abcdefghijklmnopqrst.supabase.co`). Di tab **Secrets**, buat `SUPABASE_ACCESS_TOKEN` dengan token akun Supabase. Simpan token hanya di GitHub Secrets.
4. Di tab **Actions**, jalankan workflow **Deploy Supabase Edge Function**. Setelah berhasil, periksa endpoint dengan membuka URL berikut, lalu ganti `PROJECT_REF` dengan nilai Anda:

   ```text
   https://PROJECT_REF.supabase.co/functions/v1/market-data?market=id&symbol=BBCA&interval=1d
   ```

   Endpoint seharusnya menampilkan array data candle. Jika sumber mengembalikan 502, coba lagi dan periksa log Edge Function pada dashboard Supabase.
5. Buka **Settings → Pages**, pilih **GitHub Actions** sebagai sumber, lalu jalankan workflow **Deploy GitHub Pages** dari tab **Actions**. Buka URL yang tercantum di hasil deploy. Workflow ini juga berjalan setelah push ke `main`.

GitHub Pages memublikasikan situs statis. Edge Function ini menggunakan endpoint publik baca saja agar situs dapat memindai tanpa akun, dengan daftar simbol tetap dan cache satu menit per instance. Fungsi ini dapat dipanggil langsung sehingga pemakaian tetap dihitung terhadap kuota Supabase. Jika diperlukan, set secret Supabase `ALLOWED_ORIGIN` ke origin Pages seperti `https://USERNAME.github.io` untuk membatasi akses dari browser. CORS hanya membatasi browser. Akses langsung ke endpoint tetap publik.

## Deploy dari terminal (opsional)

Setelah login pada [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), jalankan:

```sh
supabase functions deploy market-data --project-ref PROJECT_REF --use-api
```

Untuk mencoba frontend lokal setelah fungsi terpasang, isi `window.MARKET_DATA_URL` di `site/config.js` dengan URL lengkap Edge Function, lalu jalankan `python3 -m http.server 3000 --directory site` dan buka `http://localhost:3000`. Jika Anda mengatur `ALLOWED_ORIGIN` khusus untuk GitHub Pages, gunakan halaman Pages untuk menguji koneksi browser.
