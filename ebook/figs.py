"""Ilustrasi candle untuk ebook EMA 20/50 + ATR."""
import random, os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle, FancyBboxPatch

OUT = os.path.join(os.path.dirname(__file__), "img")
os.makedirs(OUT, exist_ok=True)

G20 = "#00a84f"   # EMA 20 hijau
R50 = "#e0182d"   # EMA 50 merah
UPF, DNF, EDGE = "#ffffff", "#1f2933", "#1f2933"
BG = "#fbfbf8"
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 7.5})


class Chart:
    def __init__(self, start=3760.0, seed=1):
        self.rng = random.Random(seed)
        self.O, self.H, self.L, self.C = [], [], [], []
        self.e20, self.e50 = [], []
        self.last = start

    # ---- dasar ----
    def add(self, o, h, l, c):
        h = max(h, o, c); l = min(l, o, c)
        self.O.append(o); self.H.append(h); self.L.append(l); self.C.append(c)
        if not self.e20:
            self.e20.append(c); self.e50.append(c)
        else:
            self.e20.append(self.e20[-1] + 2 / 21 * (c - self.e20[-1]))
            self.e50.append(self.e50[-1] + 2 / 51 * (c - self.e50[-1]))
        self.last = c

    def bar(self, c, wick=0.45):
        o = self.last
        r = self.rng
        h = max(o, c) + abs(r.gauss(0, wick))
        l = min(o, c) - abs(r.gauss(0, wick))
        self.add(o, h, l, c)

    def trend(self, n, step, noise=0.7, wick=0.45):
        for _ in range(n):
            self.bar(self.last + step + self.rng.gauss(0, noise), wick)

    def toward(self, n, fn, k=0.35, noise=0.35, wick=0.4):
        """bergerak ke target dinamis fn(self)."""
        for _ in range(n):
            t = fn(self)
            self.bar(self.last + k * (t - self.last) + self.rng.gauss(0, noise), wick)

    def engulf(self, up=True, prev=0.9, size=2.0, touch=None):
        """candle lawan kecil + engulfing. touch: level yg disentuh sumbu."""
        s = 1 if up else -1
        o1 = self.last
        c1 = o1 - s * prev
        lw = touch if touch is not None else c1 - s * 0.3
        if up:
            self.add(o1, o1 + 0.15, min(c1 - 0.1, lw + 0.25), c1)
            o2 = c1 - 0.08
            c2 = o2 + size
            self.add(o2, c2 + 0.15, min(o2 - 0.25, lw), c2)
        else:
            self.add(o1, max(c1 + 0.1, lw - 0.25), o1 - 0.15, c1)
            o2 = c1 + 0.08
            c2 = o2 - size
            self.add(o2, max(o2 + 0.25, lw), c2 - 0.15, c2)
        return len(self.C) - 1

    @property
    def n(self):
        return len(self.C)

    def arr(self, a, b=None):
        sl = slice(a, b)
        return [np.array(x[sl]) for x in (self.O, self.H, self.L, self.C, self.e20, self.e50)]

    def atr(self, length=14):
        H, L, C = map(np.array, (self.H, self.L, self.C))
        tr = np.maximum(H[1:] - L[1:], np.maximum(abs(H[1:] - C[:-1]), abs(L[1:] - C[:-1])))
        tr = np.concatenate([[H[0] - L[0]], tr])
        out = np.zeros_like(tr); out[0] = tr[0]
        for i in range(1, len(tr)):
            out[i] = out[i - 1] + (tr[i] - out[i - 1]) / length
        return out

    def adx(self, length=14):
        H, L, C = map(np.array, (self.H, self.L, self.C))
        up = np.diff(H, prepend=H[0]); dn = -np.diff(L, prepend=L[0])
        pdm = np.where((up > dn) & (up > 0), up, 0.0)
        mdm = np.where((dn > up) & (dn > 0), dn, 0.0)
        tr = np.maximum(H - L, np.maximum(abs(H - np.roll(C, 1)), abs(L - np.roll(C, 1)))); tr[0] = H[0] - L[0]
        def rma(x):
            o = np.zeros_like(x); o[0] = x[0]
            for i in range(1, len(x)):
                o[i] = o[i - 1] + (x[i] - o[i - 1]) / length
            return o
        atr = rma(tr)
        pdi = 100 * rma(pdm) / atr; mdi = 100 * rma(mdm) / atr
        dx = 100 * abs(pdi - mdi) / np.maximum(pdi + mdi, 1e-9)
        return rma(dx)

    def mirror(self, K=None):
        """versi SELL: balik vertikal."""
        if K is None:
            K = 2 * self.C[0]
        m = Chart()
        m.O = [K - x for x in self.O]; m.C = [K - x for x in self.C]
        m.H = [K - x for x in self.L]; m.L = [K - x for x in self.H]
        m.e20 = [K - x for x in self.e20]; m.e50 = [K - x for x in self.e50]
        return m


