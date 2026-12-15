"""Bangun ebook PDF: EMA 20 & 50 + ATR (ukuran layar HP)."""
import os
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Image,
                                Table, TableStyle, PageBreak, CondPageBreak, KeepTogether, NextPageTemplate)
from reportlab.platypus.tableofcontents import TableOfContents

D = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(D, "img")
OUT = os.path.join(D, "Ebook EMA 20 dan 50 dengan ATR.pdf")

FD = "/usr/share/fonts/truetype/dejavu/"
pdfmetrics.registerFont(TTFont("DV", FD + "DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DVB", FD + "DejaVuSans-Bold.ttf"))
pdfmetrics.registerFont(TTFont("DVI", FD + "DejaVuSans-Oblique.ttf"))
pdfmetrics.registerFont(TTFont("DVBI", FD + "DejaVuSans-BoldOblique.ttf"))
pdfmetrics.registerFontFamily("DV", normal="DV", bold="DVB", italic="DVI", boldItalic="DVBI")

PW, PH = 340, 604            # halaman ramping ~ rasio layar HP
M = 20
CW = PW - 2 * M

GREEN = colors.HexColor("#00a84f"); RED = colors.HexColor("#e0182d")
INK = colors.HexColor("#1f2933"); MUTED = colors.HexColor("#5b6670")
GOLD = colors.HexColor("#8a6d00"); BLUE = colors.HexColor("#1565c0")

S = {}
S["body"] = ParagraphStyle("body", fontName="DV", fontSize=11, leading=15.6, textColor=INK, spaceAfter=7)
S["h1"] = ParagraphStyle("h1", fontName="DVB", fontSize=17, leading=21, textColor=INK, spaceAfter=4)
S["kicker"] = ParagraphStyle("k", fontName="DVB", fontSize=8.5, leading=11, textColor=GREEN, spaceAfter=2)
S["h2"] = ParagraphStyle("h2", fontName="DVB", fontSize=12.5, leading=16, textColor=INK, spaceBefore=8, spaceAfter=4)
S["cap"] = ParagraphStyle("cap", fontName="DVI", fontSize=8.5, leading=11.5, textColor=MUTED, spaceAfter=10, alignment=TA_LEFT)
S["bul"] = ParagraphStyle("bul", parent=S["body"], leftIndent=13, bulletIndent=2, spaceAfter=4)
S["box"] = ParagraphStyle("box", parent=S["body"], fontSize=10.5, leading=14.8, spaceAfter=3)
S["boxh"] = ParagraphStyle("boxh", fontName="DVB", fontSize=10.5, leading=14, spaceAfter=3)
S["boxb"] = ParagraphStyle("boxb", parent=S["box"], leftIndent=12, bulletIndent=1, spaceAfter=2)
S["cell"] = ParagraphStyle("cell", fontName="DV", fontSize=9.6, leading=12.5, textColor=INK)
S["cellb"] = ParagraphStyle("cellb", parent=S["cell"], fontName="DVB")
S["mono"] = ParagraphStyle("mono", fontName="DV", fontSize=10.5, leading=15, textColor=INK, leftIndent=8)

story = []
P = lambda t, s="body": story.append(Paragraph(t, S[s]))


def B(items, style="bul"):
    for t in items:
        story.append(Paragraph(t, S[style], bulletText="•"))


def N(items):
    for i, t in enumerate(items, 1):
        story.append(Paragraph(t, S["bul"], bulletText=f"{i}."))


def fig(name, caption, w=CW):
    from PIL import Image as PI
    im = PI.open(os.path.join(IMG, name + ".png"))
    h = w * im.height / im.width
    story.append(KeepTogether([Image(os.path.join(IMG, name + ".png"), width=w, height=h),
                               Paragraph(caption, S["cap"])]))


