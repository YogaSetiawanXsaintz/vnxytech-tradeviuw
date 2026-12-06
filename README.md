# vnxytech · Analisa XAU/USD

**One step to the next step.**

Aplikasi Android (APK) sinyal XAU/USD:
- Sinyal BUY / SELL otomatis dari candle yang sudah tutup, dikonfirmasi tren timeframe lebih tinggi
- Saran Entry, Stop Loss, dan Take Profit 1–3 (berbasis ATR dan swing, R:R 1:3), lengkap dengan pips
- Pemantau posisi: info TP tercapai, geser SL ke entry, cut profit, cut loss, harga bergerak tiba-tiba, CHoCH berbalik, momentum melemah
- Notifikasi Android untuk setiap peringatan
- Tabel sinyal 7 timeframe (M1–D1), alasan sinyal, support/resistance, riwayat sinyal
- Periode MA dan RSI bisa diubah, 7 tema warna, cek update otomatis

> Sinyal dibuat dari aturan indikator, bukan saran investasi.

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