def draw(ax, ch, a, b=None, ema=True, legend=True):
    O, H, L, C, E20, E50 = ch.arr(a, b)
    x = np.arange(len(C))
    for i in x:
        up = C[i] >= O[i]
        ax.vlines(i, L[i], H[i], color=EDGE, lw=0.8, zorder=2)
        lo, hi = min(O[i], C[i]), max(O[i], C[i])
        ax.add_patch(Rectangle((i - 0.32, lo), 0.64, max(hi - lo, 0.06),
                               facecolor=UPF if up else DNF, edgecolor=EDGE, lw=0.8, zorder=3))
    if ema:
        ax.plot(x, E20, color=G20, lw=1.8, zorder=4, label="EMA 20")
        ax.plot(x, E50, color=R50, lw=1.8, zorder=4, label="EMA 50")
        if legend:
            ax.legend(loc="upper left", fontsize=7, frameon=True, framealpha=0.9, handlelength=1.6)
    ax.set_xlim(-1, len(C))
    lo, hi = L.min(), H.max()
    if ema:
        lo, hi = min(lo, E20.min(), E50.min()), max(hi, E20.max(), E50.max())
    pad = (hi - lo) * 0.08
    ax.set_ylim(lo - pad, hi + pad)
    style(ax)
    return x


def style(ax):
    ax.set_facecolor(BG)
    ax.grid(color="#e6e6e0", lw=0.5, zorder=0)
    ax.set_xticks([])
    ax.tick_params(axis="y", labelsize=6.5, length=0, pad=2)
    ax.yaxis.tick_right()
    for s in ax.spines.values():
        s.set_visible(False)


def note(ax, xy, text, xytext, color="#111", fs=7.2, arrow=True):
    ax.annotate(text, xy=xy, xytext=xytext, fontsize=fs, color=color, ha="center", va="center",
                fontweight="bold", zorder=6,
                bbox=dict(boxstyle="round,pad=0.25", fc="white", ec=color, lw=0.8),
                arrowprops=dict(arrowstyle="->", color=color, lw=1.0) if arrow else None)


def save(fig, name):
    fig.savefig(os.path.join(OUT, name + ".png"), dpi=220, facecolor="white",
                bbox_inches="tight", pad_inches=0.04)
    plt.close(fig)


W = 4.3  # lebar figure (inci) ~ lebar konten halaman

# ------------------------------------------------------------------ skenario
def sc_uptrend(seed=3):
    ch = Chart(seed=seed)
    ch.trend(70, 0.25, 0.55)
    ch.trend(18, 0.55, 0.6)
    ch.toward(5, lambda c: c.e20[-1] + 0.3, k=0.45)
    ch.trend(20, 0.55, 0.6)
    return ch, 70


def sc_cross(seed=11):
    """turun -> dasar -> naik, golden cross, retest EMA20 + bullish engulfing."""
    ch = Chart(seed=seed)
    ch.trend(70, -0.28, 0.5)
    ch.trend(12, -0.35, 0.55)
    ch.trend(6, 0.0, 0.5)
    ch.trend(14, 0.75, 0.55)
    # cari bar cross
    ch.trend(4, 0.35, 0.4)
    ch.toward(3, lambda c: c.e20[-1] + 0.6, k=0.5, noise=0.15)
    k = ch.engulf(True, prev=0.7, size=2.1, touch=ch.e20[-1] - 0.15)
    ch.trend(10, 0.65, 0.5)
    cross = next(i for i in range(72, ch.n) if ch.e20[i] > ch.e50[i] and ch.e20[i - 1] <= ch.e50[i - 1])
    return ch, 66, cross, k


