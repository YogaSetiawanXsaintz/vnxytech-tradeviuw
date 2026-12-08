# vnxytech · Analisa XAU/USD

**One step to the next step.**

Aplikasi Android (APK) sinyal XAU/USD **M1 (scalping)**, desain Kartu Bersih:
- Sinyal BUY / SELL dari candle M1 yang sudah tutup, dikonfirmasi tren M15
- Saran Entry, Stop Loss, TP1–TP3 (cut 50% / 30% / sisa) dalam harga, pips, dan dolar per 0,01 lot
- **Saran cut saat harga berbalik arah** tanpa menunggu TP: meter bahaya berbalik (4 tanda), cut profit kalau profit turun 35% dari puncak, cut loss lebih awal kalau 3 tanda menyala, profit minimal yang dijaga (trailing)
- Halaman Detail sinyal: alasan sinyal, sesi pasar, volatilitas, rencana posisi, aturan cut
- Notifikasi Android, jeda otomatis saat pasar emas tutup, 7 tema warna, cek update otomatis
- Akurasi historis dari backtest (`backtest/hasil.json`, aturan lama dan dengan cut saat berbalik)

> Sinyal dibuat dari aturan indikator, bukan saran investasi.

## Sumber data

- **XAU/USD · Twelve Data** (utama). Selisih dengan FXCM saat dibandingkan: +67 s/d +113 pips (`backtest/banding.json`). API key gratis diisi sekali di menu **Atur** dan hanya tersimpan di HP. Update tiap 75 detik; M15–H4 dirangkai dari candle M5 supaya hemat kuota.
- **PAXG/USDT · Binance** (cadangan tanpa API key). Selisih dengan FXCM sekitar −1.400 s/d −2.100 pips, jangan dipakai untuk angka trading.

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