def box(title, lines, color=GREEN, bullets=True, bg=None):
    bg = bg or colors.Color(color.red, color.green, color.blue, alpha=0.07)
    inner = [Paragraph(f'<font color="{color.hexval()}">{title}</font>', S["boxh"])]
    for t in lines:
        inner.append(Paragraph(t, S["boxb"], bulletText="•") if bullets else Paragraph(t, S["box"]))
    t = Table([[inner]], colWidths=[CW])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), bg),
                           ("LINEBEFORE", (0, 0), (0, -1), 3, color),
                           ("LEFTPADDING", (0, 0), (-1, -1), 9), ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                           ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))
    story.append(t); story.append(Spacer(1, 9))


def table(rows, widths, head=True):
    data = [[Paragraph(str(c), S["cellb" if (head and r == 0) else "cell"]) for c in row] for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if head else 0)
    st = [("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cfd6dc")),
          ("VALIGN", (0, 0), (-1, -1), "TOP"),
          ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
          ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]
    if head:
        st.append(("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef2f4")))
    t.setStyle(TableStyle(st))
    story.append(t); story.append(Spacer(1, 10))


def chapter(num, title):
    story.append(PageBreak())
    p = Paragraph(f"BAB {num}", S["kicker"])
    h = Paragraph(title, S["h1"])
    h._toc = (f"{num}. {title}")
    story.append(p); story.append(h)
    line = Table([[""]], colWidths=[CW], rowHeights=[2])
    line.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), GREEN)]))
    story.append(line); story.append(Spacer(1, 10))


g = lambda t: f'<font color="#00a84f"><b>{t}</b></font>'
r = lambda t: f'<font color="#e0182d"><b>{t}</b></font>'

# ======================================================== SAMPUL
story.append(NextPageTemplate("main"))
story.append(Spacer(1, 40))
story.append(Paragraph('<font color="#00a84f">vnxytech</font> · EBOOK TRADING', ParagraphStyle("c0", parent=S["kicker"], alignment=TA_CENTER, fontSize=9.5)))
story.append(Spacer(1, 8))
story.append(Paragraph("Strategi EMA 20 &amp; EMA 50", ParagraphStyle("c1", fontName="DVB", fontSize=24, leading=29, alignment=TA_CENTER, textColor=INK)))
story.append(Spacer(1, 6))
story.append(Paragraph("Kapan boleh entry, SL &amp; TP dengan ATR, cross vs koreksi, engulfing, dan kapan dilarang entry",
                       ParagraphStyle("c2", fontName="DV", fontSize=11.5, leading=16, alignment=TA_CENTER, textColor=MUTED)))
story.append(Spacer(1, 22))
from PIL import Image as _PI
_im = _PI.open(os.path.join(IMG, "cover.png"))
story.append(Image(os.path.join(IMG, "cover.png"), width=CW, height=CW * _im.height / _im.width))
story.append(Spacer(1, 22))
story.append(Paragraph(f'{g("EMA 20 hijau")}  ·  {r("EMA 50 merah")}  ·  ADX 22  ·  ATR 14',
                       ParagraphStyle("c3", fontName="DV", fontSize=10.5, alignment=TA_CENTER, textColor=INK)))
story.append(Spacer(1, 70))
story.append(Paragraph("Contoh pada XAUUSD (emas), berlaku juga untuk pair lain.<br/>Materi edukasi, bukan ajakan atau saran keuangan.",
                       ParagraphStyle("c4", fontName="DVI", fontSize=8.8, leading=12, alignment=TA_CENTER, textColor=MUTED)))

# ======================================================== DAFTAR ISI
story.append(PageBreak())
story.append(Paragraph("Daftar isi", S["h1"]))
story.append(Spacer(1, 8))
toc = TableOfContents()
toc.levelStyles = [ParagraphStyle("toc", fontName="DV", fontSize=10.8, leading=15, leftIndent=0, firstLineIndent=0, spaceAfter=5, textColor=INK)]
toc.dotsMinLevel = 0
story.append(toc)
story.append(Spacer(1, 14))
box("Cara membaca gambar di ebook ini", [
    "Candle <b>putih</b> = harga naik (close di atas open).",
    "Candle <b>hitam</b> = harga turun (close di bawah open).",
    f"Garis {g('hijau')} = EMA 20, garis {r('merah')} = EMA 50.",
    "Semua gambar adalah ilustrasi untuk belajar, bukan data asli.",
], color=INK)