def sc_pull20(seed=21):
    ch = Chart(seed=seed)
    ch.trend(70, 0.22, 0.5)
    ch.trend(16, 0.6, 0.55)
    ch.toward(5, lambda c: c.e20[-1] + 0.35, k=0.45, noise=0.2)
    k = ch.engulf(True, prev=0.8, size=2.2, touch=ch.e20[-1] - 0.2)
    ch.trend(3, 0.55, 0.35)
    ch.trend(14, 0.55, 0.45)
    return ch, 66, k


def sc_pull50(seed=31):
    ch = Chart(seed=seed)
    ch.trend(70, 0.22, 0.5)
    ch.trend(14, 0.6, 0.55)
    ch.toward(9, lambda c: c.e50[-1] + 0.3, k=0.35, noise=0.25)
    k = ch.engulf(True, prev=0.8, size=2.4, touch=ch.e50[-1] - 0.2)
    ch.trend(16, 0.6, 0.45)
    return ch, 66, k


def sc_sideways(seed=41):
    ch = Chart(seed=seed)
    ch.trend(70, 0.0, 0.6)
    base = ch.last
    for i in range(44):
        t = base + 1.6 * np.sin(i / 3.2)
        ch.bar(t + ch.rng.gauss(0, 0.45), 0.5)
    return ch, 66


def sc_extended(seed=51):
    ch = Chart(seed=seed)
    ch.trend(70, 0.2, 0.5)
    ch.trend(10, 0.5, 0.5)
    ch.trend(5, 1.6, 0.5)
    o = ch.last; ch.add(o, o + 5.6, o - 0.2, o + 5.2)   # candle raksasa
    big = ch.n - 1
    ch.trend(2, 0.3, 0.4)
    ch.toward(12, lambda c: c.e20[-1] + 0.2, k=0.3, noise=0.35)
    ch.trend(6, 0.4, 0.5)
    return ch, 66, big


def sc_news(seed=61):
    ch = Chart(seed=seed)
    ch.trend(70, 0.15, 0.45)
    ch.trend(16, 0.18, 0.45)
    o = ch.last; ch.add(o, o + 6.5, o - 1.0, o + 5.8)
    n1 = ch.n - 1
    o = ch.last; ch.add(o, o + 0.8, o - 9.5, o - 8.2)
    o = ch.last; ch.add(o, o + 4.2, o - 2.5, o + 3.1)
    o = ch.last; ch.add(o, o + 2.5, o - 3.4, o - 2.0)
    ch.trend(14, 0.1, 0.9, 0.8)
    return ch, 66, n1


# ------------------------------------------------------------------ gambar
def f_cover():
    ch, a, k = sc_pull20(seed=21)
    fig, ax = plt.subplots(figsize=(W, 2.7))
    draw(ax, ch, a, legend=False)
    ax.set_yticks([])
    i = k - a
    ax.annotate("BUY", xy=(i, ch.L[k] - 0.2), xytext=(i, ch.L[k] - 2.8), ha="center", fontsize=9,
                fontweight="bold", color=G20, arrowprops=dict(arrowstyle="-|>", color=G20, lw=1.6))
    save(fig, "cover")


def f_intro():
    ch, a = sc_uptrend()
    fig, ax = plt.subplots(figsize=(W, 2.6))
    x = draw(ax, ch, a)
    j = 36
    note(ax, (j, ch.e20[a + j]), "EMA 20 = rata-rata\n20 candle (cepat)", (j - 9, ch.e20[a + j] + 5.5), G20)
    note(ax, (j + 4, ch.e50[a + j + 4]), "EMA 50 = rata-rata\n50 candle (lambat)", (j + 9, ch.e50[a + j + 4] - 4.5), R50)
    save(fig, "intro")


