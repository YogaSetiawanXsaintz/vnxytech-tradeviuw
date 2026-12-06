# vnxytech · Analisa XAU/USD

**One step to the next step.**

Aplikasi Android (APK) untuk analisa XAU/USD:
- Grafik candlestick live dengan 7 timeframe: M1, M5, M15, M30, H1, H4, D1. Bisa digeser, dicubit untuk zoom, dan ada tombol zoom
- MA cepat, MA lambat dan RSI, periodenya bisa diubah
- CHoCH / BOS, dan semua indikator bisa disembunyikan
- Alat gambar ala TradingView: garis, pen, kotak, posisi Long/Short dengan R:R bebas. Tiap gambar bisa dipilih, digeser, diberi warna dan dihapus
- Tabel sinyal multi-timeframe dan peringatan aktif
- 7 tema warna: Blue, Green, Pink, Purple, Gold, White, Dark
- Cek update otomatis dari halaman Releases repo ini

## Sumber data

- **PAXG/USDT · Binance** (bawaan). PAXG adalah token emas: 1 PAXG = 1 troy ons emas. Gratis tanpa daftar, update tiap 3 detik.
- **XAU/USD · Twelve Data**. Harga spot XAU/USD asli. Perlu API key gratis dari twelvedata.com (800 kredit/hari), update tiap 3 menit. Isi di **Pengaturan**.

FXCM sudah menghentikan API publiknya (ForexConnect/REST), jadi tidak dipakai.

## Unduh APK

Selalu versi terbaru:
**https://github.com/YogaSetiawanXsaintz/vnxytech-tradeviuw/releases/latest/download/vnxytech.apk**

Di HP Android: buka link itu, unduh, lalu ketuk file-nya. Kalau diminta, izinkan browser memasang aplikasi dari sumber tidak dikenal.

## Cara update

1. Ubah kode, lalu commit dan push ke branch `main`.
2. GitHub Actions membuat APK baru dan menerbitkan rilis `v1.0.<nomor build>`. Pesan commit dipakai sebagai catatan rilis.
3. Saat aplikasi dibuka, muncul kartu **"Versi baru tersedia"**. Ketuk **Update sekarang**: APK terunduh lalu pemasang Android terbuka. Data gambar dan pengaturan tetap tersimpan.
   Bisa juga dicek manual lewat tombol **Cek update** di bagian bawah aplikasi.

Semua APK ditandatangani dengan kunci yang sama, jadi update bisa dipasang menimpa versi lama.

## Sekali saja: isi secrets

Buka **Settings → Secrets and variables → Actions → New repository secret**, lalu buat dua secret:

| Nama | Isi |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | isi file keystore (base64) yang diberikan terpisah |
| `ANDROID_KEYSTORE_PASSWORD` | kata sandi keystore |

Setelah itu buka tab **Actions → Build APK → Run workflow**, atau push commit apa saja.

⚠️ Simpan file keystore dan kata sandinya baik-baik. Jangan dimasukkan ke repo. Kalau hilang, update berikutnya tidak bisa menimpa aplikasi yang sudah terpasang, dan aplikasi harus di-uninstall dulu.

## Struktur

```
web/        tampilan aplikasi (HTML, CSS, JS), dikemas ke dalam APK
android/    proyek Android (WebView + pengecek update)
.github/    workflow build APK otomatis
```