# ======================================================== BAB 1
chapter(1, "Mengenal EMA 20 dan EMA 50")
P("<b>EMA (Exponential Moving Average)</b> adalah garis rata-rata harga penutupan (close) beberapa candle terakhir. "
  "Bedanya dengan rata-rata biasa (SMA): EMA memberi bobot lebih besar pada candle terbaru, sehingga lebih cepat bereaksi saat harga berubah arah.")
B([f"{g('EMA 20')}: rata-rata 20 candle terakhir. Garis <b>cepat</b> yang mengikuti gerak harga jangka pendek.",
   f"{r('EMA 50')}: rata-rata 50 candle terakhir. Garis <b>lambat</b> yang menunjukkan arah trend utama."])
fig("intro", "Gambar 1. EMA 20 (hijau) menempel dekat harga, EMA 50 (merah) bergerak lebih tenang di belakangnya.")
P("Kenapa memakai dua EMA? Karena kombinasi garis cepat dan lambat memberi tiga informasi sekaligus:")
N(["<b>Arah trend</b>: dilihat dari posisi EMA 20 terhadap EMA 50.",
   "<b>Kekuatan trend</b>: dilihat dari kemiringan dan jarak kedua garis. Semakin miring dan renggang, semakin kuat.",
   "<b>Area harga murah/mahal di dalam trend</b>: wilayah di sekitar EMA 20 sampai EMA 50 sering menjadi tempat harga \"istirahat\" sebelum melanjutkan trend."])
box("Rumus singkat (cukup dipahami, tidak perlu dihitung manual)", [
    "EMA hari ini = EMA kemarin + k × (close − EMA kemarin)",
    "k = 2 ÷ (periode + 1). EMA 20 → k ≈ 0,095. EMA 50 → k ≈ 0,039.",
    "Karena k EMA 20 lebih besar, garisnya lebih cepat mengejar harga.",
], color=BLUE)

# ======================================================== BAB 2
chapter(2, "Membaca arah trend")
P("Sebelum memikirkan entry, tentukan dulu pasar sedang dalam kondisi apa. Hanya ada tiga kemungkinan:")
fig("trend3", "Gambar 2. Tiga kondisi pasar dilihat dari susunan EMA 20 dan EMA 50.")
table([["Kondisi", "Ciri pada chart", "Yang dicari"],
       [g("Trend naik"), "Harga di atas EMA 20, EMA 20 di atas EMA 50, kedua garis menanjak.", "Hanya BUY"],
       [r("Trend turun"), "Harga di bawah EMA 20, EMA 20 di bawah EMA 50, kedua garis menurun.", "Hanya SELL"],
       ['<font color="#8a6d00"><b>Sideways</b></font>', "EMA mendatar, berdempetan, sering saling memotong. Harga naik-turun menembus keduanya.", "Tidak entry"]],
      [62, 160, CW - 222])
box("Aturan emas", [
    "Ikuti arah susunan EMA. Jangan BUY saat EMA 20 di bawah EMA 50, dan jangan SELL saat EMA 20 di atas EMA 50.",
    "Kalau ragu kondisinya trend atau sideways, anggap sideways dan tunggu.",
])
P("<b>Cek timeframe yang lebih besar.</b> Kalau Anda entry di M1 atau M5, lihat juga M15 atau H1. Sinyal BUY di M1 jauh lebih kuat kalau di H1 EMA 20 juga sedang di atas EMA 50.")

# ======================================================== BAB 3
chapter(3, "Filter kekuatan trend: ADX 22")
P("EMA hanya menunjukkan arah, tapi tidak memberi tahu apakah trend itu cukup kuat. Untuk itu dipakai <b>ADX (Average Directional Index)</b>.")
B(["ADX bernilai 0 sampai 100. ADX <b>tidak menunjukkan arah</b>, hanya kekuatan gerak.",
   "<b>ADX di atas 22</b>: pasar sedang trending, sinyal EMA lebih bisa dipercaya.",
   "<b>ADX di bawah 22</b>: pasar lemah atau sideways, sinyal EMA sering palsu.",
   "ADX yang <b>sedang naik</b> lebih baik daripada ADX tinggi yang sudah mulai turun."])