def f_trend3():
    fig, axs = plt.subplots(3, 1, figsize=(W, 5.4))
    ch, a = sc_uptrend(seed=5)
    draw(axs[0], ch, a + 8, legend=True)
    axs[0].set_title("1. TREND NAIK — harga > EMA 20 > EMA 50, keduanya menanjak", fontsize=7.6, loc="left", fontweight="bold", color=G20)
    dn = sc_uptrend(seed=7)[0].mirror()
    draw(axs[1], dn, a + 8, legend=False)
    axs[1].set_title("2. TREND TURUN — harga < EMA 20 < EMA 50, keduanya menurun", fontsize=7.6, loc="left", fontweight="bold", color=R50)
    sw, a2 = sc_sideways()
    draw(axs[2], sw, a2 + 4, legend=False)
    axs[2].set_title("3. SIDEWAYS — EMA mendatar & saling melilit", fontsize=7.6, loc="left", fontweight="bold", color="#8a6d00")
    fig.tight_layout(h_pad=0.8)
    save(fig, "trend3")


def f_adx():
    ch = Chart(seed=71)
    ch.trend(70, 0.0, 0.6)
    base = ch.last
    for i in range(30):
        ch.bar(base + 1.4 * np.sin(i / 3.0) + ch.rng.gauss(0, 0.4), 0.45)
    ch.trend(28, 0.75, 0.5)
    a = 66
    adx = ch.adx()
    fig, (ax, ax2) = plt.subplots(2, 1, figsize=(W, 3.6), gridspec_kw=dict(height_ratios=[2.3, 1]), sharex=True)
    draw(ax, ch, a)
    xs = np.arange(ch.n - a)
    y = adx[a:]
    ax2.plot(xs, y, color="#c79100", lw=1.6)
    ax2.axhline(22, color="#555", lw=0.9, ls="--")
    ax2.fill_between(xs, 0, 100, where=y < 22, color="#e0182d", alpha=0.07, step="mid")
    ax2.fill_between(xs, 0, 100, where=y >= 22, color="#00a84f", alpha=0.08, step="mid")
    ax2.set_ylim(0, max(45, y.max() + 5))
    style(ax2)
    ax2.text(1, 41 if y.max() < 40 else y.max(), "ADX", fontsize=7, fontweight="bold", color="#c79100", va="top")
    ax2.text(xs[-1], 23.5, "level 22", fontsize=6.5, ha="right", color="#555")
    lo = 15
    ax2.text(lo, 32, "ADX < 22: lemah\n(jangan entry)", fontsize=6.8, ha="center", color=R50, fontweight="bold")
    ax2.text(xs[-1] - 26, 48, "ADX > 22: trend kuat\n(boleh cari entry)", fontsize=6.8, ha="center", color=G20, fontweight="bold")
    fig.tight_layout(h_pad=0.3)
    save(fig, "adx")


def manual(spec, start=100.0):
    ch = Chart(start=start)
    for o, h, l, c in spec:
        ch.add(o, h, l, c)
    return ch


def f_anatomy():
    fig, ax = plt.subplots(figsize=(W, 2.3))
    ch = manual([(10, 15, 8, 14), (14, 16, 9, 10.5)])
    for i in range(2):
        o, h, l, c = ch.O[i], ch.H[i], ch.L[i], ch.C[i]
        X = i * 3
        ax.vlines(X, l, h, color=EDGE, lw=1.4)
        ax.add_patch(Rectangle((X - 0.5, min(o, c)), 1.0, abs(c - o), facecolor=UPF if c > o else DNF, edgecolor=EDGE, lw=1.4))
    def lab(x, y, t, ha="left"):
        ax.annotate(t, xy=(x, y), xytext=(x + (0.9 if ha == "left" else -0.9), y), fontsize=7.2, va="center", ha=ha,
                    arrowprops=dict(arrowstyle="-", color="#777", lw=0.7))
    lab(-0.5, 14, "Close (tutup)", "right"); lab(-0.5, 10, "Open (buka)", "right"); lab(0, 15, "High", "right"); lab(0, 8, "Low", "right")
    lab(0.5, 12, "Badan")
    lab(3.5, 14, "Open (buka)"); lab(3.5, 10.5, "Close (tutup)"); lab(3, 16, "High"); lab(3, 9, "Low")
    ax.text(0, 5.7, "Candle NAIK\n(putih)", ha="center", fontsize=7.5, fontweight="bold")
    ax.text(3, 5.7, "Candle TURUN\n(hitam)", ha="center", fontsize=7.5, fontweight="bold")
    ax.text(1.5, 16.4, "Sumbu (wick) = garis tipis di atas & bawah badan", ha="center", fontsize=6.8, color="#555", style="italic")
    ax.set_xlim(-3.6, 6.4); ax.set_ylim(4.1, 17.0)
    ax.axis("off")
    save(fig, "anatomy")