fig("adx", "Gambar 3. Saat harga sideways ADX di bawah 22 (merah). Begitu trend naik terbentuk, ADX naik melewati 22 (hijau).")
box("Di indikator TradingView vnxytech EMA 20/50 + ADX", [
    "Garis ADX berwarna kuning saat di atas 22, abu-abu saat di bawah 22.",
    "Tabel di kanan atas menulis \"KUAT\" atau \"LEMAH\".",
    "+DI di atas −DI mendukung BUY. −DI di atas +DI mendukung SELL.",
], color=GOLD)

# ======================================================== BAB 4
chapter(4, "Candle konfirmasi: bullish dan bearish engulfing")
P("EMA memberi tahu <b>di mana</b> menunggu. Candle konfirmasi memberi tahu <b>kapan</b> masuk. Sebelum itu, kenali dulu bagian-bagian candle:")
fig("anatomy", "Gambar 4. Bagian-bagian candle: open, close, high, low, badan, dan sumbu.")
P("<b>Engulfing</b> artinya \"menelan\": badan candle terbaru lebih besar dan menutup penuh badan candle sebelumnya, dengan warna berlawanan.")
fig("engulf", "Gambar 5. Bullish engulfing (kiri) muncul setelah turun. Bearish engulfing (kanan) muncul setelah naik.")
table([["", g("Bullish engulfing") + " (untuk BUY)", r("Bearish engulfing") + " (untuk SELL)"],
       ["Candle 1", "Candle hitam (turun)", "Candle putih (naik)"],
       ["Candle 2", "Candle putih: open ≤ close candle 1, close ≥ open candle 1", "Candle hitam: open ≥ close candle 1, close ≤ open candle 1"],
       ["Artinya", "Penjual kalah, pembeli mengambil alih", "Pembeli kalah, penjual mengambil alih"]],
      [52, (CW - 52) / 2, (CW - 52) / 2])
box("Catatan penting soal engulfing", [
    "Engulfing <b>hanya berarti</b> kalau muncul di lokasi yang tepat: menyentuh atau dekat EMA 20/EMA 50, searah trend.",
    "Engulfing di tengah-tengah gerakan (jauh dari EMA) atau melawan trend sebaiknya diabaikan.",
    "Engulfing kuat: badan besar, close dekat ujung (high untuk bullish, low untuk bearish), sumbu searah sinyal pendek.",
    "Tunggu candle engulfing <b>benar-benar tutup</b>. Sebelum tutup, bentuknya masih bisa berubah.",
    "Engulfing raksasa (lebih dari 2 × ATR) justru berbahaya karena SL jadi jauh. Lihat Bab 9.",
], color=GOLD)

# ======================================================== BAB 5
chapter(5, "Setup A: entry saat EMA cross")
P("<b>Cross</b> terjadi saat EMA 20 memotong EMA 50. Ini tanda paling awal bahwa arah trend berganti.")
B([f"{g('Golden cross')}: EMA 20 memotong <b>ke atas</b> EMA 50 → cari BUY.",
   f"{r('Death cross')}: EMA 20 memotong <b>ke bawah</b> EMA 50 → cari SELL."])
P("<b>Alasan entry saat cross:</b> rata-rata harga jangka pendek sudah lebih tinggi (atau lebih rendah) dari rata-rata jangka menengah. "
  "Artinya pembeli (atau penjual) sudah cukup lama menguasai pasar sehingga trend baru mulai terbentuk. Masuk di awal trend memberi potensi gerak paling panjang.")
fig("cross_buy", "Gambar 6. Golden cross. Entry yang lebih aman: tunggu retest pertama ke EMA 20 lalu bullish engulfing.")
P("<b>Kelemahannya:</b> EMA adalah indikator yang terlambat (lagging). Saat cross terjadi, harga sering sudah bergerak jauh. Di pasar sideways, cross bisa muncul berkali-kali dan semuanya palsu. Karena itu cross <b>tidak boleh</b> dipakai sendirian.")
box("Syarat entry BUY setelah golden cross (SELL kebalikannya)", [
    "EMA 20 sudah memotong ke atas EMA 50 dan keduanya mulai menanjak.",
    "ADX di atas 22, atau sedang naik menembus 22.",
    "Harga close di atas kedua EMA.",
    "<b>Entry agresif</b>: candle pertama yang close kuat di atas kedua EMA setelah cross, asal jaraknya ke EMA 20 belum lebih dari 1 × ATR.",
    "<b>Entry aman (disarankan)</b>: tunggu harga koreksi pertama ke EMA 20, lalu ada bullish engulfing. Entry di close candle engulfing.",
    "Batal kalau harga close kembali di bawah EMA 50 sebelum ada konfirmasi.",
])
fig("cross_sell", "Gambar 7. Death cross. Harga naik sebentar ke EMA 20 lalu muncul bearish engulfing: sinyal SELL.")

# ======================================================== BAB 6
chapter(6, "Setup B: entry saat koreksi ke EMA")
P("Setup ini dipakai saat trend <b>sudah berjalan</b>. Harga tidak pernah naik lurus. Ia naik, istirahat (koreksi) ke arah EMA, lalu naik lagi.")
P("<b>Alasan entry saat koreksi ke EMA:</b>")
N(["<b>Harga lebih bagus.</b> Anda membeli saat harga sedang \"diskon\" di dalam trend naik, bukan di puncak.",
   "<b>SL lebih dekat.</b> Batas salahnya jelas, yaitu di bawah EMA atau di bawah low candle konfirmasi. Risiko kecil, target bisa besar.",
   "<b>EMA bekerja sebagai support/resistance dinamis.</b> Banyak trader melihat garis yang sama, sehingga harga sering memantul di sana.",
   "<b>Searah trend.</b> Peluang menang lebih besar daripada menebak pembalikan."])
fig("pull20_buy", "Gambar 8. Koreksi dangkal ke EMA 20, lalu bullish engulfing: entry BUY. Area kuning = zona koreksi.")
P("<b>Koreksi ke EMA 20 vs EMA 50:</b>")
table([["", "Koreksi ke EMA 20", "Koreksi ke EMA 50"],
       ["Kapan", "Trend kuat (ADX tinggi, EMA renggang dan miring)", "Trend sedang atau koreksi lebih dalam"],
       ["Kelebihan", "Sering terjadi, harga lanjut cepat", "Harga lebih murah, RR lebih besar"],
       ["Risiko", "Kalau tembus EMA 20, harga bisa lanjut ke EMA 50", "Kalau close di bawah EMA 50, trend bisa berbalik"]],
      [66, (CW - 66) / 2, (CW - 66) / 2])
fig("pull50_buy", "Gambar 9. Koreksi dalam sampai EMA 50, ditahan, lalu bullish engulfing: entry BUY.")
box("Syarat entry BUY saat koreksi (SELL kebalikannya)", [
    "Trend naik jelas: EMA 20 di atas EMA 50, keduanya menanjak, ada jarak di antaranya.",
    "ADX di atas 22.",
    "Harga turun menyentuh atau mendekati EMA 20 (atau EMA 50). Toleransi sekitar 0,3 × ATR.",
    "Muncul bullish engulfing, dan candle itu <b>close di atas</b> EMA yang disentuh.",
    "Entry di close candle engulfing (atau open candle berikutnya).",
    "Batal kalau ada candle yang close di bawah EMA 50.",
])
fig("pull20_sell", "Gambar 10. Versi SELL: dalam trend turun, harga naik ke EMA 20 lalu bearish engulfing.")
box("Cross atau koreksi, pilih yang mana?", [
    "<b>Cross</b> = menangkap awal trend baru. Peluang gerak panjang, tapi lebih sering palsu.",
    "<b>Koreksi</b> = ikut trend yang sudah terbukti. Lebih sering berhasil dan SL lebih jelas. Cocok untuk pemula.",
    "Kombinasi terbaik: setelah cross, jadikan <b>koreksi pertama</b> ke EMA 20 sebagai titik entry.",
], color=BLUE)