def f_engulf():
    fig, axs = plt.subplots(1, 2, figsize=(W, 2.5))
    bull = manual([(20, 20.4, 18.6, 19.0), (19.0, 19.3, 17.6, 17.9), (17.9, 18.2, 16.8, 17.1),
                   (17.1, 17.3, 16.2, 16.5), (16.4, 19.4, 16.0, 19.1), (19.1, 20.2, 18.8, 19.9)])
    bear = bull.mirror(K=36.0)
    for ax, ch, t, col, idx in ((axs[0], bull, "BULLISH ENGULFING", G20, 4), (axs[1], bear, "BEARISH ENGULFING", R50, 4)):
        draw(ax, ch, 0, ema=False)
        ax.set_yticks([])
        ax.set_title(t, fontsize=8, fontweight="bold", color=col)
        p, k = idx - 1, idx
        lo = min(ch.L[p], ch.L[k]) - 0.25; hi = max(ch.H[p], ch.H[k]) + 0.25
        ax.add_patch(FancyBboxPatch((p - 0.55, lo), 2.1, hi - lo, boxstyle="round,pad=0.05", fill=False, ec=col, lw=1.3, ls="--", zorder=5))
        up = ch is bull
        y = lo - 0.7 if up else hi + 0.7
        ax.text(p + 0.5, y, ("badan putih menelan\nbadan hitam" if up else "badan hitam menelan\nbadan putih"),
                ha="center", va="top" if up else "bottom", fontsize=6.6, color=col, fontweight="bold")
        ax.set_ylim(min(ch.L) - 2.0, max(ch.H) + 1.0) if up else ax.set_ylim(min(ch.L) - 1.0, max(ch.H) + 2.0)
    fig.tight_layout(w_pad=1.0)
    save(fig, "engulf")


def f_cross(sell=False):
    ch, a, cross, k = sc_cross()
    if sell:
        ch = ch.mirror()
    fig, ax = plt.subplots(figsize=(W, 2.9))
    draw(ax, ch, a)
    col = R50 if sell else G20
    ci = cross - a
    ax.plot([ci], [ch.e20[cross]], "o", ms=12, mfc="none", mec="#c79100", mew=1.6, zorder=6)
    note(ax, (ci, ch.e20[cross]), "CROSS\n" + ("EMA 20 tembus\nke bawah EMA 50" if sell else "EMA 20 tembus\nke atas EMA 50"),
         (ci - 10, ch.e20[cross] + (-5 if sell else 5)), "#8a6d00")
    i = k - a
    if sell:
        ax.annotate("SELL", xy=(i, ch.H[k] + 0.2), xytext=(i + 0.5, ch.H[k] + 3.6), ha="center", fontsize=8.5, fontweight="bold",
                    color=col, arrowprops=dict(arrowstyle="-|>", color=col, lw=1.6))
        note(ax, (i + 1, ch.e20[k] + 0.4), "retest EMA 20 +\nbearish engulfing", (i + 7, ch.e20[k] + 6.5), col)
    else:
        ax.annotate("BUY", xy=(i, ch.L[k] - 0.2), xytext=(i + 0.5, ch.L[k] - 3.6), ha="center", fontsize=8.5, fontweight="bold",
                    color=col, arrowprops=dict(arrowstyle="-|>", color=col, lw=1.6))
        note(ax, (i + 1, ch.e20[k] - 0.4), "retest EMA 20 +\nbullish engulfing", (i + 7, ch.e20[k] - 6.5), col)
    save(fig, "cross_sell" if sell else "cross_buy")