# ======================================================== BAB 7
chapter(7, "Menentukan SL dan TP dengan ATR")
P("<b>ATR (Average True Range)</b> adalah rata-rata besar gerakan satu candle. Misalnya ATR 14 di M1 emas = 1,60, artinya rata-rata satu candle M1 bergerak sekitar $1,60.")
P("ATR dipakai karena jarak SL dan TP jadi <b>menyesuaikan kondisi pasar</b>. Saat pasar tenang SL lebih dekat. Saat pasar liar SL otomatis lebih jauh, sehingga tidak mudah tersentuh oleh gerakan biasa.")
box("Rumus SL & TP berbasis ATR", [
    "<b>BUY</b>: SL = entry − 1,5 × ATR. TP1 = entry + 1,5 × ATR. TP2 = entry + 3 × ATR.",
    "<b>SELL</b>: SL = entry + 1,5 × ATR. TP1 = entry − 1,5 × ATR. TP2 = entry − 3 × ATR.",
    "Pakai ATR dari <b>candle konfirmasi yang sudah tutup</b>, lalu angka itu dipakai tetap sampai posisi selesai.",
    "Pengaturan ATR di TradingView: Length 14, Smoothing RMA.",
], color=BLUE)
fig("atr_levels", "Gambar 11. Posisi SL, TP1, dan TP2 dari setup koreksi EMA 20 di Gambar 8.")
P("<b>Contoh hitungan dari gambar di atas</b> (BUY, entry 3785,30, ATR 1,60):")
table([["Level", "Hitungan", "Harga", "Hasil 0,01 lot"],
       [r("SL"), "3785,30 − 1,5 × 1,60", "3782,90", "−$2,40"],
       [g("TP1"), "3785,30 + 1,5 × 1,60", "3787,70", "+$2,40"],
       [g("TP2"), "3785,30 + 3 × 1,60", "3790,10", "+$4,80"]],
      [40, 118, 66, CW - 224])
P("Pada XAUUSD, 0,01 lot bernilai sekitar $1 untuk setiap $1 gerak harga. Jadi jarak SL $2,40 = risiko $2,40 per 0,01 lot.")
P("<b>Cek terhadap candle konfirmasi.</b> Low candle engulfing di contoh ini 3782,85, sedikit di bawah SL ATR (3782,90). "
  "Kalau SL ditaruh di dalam sumbu candle konfirmasi, SL mudah tersentuh. Maka geser SL ke bawah low itu ditambah jarak aman 0,2 × ATR: "
  "3782,85 − 0,32 = <b>3782,53</b> (risiko $2,77). Aturannya: <b>pakai SL yang lebih jauh</b> antara SL ATR dan low/high candle konfirmasi.")
P("<b>Menentukan lot dari risiko.</b> Tentukan dulu berapa dolar yang siap hilang jika SL kena (misalnya $3), lalu:")
story.append(Paragraph("lot = (risiko $ ÷ jarak SL dalam $) × 0,01", S["mono"]))
story.append(Spacer(1, 6))
P("Contoh: risiko $3, jarak SL $2,77 → 3 ÷ 2,77 = 1,08 → dibulatkan ke bawah menjadi <b>0,01 lot</b>. Kalau ATR sedang besar (misalnya 4,00, SL $6) dan risiko maksimal tetap $3, lot minimum 0,01 sudah terlalu besar: <b>lewati trade itu</b>.")
box("Jangan lupa biaya", [
    "Spread + komisi broker Anda kira-kira $0,29 per trade pada 0,01 lot.",
    "Kalau ATR sangat kecil (misalnya 0,50), TP1 hanya $0,75 dan hampir setengahnya habis untuk biaya. Saat itu jangan entry.",
    "Patokan praktis: TP1 minimal 3 × biaya trade.",
], color=GOLD)

# ======================================================== BAB 8
chapter(8, "Mengelola posisi setelah entry")
P("Entry yang bagus bisa hilang profitnya kalau posisinya tidak dikelola. Cara bertahap yang dipakai di ebook ini:")
table([["Saat", "Tindakan"],
       ["Harga sampai TP1 (1,5 ATR)", "Tutup 50% posisi. Pindahkan SL ke harga entry (impas / break even) supaya sisa posisi tidak bisa rugi."],
       ["Harga sampai TP2 (3 ATR)", "Tutup 30% lagi."],
       ["Sisa 20%", "Biarkan berjalan dengan trailing stop ATR (chandelier)."]],
      [96, CW - 96])
P("<b>Trailing chandelier:</b>")
B(["BUY: SL = high tertinggi sejak entry − 2 × ATR.",
   "SELL: SL = low terendah sejak entry + 2 × ATR.",
   "SL hanya boleh bergerak searah profit, tidak boleh mundur."])
fig("manage", "Gambar 12. Garis ungu = posisi SL. Awalnya 1,5 ATR, pindah ke impas setelah TP1, lalu mengikuti harga setelah TP2.")
P("Dengan 0,01 lot, posisi tidak bisa dibagi 50/30/20. Untuk akun kecil pakai versi sederhana: tutup semua di TP2, tapi tetap pindahkan SL ke impas saat harga sudah sampai TP1.")
box("Kebiasaan yang merusak", [
    "Menggeser SL menjauh karena berharap harga balik.",
    "Menutup posisi profit terlalu cepat karena takut, padahal belum sampai TP1.",
    "Menambah posisi pada posisi yang sedang rugi (averaging/martingale).",
], color=RED)

# ======================================================== BAB 9
chapter(9, "Kapan DILARANG entry")
P("Bagian ini sama pentingnya dengan tahu kapan entry. Kebanyakan kerugian datang dari trade yang seharusnya tidak diambil.")
fig("no_sideways", "Gambar 13. Pasar sideways: EMA datar dan melilit, setiap cross (X) adalah sinyal palsu.")
fig("no_extended", "Gambar 14. Candle raksasa jauh dari EMA 20. Mengejar harga di sini berarti SL jauh dan rawan koreksi.")
fig("no_news", "Gambar 15. Saat berita besar, harga bisa naik dan turun puluhan dolar dalam beberapa candle.")
P("<b>Daftar larangan entry:</b>")
table([["#", "Kondisi", "Alasan"],
       ["1", "EMA 20 & 50 mendatar, berdempetan, atau sering saling potong", "Pasar sideways, sinyal bolak-balik"],
       ["2", "ADX di bawah 22", "Trend tidak cukup kuat"],
       ["3", "Harga lebih dari 2 × ATR dari EMA 20", "Sudah terlalu jauh, rawan koreksi (jangan kejar harga)"],
       ["4", "Candle sinyal lebih besar dari 2 × ATR", "SL jadi terlalu jauh, risiko membengkak"],
       ["5", "30 menit sebelum sampai 30 menit sesudah berita besar USD (NFP, CPI, FOMC, suku bunga)", "Gerak liar dan spread melebar"],
       ["6", "Spread melebar atau ATR terlalu kecil (TP1 kurang dari 3 × biaya)", "Biaya memakan profit"],
       ["7", "Sinyal melawan trend timeframe lebih besar (M15/H1)", "Peluang menang turun"],
       ["8", "Engulfing muncul jauh dari EMA atau melawan trend", "Lokasi salah, sinyal lemah"],
       ["9", "Sudah kena batas rugi harian, atau kalah 3 kali berturut-turut", "Hindari balas dendam pada pasar"],
       ["10", "Menjelang pasar tutup Jumat malam, atau gap Senin pagi", "Likuiditas tipis, harga melompat"]],
      [24, 154, CW - 178])
box("Ingat", [
    "Tidak entry juga termasuk keputusan trading yang benar.",
    "Lebih baik melewatkan 10 sinyal ragu-ragu daripada mengambil 1 trade yang melanggar aturan.",
], color=RED)