def f_pull(which="20", sell=False):
    ch, a, k = sc_pull20() if which == "20" else sc_pull50()
    if sell:
        ch = ch.mirror()
    fig, ax = plt.subplots(figsize=(W, 2.8))
    x = draw(ax, ch, a)
    xs = np.arange(ch.n - a)
    ax.fill_between(xs, ch.e20[a:], ch.e50[a:], color="#c79100", alpha=0.10, zorder=1)
    col = R50 if sell else G20
    i = k - a
    ema = ch.e20 if which == "20" else ch.e50
    zx = i - 14
    note(ax, (zx, (ch.e20[a + zx] + ch.e50[a + zx]) / 2), "zona koreksi\n(antara EMA 20-50)",
         (zx - 6, (ch.e20[a + zx] + ch.e50[a + zx]) / 2 + (-5 if sell else 5)), "#8a6d00")
    if sell:
        ax.annotate("SELL", xy=(i, ch.H[k] + 0.2), xytext=(i - 3, ch.H[k] + 3.4), ha="center", fontsize=8.5,
                    fontweight="bold", color=col, arrowprops=dict(arrowstyle="-|>", color=col, lw=1.6))
        note(ax, (i - 1, ema[k - 1] + 0.3), f"harga naik ke EMA {which}\nlalu bearish engulfing", (i + 5, ema[k] + 8.5), col)
    else:
        ax.annotate("BUY", xy=(i, ch.L[k] - 0.2), xytext=(i + 0.3, ch.L[k] - 3.4), ha="center", fontsize=8.5,
                    fontweight="bold", color=col, arrowprops=dict(arrowstyle="-|>", color=col, lw=1.6))
        note(ax, (i - 1, ema[k - 1] - 0.3), f"harga turun ke EMA {which}\nlalu bullish engulfing", (i + 6, ema[k] - 7.5), col)
    lo, hi = ax.get_ylim()
    ax.set_ylim(lo - (3 if not sell else 0), hi + (3 if sell else 0))
    save(fig, f"pull{which}_{'sell' if sell else 'buy'}")


def f_atr():
    ch, a, k = sc_pull20()
    atr = ch.atr()
    A = atr[k]
    entry = ch.C[k]
    sl, tp1, tp2 = entry - 1.5 * A, entry + 1.5 * A, entry + 3 * A
    fig, ax = plt.subplots(figsize=(W, 3.6))
    draw(ax, ch, a)
    i = k - a
    xe = ch.n - a + 10
    for y, t, c in ((tp2, "TP2 = entry + 3 x ATR", "#00843d"), (tp1, "TP1 = entry + 1,5 x ATR", G20),
                    (entry, "ENTRY (close candle engulfing)", "#1565c0"), (sl, "SL = entry - 1,5 x ATR", R50)):
        ax.hlines(y, i, xe, color=c, lw=1.2, ls="--" if "ENTRY" not in t else "-", zorder=5)
        ax.text(xe - 0.3, y + 0.25, {"TP2":"TP2 (3 ATR)","TP1":"TP1 (1,5 ATR)","ENT":"ENTRY","SL ":"SL (1,5 ATR)"}[t[:3]], ha="right", va="bottom", fontsize=6.4, color=c, fontweight="bold", zorder=7,
                bbox=dict(fc="white", ec="none", alpha=0.75, pad=0.6))
    ax.add_patch(Rectangle((i, sl), xe - i, entry - sl, color=R50, alpha=0.08, zorder=1))
    ax.add_patch(Rectangle((i, entry), xe - i, tp2 - entry, color=G20, alpha=0.08, zorder=1))
    ax.set_xlim(-1, xe)
    lo, hi = ax.get_ylim(); ax.set_ylim(min(lo, sl - 1.5), max(hi, tp2 + 2.5))
    save(fig, "atr_levels")
    return entry, A