# ======================================================== BAB 10
chapter(10, "Checklist sebelum menekan tombol")
P("Baca checklist ini setiap kali akan entry. Semua harus <b>YA</b>. Satu saja TIDAK, jangan entry.")
table([["", "Pertanyaan", "Cek"],
       ["1", "Susunan EMA searah sinyal? (BUY: 20 di atas 50. SELL: 20 di bawah 50)", "☐"],
       ["2", "Kedua EMA miring, tidak datar?", "☐"],
       ["3", "ADX di atas 22?", "☐"],
       ["4", "Timeframe lebih besar searah?", "☐"],
       ["5", "Harga menyentuh EMA 20/50 (koreksi), atau retest pertama setelah cross?", "☐"],
       ["6", "Ada engulfing yang sudah close di sisi yang benar dari EMA?", "☐"],
       ["7", "Candle sinyal tidak lebih dari 2 × ATR, dan harga tidak lebih dari 2 × ATR dari EMA 20?", "☐"],
       ["8", "Tidak ada berita besar 30 menit ke depan?", "☐"],
       ["9", "SL (1,5 ATR, atau di luar candle konfirmasi) sudah dihitung, dan risikonya sesuai batas?", "☐"],
       ["10", "TP1 minimal 3 × biaya trade?", "☐"],
       ["11", "Belum kena batas rugi harian?", "☐"]],
      [24, CW - 58, 34])
story.append(CondPageBreak(190))
P("<b>Ringkasan satu halaman:</b>")
box("Rumus inti", [
    "<b>Arah</b>: EMA 20 vs EMA 50. <b>Kekuatan</b>: ADX di atas 22.",
    "<b>Lokasi</b>: koreksi ke EMA 20/50 atau retest pertama setelah cross.",
    "<b>Pemicu</b>: bullish/bearish engulfing yang close di sisi yang benar dari EMA.",
    "<b>SL</b>: 1,5 × ATR (atau di luar candle konfirmasi, pilih yang lebih jauh).",
    "<b>TP</b>: TP1 1,5 × ATR (tutup 50%, SL ke impas), TP2 3 × ATR (tutup 30%), sisa trailing 2 × ATR.",
])
P("<b>Langkah berikutnya:</b> uji strategi ini di <b>akun demo</b> minimal 50 trade dan catat hasilnya (jurnal di aplikasi vnxytech Monitor bisa membantu). "
  "Masuk ke akun live hanya kalau hasil demo konsisten dan modal cukup untuk menahan beberapa kali kalah berturut-turut.")
story.append(Spacer(1, 6))
story.append(Paragraph("Disclaimer: ebook ini adalah materi edukasi, bukan saran keuangan. Trading forex dan emas berisiko tinggi dan bisa menyebabkan kehilangan seluruh modal. "
                       "Hasil masa lalu dan ilustrasi tidak menjamin hasil di masa depan.", S["cap"]))


# ======================================================== DOKUMEN
class Doc(BaseDocTemplate):
    def afterFlowable(self, f):
        if hasattr(f, "_toc"):
            key = "c" + str(abs(hash(f._toc)))
            self.canv.bookmarkPage(key)
            self.canv.addOutlineEntry(f._toc, key, 0, 0)
            self.notify("TOCEntry", (0, f._toc, self.page, key))


def deco(c, d):
    c.saveState()
    c.setFont("DV", 7.5); c.setFillColor(MUTED)
    c.drawString(M, 12, "vnxytech · Strategi EMA 20 & 50")
    c.drawRightString(PW - M, 12, str(d.page))
    c.setStrokeColor(colors.HexColor("#e2e6e9")); c.setLineWidth(0.5)
    c.line(M, 22, PW - M, 22)
    c.restoreState()


def cover(c, d):
    c.saveState()
    c.setFillColor(GREEN); c.rect(0, PH - 8, PW, 8, stroke=0, fill=1)
    c.setFillColor(RED); c.rect(0, 0, PW, 6, stroke=0, fill=1)
    c.restoreState()


doc = Doc(OUT, pagesize=(PW, PH), leftMargin=M, rightMargin=M, topMargin=M, bottomMargin=30,
          title="Strategi EMA 20 & EMA 50 dengan SL/TP ATR", author="vnxytech",
          subject="EMA 20/50, ADX 22, ATR, engulfing")
fr = Frame(M, 30, CW, PH - M - 30, id="f", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate("cover", [fr], onPage=cover), PageTemplate("main", [fr], onPage=deco)])
doc.multiBuild(story)
print(OUT)