def f_manage():
    ch, a, k = sc_pull20()
    atr = ch.atr(); A = atr[k]; entry = ch.C[k]
    sl0, tp1, tp2 = entry - 1.5 * A, entry + 1.5 * A, entry + 3 * A
    # stop line over time
    stops = []
    stop = sl0; best = ch.H[k]; hit1 = hit2 = None
    for j in range(k + 1, ch.n):
        best = max(best, ch.H[j])
        if hit1 is None and ch.H[j] >= tp1:
            hit1 = j; stop = max(stop, entry + 0.15)
        if hit2 is None and ch.H[j] >= tp2:
            hit2 = j
        if hit2 is not None:
            stop = max(stop, best - 2 * atr[j])
        stops.append(stop)
    fig, ax = plt.subplots(figsize=(W, 3.4))
    draw(ax, ch, a)
    xs = np.arange(k + 1, ch.n) - a
    ax.step(xs, stops, where="post", color="#6a1b9a", lw=1.6, zorder=5, label="posisi SL")
    ax.hlines(tp1, k - a, ch.n - a, color=G20, lw=0.9, ls=":")
    ax.hlines(tp2, k - a, ch.n - a, color="#00843d", lw=0.9, ls=":")
    if hit1:
        note(ax, (hit1 - a, tp1), "TP1 kena: tutup 50%,\nSL pindah ke impas", (hit1 - a - 15, tp1 + 2.0), G20)
    if hit2:
        note(ax, (hit2 - a, tp2), "TP2 kena: tutup 30%,\nsisa 20% di-trailing", (hit2 - a - 13, tp2 + 5.5), "#00843d")
    note(ax, (xs[2], stops[2]), "SL awal\n(1,5 x ATR)", (xs[2] - 4, stops[2] - 3.5), "#6a1b9a")
    note(ax, (xs[-3], stops[-3]), "SL trailing =\nhigh tertinggi - 2 ATR", (xs[-3] - 3, stops[-3] - 9), "#6a1b9a")
    lo, hi = ax.get_ylim(); ax.set_ylim(min(lo, sl0 - 6), hi + 5)
    ax.legend(loc="upper left", fontsize=6.8)
    save(fig, "manage")


def f_no_sideways():
    ch, a = sc_sideways(seed=43)
    fig, ax = plt.subplots(figsize=(W, 2.6))
    draw(ax, ch, a)
    for i in range(a + 1, ch.n):
        if (ch.e20[i] - ch.e50[i]) * (ch.e20[i - 1] - ch.e50[i - 1]) < 0:
            ax.plot(i - a, ch.e20[i], marker="x", ms=9, mew=2, color="#c79100", zorder=6)
    lo, hi = ax.get_ylim()
    ax.text((ch.n - a) / 2, hi - 0.3, "X = cross palsu: EMA datar & melilit, sinyal bolak-balik",
            ha="center", va="top", fontsize=7, fontweight="bold", color="#8a6d00",
            bbox=dict(fc="white", ec="#c79100", lw=0.8, boxstyle="round,pad=0.25"))
    ax.set_ylim(lo, hi + 1.8)
    save(fig, "no_sideways")


def f_no_extended():
    ch, a, big = sc_extended()
    atr = ch.atr()
    fig, ax = plt.subplots(figsize=(W, 2.8))
    draw(ax, ch, a)
    i = big - a
    ax.vlines(i + 0.6, ch.e20[big], ch.C[big], color="#c79100", lw=1.2, linestyles=":")
    gap = (ch.C[big] - ch.e20[big]) / atr[big - 1]
    note(ax, (i, ch.H[big]), f"candle raksasa, jauh dari EMA 20\n(jarak = {gap:.1f} x ATR) - JANGAN KEJAR".replace(".", ","),
         (i - 9, ch.H[big] + 3.2), R50)
    j = big - a + 10
    note(ax, (j, ch.L[a + j]), "tunggu harga kembali\nke dekat EMA 20", (j + 2, ch.L[a + j] - 6), G20)
    lo, hi = ax.get_ylim(); ax.set_ylim(lo - 3, hi + 5)
    ax.legend(loc="lower right", fontsize=7)
    save(fig, "no_extended")


def f_no_news():
    ch, a, n1 = sc_news()
    fig, ax = plt.subplots(figsize=(W, 2.8))
    draw(ax, ch, a)
    i = n1 - a
    ax.axvspan(i - 0.6, i + 3.6, color=R50, alpha=0.08)
    lo, hi = ax.get_ylim(); ax.set_ylim(lo, hi + 3)
    note(ax, (i + 1, ch.L[n1 + 1]), "Rilis berita (NFP/CPI/FOMC):\nnaik-turun liar, spread melebar,\nSL mudah kena dua arah",
         (i + 12, ch.H[n1] + 0.5), R50)
    save(fig, "no_news")


if __name__ == "__main__":
    f_cover(); f_intro(); f_trend3(); f_adx(); f_anatomy(); f_engulf()
    f_cross(False); f_cross(True)
    f_pull("20", False); f_pull("50", False); f_pull("20", True)
    e, A = f_atr(); print("entry", round(e, 2), "ATR", round(A, 2))
    f_manage(); f_no_sideways(); f_no_extended(); f_no_news()
    print(sorted(os.listdir(OUT)))
