//+------------------------------------------------------------------+
//| vnxytech_Trail.mq5                                               |
//| EA XAU/USD M1 mode TRAILING: masuk mengikuti tren (M1+M15+H1),   |
//| tanpa TP. SL darurat dipasang di broker, lalu digeser ke impas   |
//| (break-even) dan terus mengikuti harga (trailing).              |
//| Posisi tambahan hanya dibuka kalau semua posisi yang ada sudah   |
//| bebas risiko. Batas rugi harian dalam uang. Khusus akun DEMO.    |
//+------------------------------------------------------------------+
#property copyright "vnxytech"
#property version   "1.60"
#property description "vnxytech XAU M1 Trailing - One step to the next step. Khusus akun demo."
#include <Trade/Trade.mqh>

input double InpLot           = 0.01;     // Lot per posisi
input int    InpMaxPos        = 3;        // Maks. posisi terbuka bersamaan
input double InpDailyLossMoney= 10.0;     // Batas rugi harian (uang akun, mis. 10 = $10)
input double InpDailyTarget   = 25.0;     // Target profit harian: tercapai = tutup posisi EA & berhenti sampai besok (0 = mati)
input int    InpMaxEntries    = 0;        // Batas entry per hari (0 = tanpa batas)
input double InpMaxRiskMoney  = 3.0;      // Risiko maksimal per entry ($) kalau kena SL darurat (0 = tanpa batas)
input bool   InpRiskNarrow    = true;     // Kalau SL darurat lebih lebar: true = SL dipersempit, false = sinyal dilewati
input double InpSlAtr         = 2.0;      // SL darurat = berapa kali ATR M1
input double InpBeTrigger     = 1.5;      // Geser SL ke impas setelah profit posisi mencapai ($)
input double InpBeLock        = 0.20;     // Profit yang dikunci saat impas ($)
input int    InpTrailMode     = 1;        // Cara trailing: 1 = ikut high/low candle (struktur), 0 = jarak ATR
input int    InpSwingBars     = 5;        // Trailing struktur: high/low dari berapa candle terakhir
input double InpTrailStart    = 2.0;      // Trailing mulai setelah profit posisi mencapai ($)
input double InpTrailAtr      = 2.0;      // Trailing ATR: jarak = berapa kali ATR M1
input bool   InpReentry       = true;     // Masuk ulang kalau posisi untung tertutup tapi tren masih lanjut
input double InpCutProfit     = 0;        // Tutup posisi saat profit mencapai ($), 0 = tanpa batas
input int    InpGapBars       = 3;        // Jeda minimal antar entry (candle M1)
input bool   InpFastMode      = false;    // MODE CEPAT: hanya indikator M1 (EMA 8/21/50, RSI, CHoCH/BOS, volume)
input bool   InpFastUseH1     = false;    // Mode cepat: tetap wajib searah tren H1
input double InpFastVolMult   = 1.2;      // Mode cepat: volume candle minimal x rata-rata 20 candle
input string _menu_           = "---- MENU INDIKATOR MODE CEPAT (true = dipakai) ----"; // ----
input bool   UseEMA           = true;     // [lama] EMA 8/21/50 berjajar
input bool   UseRSI           = true;     // [lama] RSI 14 di zona (BUY 50-75, SELL 25-50)
input bool   UseCHoCH         = true;     // [lama] CHoCH/BOS searah dalam 15 candle
input bool   UseVolume        = true;     // [lama] Volume candle di atas rata-rata
input bool   UseADX           = false;    // [baru] ADX 14: tren cukup kuat + DI searah
input double AdxMin           = 20;       // [baru] ADX minimal
input bool   UseSupertrend    = false;    // [baru] Supertrend (ATR 10 x 3) searah
input bool   UseMACD          = false;    // [baru] MACD histogram searah
input bool   UseVWAP          = false;    // [baru] Harga di atas/bawah VWAP harian
input bool   UseHeikinAshi    = false;    // [baru] 2 candle Heikin Ashi terakhir searah
input bool   InpSessionOnly   = true;     // Hanya sesi London + New York (14:00-04:00 WIB)
input bool   InpPush          = true;     // Kirim notifikasi ke aplikasi MT5 di HP
input bool   InpAllowLive     = false;    // Izinkan akun LIVE (biarkan false)
input long   InpMagic         = 20261211; // Magic number
input bool   InpNewsFilter    = true;     // Jeda entry saat berita USD berdampak TINGGI (kalender MT5)
input int    InpNewsMin       = 30;       // Jeda berita: berapa menit sebelum & sesudah
input string _mon_            = "---- MONITOR HP (aplikasi vnxytech Monitor) ----"; // ----
input string InpMonUrl        = "";       // Alamat server monitor, mis. https://nama.netlify.app (kosong = mati)
input string InpMonKey        = "";       // Kunci monitor (MONITOR_KEY di Netlify)
input string InpMonName       = "HP1";    // Nama akun di aplikasi (mis. HP1, HP2, HP3)
input int    InpMonEvery      = 30;       // Kirim data tiap berapa detik

CTrade   trade;
// setelan yang bisa diubah dari aplikasi HP (awal = Inputs, lalu tersimpan di Global Variables)
bool     cFast, cAdx, cSes, cNews;
double   cAdxMin, cTarget, cLoss, cRisk;
int      cMaxPos, cNewsMin;
string   trq[];               // trade tertutup yang menunggu dikirim ke monitor
string   rTk[], rWhy[];       // alasan entry per tiket
string   newsJson = "[]", newsPause = "";
datetime newsAt = 0;
datetime lastBar = 0, lastEntryBar = 0;
double   atrNow  = 0, swHi = 0, swLo = 0;
int      reDir   = 0;
datetime reUntil = 0;
string   status  = "Mulai...";
string   logs[8];
string   evq[];
datetime lastPush = 0;
string   monErr = "";

string GVN(string k)                 { return "VNXT_" + (string)InpMagic + "_" + k; }
double GVGet(string k, double d = 0) { return GlobalVariableCheck(GVN(k)) ? GlobalVariableGet(GVN(k)) : d; }
void   GVSet(string k, double v)     { GlobalVariableSet(GVN(k), v); }
string J(string s)
{
   StringReplace(s, "\\", "\\\\"); StringReplace(s, "\"", "\\\""); StringReplace(s, "\n", " "); StringReplace(s, "\r", " ");
   return s;
}
string D2(double v) { return DoubleToString(v, 2); }
void Log(string s, bool push = false)
{
   Print("vnxytech trail: ", s);
   for(int i = 7; i > 0; i--) logs[i] = logs[i - 1];
   logs[0] = TimeToString(TimeLocal(), TIME_MINUTES) + "  " + s;
   if(push && InpPush) SendNotification("vnxytech: " + s);
   if(push && StringLen(InpMonUrl) > 0)
   {
      string k = StringFind(s, "BUY ") == 0 || StringFind(s, "SELL ") == 0 ? "open" : StringFind(s, "Posisi ditutup") == 0 ? "close" :
                 StringFind(s, "Posisi aman") == 0 ? "safe" : StringFind(s, "TARGET") == 0 ? "target" : StringFind(s, "Batas rugi") == 0 ? "limit" : "info";
      int n = ArraySize(evq);
      if(n < 30) { ArrayResize(evq, n + 1); evq[n] = "{\"kind\":\"" + k + "\",\"text\":\"" + J(InpMonName + ": " + s) + "\"}"; }
   }
}
string Px(double v) { return DoubleToString(v, _Digits); }
string Arrow(int x) { return x > 0 ? "naik" : x < 0 ? "turun" : "netral"; }

double SmaLast(const MqlRates &v[], int n, int k)
{
   if(n < k) return EMPTY_VALUE;
   double s = 0;
   for(int i = n - k; i < n; i++) s += v[i].close;
   return s / k;
}
int TrendOf(const MqlRates &v[], int n)
{
   double m1 = SmaLast(v, n, 20), m2 = SmaLast(v, n, 50);
   if(m1 == EMPTY_VALUE || m2 == EMPTY_VALUE) return 0;
   double x = v[n - 1].close;
   if(x > m1 && m1 > m2) return 1;
   if(x < m1 && m1 < m2) return -1;
   return 0;
}
double RsiLast(const MqlRates &v[], int n, int k)
{
   if(n <= k) return EMPTY_VALUE;
   double g = 0, l = 0;
   for(int i = 1; i < n; i++)
   {
      double d = v[i].close - v[i - 1].close, u = MathMax(d, 0.0), dn = MathMax(-d, 0.0);
      if(i <= k) { g += u / k; l += dn / k; }
      else       { g = (g * (k - 1) + u) / k; l = (l * (k - 1) + dn) / k; }
   }
   return 100.0 - 100.0 / (1.0 + g / (l > 0 ? l : 1e-9));
}
double AtrLast(const MqlRates &v[], int n, int k)
{
   int s = MathMax(0, n - 60);
   double a = -1;
   for(int i = s + 1; i < n; i++)
   {
      double tr = MathMax(v[i].high - v[i].low, MathMax(MathAbs(v[i].high - v[i - 1].close), MathAbs(v[i].low - v[i - 1].close)));
      a = (a < 0) ? tr : (a * (k - 1) + tr) / k;
   }
   return a;
}
double MacdHist(const MqlRates &v[], int n)
{
   double k12 = 2.0 / 13.0, k26 = 2.0 / 27.0, k9 = 2.0 / 10.0;
   double e12 = v[0].close, e26 = v[0].close, sg = 0, m = 0;
   for(int i = 0; i < n; i++)
   {
      if(i > 0) { e12 = v[i].close * k12 + e12 * (1 - k12); e26 = v[i].close * k26 + e26 * (1 - k26); }
      m = e12 - e26;
      sg = (i == 0) ? m : m * k9 + sg * (1 - k9);
   }
   return m - sg;
}
// arah BOS/CHoCH terakhir (dalam 20 candle terakhir), 0 kalau tidak ada
int SmcDir(const MqlRates &v[], int n)
{
   int K = 3, lastD = 0, lastB = -1;
   double sH = 0, sL = 0;
   bool hasH = false, hasL = false, uH = false, uL = false;
   for(int i = 0; i < n; i++)
   {
      int s0 = i - K;
      if(s0 >= K)
      {
         bool isH = true, isL = true;
         for(int j = s0 - K; j <= s0 + K; j++)
         {
            if(v[j].high > v[s0].high) isH = false;
            if(v[j].low  < v[s0].low)  isL = false;
         }
         if(isH) { sH = v[s0].high; hasH = true; uH = false; }
         if(isL) { sL = v[s0].low;  hasL = true; uL = false; }
      }
      if(hasH && !uH && v[i].close > sH) { lastD = 1;  lastB = i; uH = true; }
      if(hasL && !uL && v[i].close < sL) { lastD = -1; lastB = i; uL = true; }
   }
   return (lastB >= n - 1 - 20) ? lastD : 0;
}


double EmaLast(const MqlRates &v[], int n, int k)
{
   double m = 2.0 / (k + 1), e = v[0].close;
   for(int i = 1; i < n; i++) e = v[i].close * m + e * (1 - m);
   return e;
}
string Ok(bool b) { return b ? "v" : "x"; }
int hADX = INVALID_HANDLE;
int SupertrendDir(const MqlRates &v[], int n)
{
   double atr = -1, fu = 0, fl = 0; int dir = 1;
   for(int i = 1; i < n; i++)
   {
      double tr = MathMax(v[i].high - v[i].low, MathMax(MathAbs(v[i].high - v[i - 1].close), MathAbs(v[i].low - v[i - 1].close)));
      atr = (atr < 0) ? tr : (atr * 9 + tr) / 10;
      double mid = (v[i].high + v[i].low) / 2, bu = mid + 3 * atr, bl = mid - 3 * atr;
      if(i == 1) { fu = bu; fl = bl; continue; }
      fu = (bu < fu || v[i - 1].close > fu) ? bu : fu;
      fl = (bl > fl || v[i - 1].close < fl) ? bl : fl;
      if(dir > 0 && v[i].close < fl) dir = -1;
      else if(dir < 0 && v[i].close > fu) dir = 1;
   }
   return dir;
}
int VwapDir(const MqlRates &v[], int n)
{
   MqlDateTime d0; TimeToStruct(v[n - 1].time, d0);
   double pv = 0, vv = 0;
   for(int i = n - 1; i >= 0; i--)
   {
      MqlDateTime d; TimeToStruct(v[i].time, d);
      if(d.day != d0.day) break;
      double tp = (v[i].high + v[i].low + v[i].close) / 3, vol = (double)MathMax(1, v[i].tick_volume);
      pv += tp * vol; vv += vol;
   }
   if(vv <= 0) return 0;
   double vw = pv / vv, c = v[n - 1].close;
   return c > vw ? 1 : c < vw ? -1 : 0;
}
int HeikinDir(const MqlRates &v[], int n)
{
   double ho = (v[0].open + v[0].close) / 2, hc = (v[0].open + v[0].high + v[0].low + v[0].close) / 4, po = ho, pc = hc;
   int d1 = 0, d2 = 0;
   for(int i = 1; i < n; i++)
   {
      double o = (po + pc) / 2, c = (v[i].open + v[i].high + v[i].low + v[i].close) / 4;
      d2 = d1; d1 = c > o ? 1 : c < o ? -1 : 0;
      po = o; pc = c;
   }
   return (d1 == d2) ? d1 : 0;
}
// MODE CEPAT: indikator M1 yang dipilih di menu (semua yang true wajib searah)
int FastSignal(const MqlRates &m1[], int n1, int t60, double &atr, string &why, string &reason)
{
   atr = AtrLast(m1, n1, 14);
   double c = m1[n1 - 1].close;
   double e8 = EmaLast(m1, n1, 8), e21 = EmaLast(m1, n1, 21), e50 = EmaLast(m1, n1, 50);
   int emaDir = (c > e8 && e8 > e21 && e21 > e50) ? 1 : (c < e8 && e8 < e21 && e21 < e50) ? -1 : 0;
   double r = RsiLast(m1, n1, 14);
   int ev = 0; { int K = 3, lastD = 0, lastB = -1; double sH = 0, sL = 0; bool hH = false, hL = false, uH = false, uL = false;
      for(int i = 0; i < n1; i++) { int s0 = i - K;
         if(s0 >= K) { bool isH = true, isL = true; for(int j = s0 - K; j <= s0 + K; j++) { if(m1[j].high > m1[s0].high) isH = false; if(m1[j].low < m1[s0].low) isL = false; }
            if(isH) { sH = m1[s0].high; hH = true; uH = false; } if(isL) { sL = m1[s0].low; hL = true; uL = false; } }
         if(hH && !uH && m1[i].close > sH) { lastD = 1; lastB = i; uH = true; }
         if(hL && !uL && m1[i].close < sL) { lastD = -1; lastB = i; uL = true; } }
      ev = (lastB >= n1 - 1 - 15) ? lastD : 0; }
   double vs = 0; for(int i = n1 - 21; i < n1 - 1; i++) vs += (double)m1[i].tick_volume;
   double vAvg = vs / 20.0, vr = vAvg > 0 ? (double)m1[n1 - 1].tick_volume / vAvg : 0;
   double adx = 0, pdi = 0, mdi = 0; int adxDir = 0;
   if(cAdx && hADX != INVALID_HANDLE)
   {
      double b0[1], b1[1], b2[1];
      if(CopyBuffer(hADX, 0, 1, 1, b0) == 1 && CopyBuffer(hADX, 1, 1, 1, b1) == 1 && CopyBuffer(hADX, 2, 1, 1, b2) == 1)
      { adx = b0[0]; pdi = b1[0]; mdi = b2[0]; adxDir = pdi > mdi ? 1 : pdi < mdi ? -1 : 0; }
   }
   int stDir = UseSupertrend ? SupertrendDir(m1, n1) : 0;
   int mcDir = UseMACD ? (MacdHist(m1, n1) > 0 ? 1 : -1) : 0;
   int vwDir = UseVWAP ? VwapDir(m1, n1) : 0;
   int haDir = UseHeikinAshi ? HeikinDir(m1, n1) : 0;

   // arah ditentukan oleh indikator arah pertama yang dipakai
   int want = UseEMA ? emaDir : UseSupertrend ? stDir : cAdx ? adxDir : UseMACD ? mcDir : UseVWAP ? vwDir : UseHeikinAshi ? haDir : 0;
   reason = "CEPAT:" + (UseEMA ? " EMA " + Arrow(emaDir) : "") + (UseRSI ? ", RSI " + (r == EMPTY_VALUE ? "-" : DoubleToString(r, 0)) : "") +
            (UseCHoCH ? ", CHoCH " + (ev == 0 ? "-" : Arrow(ev)) : "") + (UseVolume ? ", vol " + DoubleToString(vr, 1) + "x" : "") +
            (cAdx ? ", ADX " + DoubleToString(adx, 0) + " " + Arrow(adxDir) : "") + (UseSupertrend ? ", Supertrend " + Arrow(stDir) : "") +
            (UseMACD ? ", MACD " + Arrow(mcDir) : "") + (UseVWAP ? ", VWAP " + Arrow(vwDir) : "") + (UseHeikinAshi ? ", HA " + Arrow(haDir) : "") +
            ", H1 " + Arrow(t60);
   MqlDateTime g; TimeToStruct(TimeGMT(), g);
   if(cSes && (g.hour < 7 || g.hour >= 21)) { why = "Di luar sesi London/NY"; return 0; }
   if(want == 0) { why = "Cepat: arah belum jelas (indikator arah utama netral)"; return 0; }

   bool okRSI = !UseRSI || (r != EMPTY_VALUE && (want > 0 ? (r >= 50 && r <= 75) : (r <= 50 && r >= 25)));
   bool okEMA = !UseEMA || emaDir == want, okCH = !UseCHoCH || ev == want, okVol = !UseVolume || vr >= InpFastVolMult;
   bool okADX = !cAdx || (adx >= cAdxMin && adxDir == want), okST = !UseSupertrend || stDir == want, okMC = !UseMACD || mcDir == want;
   bool okVW = !UseVWAP || vwDir == want, okHA = !UseHeikinAshi || haDir == want, okH1 = !InpFastUseH1 || t60 == want;
   why = "Cepat " + (want > 0 ? "BUY" : "SELL") + ":" + (UseEMA ? " EMA " + Ok(okEMA) : "") + (UseRSI ? " RSI " + Ok(okRSI) : "") +
         (UseCHoCH ? " CHoCH " + Ok(okCH) : "") + (UseVolume ? " Vol " + Ok(okVol) : "") + (cAdx ? " ADX " + Ok(okADX) : "") +
         (UseSupertrend ? " ST " + Ok(okST) : "") + (UseMACD ? " MACD " + Ok(okMC) : "") + (UseVWAP ? " VWAP " + Ok(okVW) : "") +
         (UseHeikinAshi ? " HA " + Ok(okHA) : "") + (InpFastUseH1 ? " H1 " + Ok(okH1) : "");
   if(!(okEMA && okRSI && okCH && okVol && okADX && okST && okMC && okVW && okHA && okH1)) return 0;
   return want;
}

//+------------------------------------------------------------------+
//| Sinyal tren: 1 BUY, -1 SELL, 0 tidak ada                         |
//+------------------------------------------------------------------+
int Signal(double &atr, string &why, string &reason)
{
   MqlRates m1[], m15[], h1[];
   int n1  = CopyRates(_Symbol, PERIOD_M1, 1, 600, m1);
   int n15 = CopyRates(_Symbol, PERIOD_M15, 1, 120, m15);
   int n60 = CopyRates(_Symbol, PERIOD_H1, 1, 120, h1);
   if(n1 < 80 || n15 < 55 || n60 < 55) { why = "Data candle belum cukup"; return 0; }
   if(cFast) return FastSignal(m1, n1, TrendOf(h1, n60), atr, why, reason);
   int    tr   = TrendOf(m1, n1);
   double r    = RsiLast(m1, n1, 14);
   double hist = MacdHist(m1, n1);
   int    ev   = SmcDir(m1, n1);
   int    rsiS = (r == EMPTY_VALUE || r > 70 || r < 30) ? 0 : (r >= 50 ? 1 : -1);
   int    score = tr + (hist > 0 ? 1 : -1) + rsiS + ev;
   int    t15 = TrendOf(m15, n15), t60 = TrendOf(h1, n60);
   atr = AtrLast(m1, n1, 14);
   reason = "skor " + (string)score + ": tren M1 " + Arrow(tr) + ", MACD " + Arrow(hist > 0 ? 1 : -1) +
            ", RSI " + (r == EMPTY_VALUE ? "-" : DoubleToString(r, 0)) + ", BOS/CHoCH " + (ev == 0 ? "-" : Arrow(ev)) +
            " | M15 " + Arrow(t15) + ", H1 " + Arrow(t60);
   MqlDateTime g; TimeToStruct(TimeGMT(), g);
   if(cSes && (g.hour < 7 || g.hour >= 21)) { why = "Di luar sesi London/NY (skor " + (string)score + ")"; return 0; }
   int want = 0;
   if(score >= 2 && tr >= 0 && t15 != -1) want = 1;
   else if(score <= -2 && tr <= 0 && t15 != 1) want = -1;
   if(want == 0) { why = "Menunggu sinyal (skor " + (string)score + ")"; return 0; }
   if(t60 != want) { why = "Sinyal tidak searah tren H1 (dilewati)"; return 0; }
   why = "Searah tren (skor " + (string)score + ")";
   return want;
}

bool IsMine() { return PositionGetString(POSITION_SYMBOL) == _Symbol && PositionGetInteger(POSITION_MAGIC) == InpMagic; }
double MoneyPerPrice(int d, double vol, double price)
{
   double m = 0;
   if(!OrderCalcProfit(d > 0 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL, _Symbol, vol, price, price + d * 1.0, m)) return 0;
   return MathAbs(m);
}
// hitung posisi EA: jumlah, arah, dan apakah semuanya sudah bebas risiko (SL di impas atau lebih baik)
int Scan(int &dir, bool &allSafe)
{
   int c = 0; dir = 0; allSafe = true;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || !IsMine()) continue;
      c++;
      int d = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? 1 : -1;
      dir = d;
      double sl = PositionGetDouble(POSITION_SL), en = PositionGetDouble(POSITION_PRICE_OPEN);
      if(sl <= 0 || (sl - en) * d < 0) allSafe = false;
   }
   return c;
}
int CloseAll()
{
   int n = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || !IsMine()) continue;
      if(trade.PositionClose(tk)) n++;
   }
   return n;
}

// impas + trailing + cut profit, dijalankan tiap tick
void Manage()
{
   if(atrNow <= 0) return;
   double stopMin = (SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) + 5) * _Point;
   double step = MathMax(0.05 * atrNow, 2 * _Point);
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || !IsMine()) continue;
      int    d   = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? 1 : -1;
      double en  = PositionGetDouble(POSITION_PRICE_OPEN), cur = PositionGetDouble(POSITION_PRICE_CURRENT);
      double sl  = PositionGetDouble(POSITION_SL), tp = PositionGetDouble(POSITION_TP), vol = PositionGetDouble(POSITION_VOLUME);
      double pf  = PositionGetDouble(POSITION_PROFIT);
      if(InpCutProfit > 0 && pf >= InpCutProfit)
      {
         if(trade.PositionClose(tk)) Log("Cut profit +" + DoubleToString(pf, 2) + " di " + Px(cur), true);
         continue;
      }
      double mpp = MoneyPerPrice(d, vol, en);
      if(mpp <= 0) continue;
      double newSl = sl;
      if(pf >= InpBeTrigger) // sudah cukup untung: minimal impas
      {
         double be = en + d * (InpBeLock / mpp);
         if(sl <= 0 || (be - sl) * d > 0) newSl = be;
         if(pf >= InpTrailStart)
         {
            double tr = (InpTrailMode == 1 && swHi > 0 && swLo > 0)
                        ? (d > 0 ? swLo - 0.2 * atrNow : swHi + 0.2 * atrNow) // di luar high/low beberapa candle terakhir
                        : cur - d * InpTrailAtr * atrNow;                     // jarak ATR
            if((tr - newSl) * d > 0) newSl = tr;
         }
      }
      if(newSl != sl && (sl <= 0 || (newSl - sl) * d >= step) && (cur - newSl) * d >= stopMin)
      {
         bool firstBe = (sl <= 0 || (sl - en) * d < 0);
         if(trade.PositionModify(tk, NormalizeDouble(newSl, _Digits), tp))
         {
            if(firstBe) Log("Posisi aman: SL ke " + Px(newSl) + " (impas, profit " + DoubleToString(pf, 2) + ")", true);
         }
      }
   }
}

double DayStart()
{
   long g = (long)TimeGMT(), day = g - g % 86400;
   if((long)GVGet("DAY") != day)
   {
      GVSet("DAY", (double)day); GVSet("DSTART", AccountInfoDouble(ACCOUNT_BALANCE)); GVSet("DN", 0);
      if(GVGet("HALT") > 0) Log("Hari baru: batas harian direset.");
      GVSet("HALT", 0);
   }
   return GVGet("DSTART");
}
void DailyCheck()
{
   double start = DayStart(), eq = AccountInfoDouble(ACCOUNT_EQUITY);
   if(GVGet("HALT") == 0 && start > 0 && cLoss > 0 && eq - start <= -cLoss)
   {
      int n = CloseAll();
      GVSet("HALT", 1);
      Log("Batas rugi harian " + DoubleToString(cLoss, 2) + " tercapai. " + (string)n + " posisi EA ditutup, EA berhenti sampai 07:00 WIB besok.", true);
   }
   if(GVGet("HALT") == 0 && start > 0 && cTarget > 0 && eq - start >= cTarget)
   {
      int n = CloseAll();
      GVSet("HALT", 2);
      Log("TARGET HARIAN +" + DoubleToString(cTarget, 2) + " tercapai (hari ini +" + DoubleToString(eq - start, 2) + "). " + (string)n + " posisi EA ditutup, EA istirahat sampai 07:00 WIB besok.", true);
   }
}

void Panel()
{
   double start = GVGet("DSTART"), eq = AccountInfoDouble(ACCOUNT_EQUITY);
   int dir = 0; bool safe = true; int n = Scan(dir, safe);
   string s = "vnxytech EA M1 TRAILING" + (cFast ? " (MODE CEPAT)" : "") + "  |  One step to the next step\n";
   s += "Akun: " + (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO ? "DEMO" : "LIVE") + "   Balance " + DoubleToString(AccountInfoDouble(ACCOUNT_BALANCE), 2) + "   Equity " + DoubleToString(eq, 2) + "\n";
   s += "Hari ini: " + (start > 0 ? DoubleToString(eq - start, 2) : "-") + " / batas -" + DoubleToString(cLoss, 2) + (cTarget > 0 ? " / target +" + DoubleToString(cTarget, 2) : "") + "   Entry hari ini " + (string)(int)GVGet("DN") + (InpMaxEntries > 0 ? "/" + (string)InpMaxEntries : "") +
        "   Posisi " + (string)n + "/" + (string)cMaxPos + (n > 0 ? (dir > 0 ? " BUY" : " SELL") + (safe ? " (aman)" : "") : "") + "\n";
   s += "Status: " + status + "\n\nLog:\n";
   for(int i = 0; i < 8; i++) if(logs[i] != "") s += logs[i] + "\n";
   Comment(s);
}

// ---------- setelan dari HP ----------
// tanda Inputs: kalau Inputs diubah di laptop, setelan dari HP yang lama tidak dipakai lagi
double InputsSig() { return (InpFastMode ? 1 : 0) + (UseADX ? 2 : 0) + (InpSessionOnly ? 4 : 0) + (InpNewsFilter ? 8 : 0) + AdxMin * 16 + InpNewsMin * 1000 + InpDailyTarget * 7 + InpDailyLossMoney * 13 + InpMaxRiskMoney * 17 + InpMaxPos * 19; }
void LoadCfg()
{
   cFast = InpFastMode; cAdx = UseADX; cAdxMin = AdxMin; cSes = InpSessionOnly; cNews = InpNewsFilter; cNewsMin = InpNewsMin;
   cTarget = InpDailyTarget; cLoss = InpDailyLossMoney; cRisk = InpMaxRiskMoney; cMaxPos = InpMaxPos;
   if(GVGet("CFG_SET") > 0 && GVGet("CFG_INPUTS") == InputsSig())
   {
      cFast = GVGet("CFG_FAST") > 0; cAdx = GVGet("CFG_ADX") > 0; cAdxMin = GVGet("CFG_ADXMIN"); cSes = GVGet("CFG_SES") > 0;
      cNews = GVGet("CFG_NEWS") > 0; cNewsMin = (int)GVGet("CFG_NEWSMIN"); cTarget = GVGet("CFG_TARGET"); cLoss = GVGet("CFG_LOSS");
      cRisk = GVGet("CFG_RISK"); cMaxPos = (int)GVGet("CFG_MAXPOS");
      Log("Memakai setelan terakhir dari aplikasi HP.");
   }
}
void SaveCfg()
{
   GVSet("CFG_SET", 1); GVSet("CFG_INPUTS", InputsSig()); GVSet("CFG_FAST", cFast); GVSet("CFG_ADX", cAdx); GVSet("CFG_ADXMIN", cAdxMin); GVSet("CFG_SES", cSes);
   GVSet("CFG_NEWS", cNews); GVSet("CFG_NEWSMIN", cNewsMin); GVSet("CFG_TARGET", cTarget); GVSet("CFG_LOSS", cLoss); GVSet("CFG_RISK", cRisk); GVSet("CFG_MAXPOS", cMaxPos);
}
string CfgJson()
{
   return "{\"fast\":" + (cFast ? "true" : "false") + ",\"adx\":" + (cAdx ? "true" : "false") + ",\"adxMin\":" + D2(cAdxMin) + ",\"ses\":" + (cSes ? "true" : "false") +
          ",\"news\":" + (cNews ? "true" : "false") + ",\"newsMin\":" + (string)cNewsMin + ",\"target\":" + D2(cTarget) + ",\"loss\":" + D2(cLoss) +
          ",\"risk\":" + D2(cRisk) + ",\"maxPos\":" + (string)cMaxPos + "}";
}
// ambil satu nilai dari potongan JSON setelan (format dari server kita sendiri)
string JVal(string obj, string key)
{
   int p = StringFind(obj, "\"" + key + "\":"); if(p < 0) return "";
   p += StringLen(key) + 3; int e = p;
   while(e < StringLen(obj)) { ushort ch = StringGetCharacter(obj, e); if(ch == ',' || ch == '}') break; e++; }
   return StringSubstr(obj, p, e - p);
}
void ApplyCfg(string r)
{
   int p = StringFind(r, "\"cfg\":{"); if(p < 0) return;
   int e = StringFind(r, "}", p); if(e < 0) return;
   string o = StringSubstr(r, p + 6, e - p - 5);
   cFast = JVal(o, "fast") == "true"; cAdx = JVal(o, "adx") == "true"; cSes = JVal(o, "ses") == "true"; cNews = JVal(o, "news") == "true";
   cAdxMin = StringToDouble(JVal(o, "adxMin")); cNewsMin = (int)StringToInteger(JVal(o, "newsMin"));
   cTarget = StringToDouble(JVal(o, "target")); cLoss = StringToDouble(JVal(o, "loss")); cRisk = StringToDouble(JVal(o, "risk"));
   cMaxPos = (int)MathMax(1, StringToInteger(JVal(o, "maxPos")));
   if(cLoss <= 0) cLoss = InpDailyLossMoney;
   if(cAdxMin <= 0) cAdxMin = AdxMin;
   if(cNewsMin <= 0) cNewsMin = InpNewsMin;
   SaveCfg();
   Log("Setelan baru dari HP: " + (cFast ? "mode cepat" : "mode normal") + (cAdx ? ", ADX " + DoubleToString(cAdxMin, 0) : "") + (cSes ? ", sesi London/NY" : ", semua sesi") +
       (cNews ? ", jeda berita " + (string)cNewsMin + "m" : "") + ", target " + D2(cTarget) + ", batas " + D2(cLoss) + ", risiko " + D2(cRisk) + ", maks " + (string)cMaxPos + " posisi", true);
}

// ---------- filter berita (kalender ekonomi MT5) ----------
long SrvOff() { return (long)TimeTradeServer() - (long)TimeGMT(); }
bool NewsBlock()
{
   MqlCalendarValue v[];
   datetime now = TimeTradeServer();
   newsPause = "";
   if(CalendarValueHistory(v, now - cNewsMin * 60, now + cNewsMin * 60, NULL, "USD") <= 0) return false;
   for(int i = 0; i < ArraySize(v); i++)
   {
      MqlCalendarEvent ev;
      if(!CalendarEventById(v[i].event_id, ev) || ev.importance != CALENDAR_IMPORTANCE_HIGH) continue;
      newsPause = ev.name + " (" + TimeToString((datetime)((long)v[i].time - SrvOff() + 7 * 3600), TIME_MINUTES) + " WIB)";
      return true;
   }
   return false;
}
void RefreshNews()
{
   if(newsAt > 0 && TimeLocal() - newsAt < 1800) return;
   newsAt = TimeLocal();
   MqlCalendarValue v[];
   datetime now = TimeTradeServer();
   string out = ""; int n = 0;
   if(CalendarValueHistory(v, now - 3600, now + 7 * 86400, NULL, "USD") > 0)
      for(int i = 0; i < ArraySize(v) && n < 12; i++)
      {
         MqlCalendarEvent ev;
         if(!CalendarEventById(v[i].event_id, ev)) continue;
         if(ev.importance != CALENDAR_IMPORTANCE_HIGH && ev.importance != CALENDAR_IMPORTANCE_MODERATE) continue;
         out += (n ? "," : "") + "{\"t\":" + (string)((long)v[i].time - SrvOff()) + ",\"name\":\"" + J(ev.name) + "\",\"imp\":\"" + (ev.importance == CALENDAR_IMPORTANCE_HIGH ? "high" : "med") + "\"}";
         n++;
      }
   newsJson = "[" + out + "]";
}

// ---------- jurnal trade ----------
void SaveReason(string tk, string why)
{
   int n = ArraySize(rTk);
   if(n >= 200) { ArrayRemove(rTk, 0, 50); ArrayRemove(rWhy, 0, 50); n = ArraySize(rTk); }
   ArrayResize(rTk, n + 1); ArrayResize(rWhy, n + 1); rTk[n] = tk; rWhy[n] = why;
   int h = FileOpen("vnxy_reasons_" + (string)InpMagic + ".txt", FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI);
   if(h != INVALID_HANDLE) { FileSeek(h, 0, SEEK_END); FileWriteString(h, tk + "|" + why + "\n"); FileClose(h); }
}
void LoadReasons()
{
   int h = FileOpen("vnxy_reasons_" + (string)InpMagic + ".txt", FILE_READ | FILE_TXT | FILE_ANSI);
   if(h == INVALID_HANDLE) return;
   while(!FileIsEnding(h))
   {
      string line = FileReadString(h); int p = StringFind(line, "|"); if(p <= 0) continue;
      int n = ArraySize(rTk); ArrayResize(rTk, n + 1); ArrayResize(rWhy, n + 1);
      rTk[n] = StringSubstr(line, 0, p); rWhy[n] = StringSubstr(line, p + 1);
   }
   FileClose(h);
   int n = ArraySize(rTk);
   if(n > 200) { ArrayRemove(rTk, 0, n - 200); ArrayRemove(rWhy, 0, n - 200); }
}
string ReasonOf(string tk) { for(int i = ArraySize(rTk) - 1; i >= 0; i--) if(rTk[i] == tk) return rWhy[i]; return ""; }
void QueueTrade(ulong deal)
{
   if(StringLen(InpMonUrl) == 0) return;
   long pid = HistoryDealGetInteger(deal, DEAL_POSITION_ID);
   long dtype = HistoryDealGetInteger(deal, DEAL_TYPE), reason = HistoryDealGetInteger(deal, DEAL_REASON);
   double pout = HistoryDealGetDouble(deal, DEAL_PRICE), vol = HistoryDealGetDouble(deal, DEAL_VOLUME);
   double gross = HistoryDealGetDouble(deal, DEAL_PROFIT), swap = HistoryDealGetDouble(deal, DEAL_SWAP), com = HistoryDealGetDouble(deal, DEAL_COMMISSION);
   long tout = (long)HistoryDealGetInteger(deal, DEAL_TIME) - SrvOff(), tin = 0; double pin = 0;
   if(HistorySelectByPosition(pid))
      for(int i = 0; i < HistoryDealsTotal(); i++)
      {
         ulong d = HistoryDealGetTicket(i);
         if(d == 0 || d == deal) continue;
         if(HistoryDealGetInteger(d, DEAL_ENTRY) == DEAL_ENTRY_IN) { tin = (long)HistoryDealGetInteger(d, DEAL_TIME) - SrvOff(); pin = HistoryDealGetDouble(d, DEAL_PRICE); }
         com += HistoryDealGetDouble(d, DEAL_COMMISSION);
      }
   string ex = reason == DEAL_REASON_SL ? (gross > 1 ? "trailing SL" : gross >= 0 ? "SL impas" : "SL darurat") : reason == DEAL_REASON_TP ? "TP" :
               reason == DEAL_REASON_EXPERT ? "ditutup EA (balik arah/target/batas/HP)" : reason == DEAL_REASON_SO ? "stop out" : "manual";
   string js = "{\"ticket\":\"" + (string)pid + "\",\"type\":\"" + (dtype == DEAL_TYPE_BUY ? "SELL" : "BUY") + "\",\"vol\":" + DoubleToString(vol, 2) +
      ",\"tin\":" + (string)tin + ",\"tout\":" + (string)tout + ",\"pin\":" + DoubleToString(pin, _Digits) + ",\"pout\":" + DoubleToString(pout, _Digits) +
      ",\"gross\":" + D2(gross) + ",\"com\":" + D2(com) + ",\"swap\":" + D2(swap) + ",\"net\":" + D2(gross + com + swap) +
      ",\"exit\":\"" + ex + "\",\"why\":\"" + J(ReasonOf((string)pid)) + "\"}";
   int n = ArraySize(trq);
   if(n < 50) { ArrayResize(trq, n + 1); trq[n] = js; }
}
string TradesJson() { string o = ""; for(int i = 0; i < ArraySize(trq); i++) o += (i ? "," : "") + trq[i]; return o; }

void UpdateSwing()
{
   MqlRates r[]; int n = CopyRates(_Symbol, PERIOD_M1, 1, MathMax(2, InpSwingBars), r);
   if(n <= 0) return;
   swHi = -DBL_MAX; swLo = DBL_MAX;
   for(int i = 0; i < n; i++) { swHi = MathMax(swHi, r[i].high); swLo = MathMin(swLo, r[i].low); }
}
int Scan0() { int d = 0; bool s = true; return Scan(d, s); }
bool TrendStill(int dir)
{
   MqlRates m1[]; int n = CopyRates(_Symbol, PERIOD_M1, 1, 300, m1);
   if(n < 80) return false;
   double e8 = EmaLast(m1, n, 8), e21 = EmaLast(m1, n, 21), e50 = EmaLast(m1, n, 50), c = m1[n - 1].close;
   return dir > 0 ? (c > e8 && e8 > e21 && e21 > e50) : (c < e8 && e8 < e21 && e21 < e50);
}

int OnInit()
{
   if(AccountInfoInteger(ACCOUNT_TRADE_MODE) != ACCOUNT_TRADE_MODE_DEMO && !InpAllowLive)
   {
      Alert("vnxytech EA: akun ini BUKAN demo. EA dikunci untuk akun demo, jadi tidak dijalankan.");
      return INIT_FAILED;
   }
   LoadCfg(); LoadReasons();
   hADX = iADX(_Symbol, PERIOD_M1, 14);
   trade.SetExpertMagicNumber(InpMagic);
   trade.SetDeviationInPoints(50);
   trade.SetTypeFillingBySymbol(_Symbol);
   lastBar = iTime(_Symbol, PERIOD_M1, 0);
   MqlRates m1[]; int n1 = CopyRates(_Symbol, PERIOD_M1, 1, 120, m1);
   if(n1 > 20) atrNow = AtrLast(m1, n1, 14);
   EventSetTimer(5);
   Log("EA trailing aktif di " + _Symbol + ". Lot " + DoubleToString(InpLot, 2) + ", maks. " + (string)cMaxPos + " posisi.");
   DayStart(); Panel();
   return INIT_SUCCEEDED;
}
void OnDeinit(const int reason) { EventKillTimer(); Comment(""); if(hADX != INVALID_HANDLE) IndicatorRelease(hADX); }
void OnTimer()
{
   Panel();
   if(StringLen(InpMonUrl) > 0 && TimeLocal() - lastPush >= MathMax(10, InpMonEvery)) { lastPush = TimeLocal(); RefreshNews(); MonPush(); }
}

// ---------- Monitor HP ----------
string StatsJson()
{
   datetime now = TimeCurrent(), from = now - 8 * 86400;
   if(!HistorySelect(from, now)) return "null";
   double dNet[7], dN[7], dW[7];
   ArrayInitialize(dNet, 0); ArrayInitialize(dN, 0); ArrayInitialize(dW, 0);
   long g = (long)TimeGMT(), today = g - g % 86400, off = (long)now - g;
   for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
   {
      ulong d = HistoryDealGetTicket(i);
      if(d == 0 || HistoryDealGetInteger(d, DEAL_MAGIC) != InpMagic) continue;
      long t = (long)HistoryDealGetInteger(d, DEAL_TIME) - off;
      int idx = (int)((today - (t - t % 86400)) / 86400);
      if(idx < 0 || idx > 6) continue;
      double v = HistoryDealGetDouble(d, DEAL_PROFIT) + HistoryDealGetDouble(d, DEAL_SWAP) + HistoryDealGetDouble(d, DEAL_COMMISSION);
      dNet[idx] += v;
      long e = HistoryDealGetInteger(d, DEAL_ENTRY);
      if(e == DEAL_ENTRY_OUT || e == DEAL_ENTRY_OUT_BY) { dN[idx]++; if(HistoryDealGetDouble(d, DEAL_PROFIT) > 0) dW[idx]++; }
   }
   string days = ""; double wNet = 0, wN = 0, wW = 0;
   for(int i = 6; i >= 0; i--)
   {
      wNet += dNet[i]; wN += dN[i]; wW += dW[i];
      MqlDateTime m; TimeToStruct((datetime)(today - i * 86400), m);
      days += (i < 6 ? "," : "") + "{\"d\":\"" + StringFormat("%02d/%02d", m.day, m.mon) + "\",\"net\":" + D2(dNet[i]) + ",\"n\":" + (string)(int)dN[i] + ",\"w\":" + (string)(int)dW[i] + "}";
   }
   return "{\"today\":{\"net\":" + D2(dNet[0]) + ",\"n\":" + (string)(int)dN[0] + ",\"w\":" + (string)(int)dW[0] + "},\"week\":{\"net\":" + D2(wNet) +
          ",\"n\":" + (string)(int)wN + ",\"w\":" + (string)(int)wW + "},\"days\":[" + days + "]}";
}
void MonPush()
{
   double start = GVGet("DSTART"), eq = AccountInfoDouble(ACCOUNT_EQUITY);
   string pos = "";
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || !IsMine()) continue;
      int d = PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY ? 1 : -1;
      double en = PositionGetDouble(POSITION_PRICE_OPEN), sl = PositionGetDouble(POSITION_SL);
      pos += (StringLen(pos) ? "," : "") + "{\"ticket\":\"" + (string)tk + "\",\"type\":\"" + (d > 0 ? "BUY" : "SELL") + "\",\"vol\":" + DoubleToString(PositionGetDouble(POSITION_VOLUME), 2) +
             ",\"open\":" + DoubleToString(en, _Digits) + ",\"cur\":" + DoubleToString(PositionGetDouble(POSITION_PRICE_CURRENT), _Digits) + ",\"sl\":" + DoubleToString(sl, _Digits) +
             ",\"tp\":" + DoubleToString(PositionGetDouble(POSITION_TP), _Digits) + ",\"profit\":" + D2(PositionGetDouble(POSITION_PROFIT)) +
             ",\"safe\":" + ((sl > 0 && (sl - en) * d >= 0) ? "true" : "false") + ",\"t\":" + (string)(long)PositionGetInteger(POSITION_TIME) + "}";
   }
   string lg = "";
   for(int i = 0; i < 8; i++) if(logs[i] != "") lg += (StringLen(lg) ? "," : "") + "\"" + J(logs[i]) + "\"";
   string ev = "";
   for(int i = 0; i < ArraySize(evq); i++) ev += (i ? "," : "") + evq[i];
   string body = "{\"acc\":{\"login\":\"" + (string)AccountInfoInteger(ACCOUNT_LOGIN) + "\",\"name\":\"" + J(InpMonName) + "\",\"broker\":\"" + J(AccountInfoString(ACCOUNT_COMPANY)) +
      "\",\"server\":\"" + J(AccountInfoString(ACCOUNT_SERVER)) + "\",\"currency\":\"" + J(AccountInfoString(ACCOUNT_CURRENCY)) + "\",\"live\":" +
      (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO ? "false" : "true") + ",\"balance\":" + D2(AccountInfoDouble(ACCOUNT_BALANCE)) + ",\"equity\":" + D2(eq) +
      ",\"symbol\":\"" + J(_Symbol) + "\"},\"ea\":{\"ver\":\"1.60\",\"status\":\"" + J(status) + "\",\"dayPL\":" + D2(start > 0 ? eq - start : 0) + ",\"limit\":" + D2(cLoss) +
      ",\"target\":" + D2(cTarget) + ",\"entries\":" + (string)(int)GVGet("DN") + ",\"halted\":" + (string)(int)GVGet("HALT") + ",\"paused\":" + (GVGet("PAUSE") > 0 ? "true" : "false") +
      ",\"algo\":" + ((TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) && MQLInfoInteger(MQL_TRADE_ALLOWED)) ? "true" : "false") + ",\"mode\":\"" + (cFast ? "cepat" : "normal") + "\",\"cfg\":" + CfgJson() + ",\"newsPause\":\"" + J(newsPause) + "\"}," +
      "\"news\":" + newsJson + ",\"trades\":[" + TradesJson() + "]," +
      "\"pos\":[" + pos + "],\"logs\":[" + lg + "],\"ev\":[" + ev + "],\"stats\":" + StatsJson() + "}";
   char data[], res[]; string rh;
   StringToCharArray(body, data, 0, StringLen(body), CP_UTF8);
   string url = InpMonUrl; while(StringLen(url) > 0 && StringGetCharacter(url, StringLen(url) - 1) == '/') url = StringSubstr(url, 0, StringLen(url) - 1);
   ResetLastError();
   int code = WebRequest("POST", url + "/api/push", "Content-Type: application/json\r\nx-key: " + InpMonKey + "\r\n", 8000, data, res, rh);
   if(code == -1)
   {
      int e = GetLastError();
      string m = e == 4014 ? "Alamat server belum diizinkan: Tools > Options > Expert Advisors > Allow WebRequest" : "Monitor gagal kirim (error " + (string)e + ")";
      if(m != monErr) { monErr = m; Log(m); }
      return;
   }
   if(code != 200) { string m = code == 401 ? "Kunci monitor salah" : "Server monitor menjawab " + (string)code; if(m != monErr) { monErr = m; Log(m); } return; }
   if(monErr != "") { monErr = ""; Log("Monitor HP tersambung."); }
   ArrayResize(evq, 0);
   ArrayResize(trq, 0);
   string r = CharArrayToString(res, 0, WHOLE_ARRAY, CP_UTF8);
   ApplyCfg(r);
   if(StringFind(r, "\"cmd\":\"pause\"") >= 0) { GVSet("PAUSE", 1); Log("Dijeda dari aplikasi HP: tidak ada entry baru.", true); }
   else if(StringFind(r, "\"cmd\":\"resume\"") >= 0) { GVSet("PAUSE", 0); Log("Dilanjutkan dari aplikasi HP.", true); }
   else if(StringFind(r, "\"cmd\":\"closeall\"") >= 0) { int n = CloseAll(); Log("Tutup semua dari aplikasi HP: " + (string)n + " posisi ditutup.", true); }
}

void OnTradeTransaction(const MqlTradeTransaction &t, const MqlTradeRequest &rq, const MqlTradeResult &rs)
{
   if(t.type != TRADE_TRANSACTION_DEAL_ADD || !HistoryDealSelect(t.deal)) return;
   if(HistoryDealGetInteger(t.deal, DEAL_MAGIC) != InpMagic) return;
   long en = HistoryDealGetInteger(t.deal, DEAL_ENTRY);
   if(en != DEAL_ENTRY_OUT && en != DEAL_ENTRY_OUT_BY) return;
   double p = HistoryDealGetDouble(t.deal, DEAL_PROFIT) + HistoryDealGetDouble(t.deal, DEAL_SWAP) + HistoryDealGetDouble(t.deal, DEAL_COMMISSION);
   Log("Posisi ditutup di " + Px(HistoryDealGetDouble(t.deal, DEAL_PRICE)) + ": " + (p >= 0 ? "+" : "") + DoubleToString(p, 2), true);
   QueueTrade(t.deal);
   if(p > 0) { reDir = (HistoryDealGetInteger(t.deal, DEAL_TYPE) == DEAL_TYPE_BUY) ? -1 : 1; reUntil = TimeCurrent() + 10 * 60; }
}

void OnTick()
{
   if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) || !MQLInfoInteger(MQL_TRADE_ALLOWED))
   { status = "Tombol Algo Trading belum hijau / izin trading EA belum dicentang"; Panel(); return; }

   DailyCheck();
   Manage();

   datetime b = iTime(_Symbol, PERIOD_M1, 0);
   if(b == 0 || b == lastBar) return;
   lastBar = b;
   if(GVGet("HALT") == 1) { status = "Berhenti: batas rugi harian tercapai (lanjut 07:00 WIB)"; Panel(); return; }
   if(GVGet("HALT") == 2) { status = "Target harian tercapai, istirahat sampai 07:00 WIB"; Panel(); return; }
   if(GVGet("PAUSE") > 0) { status = "Dijeda dari HP (posisi tetap dikelola)"; Panel(); return; }
   if(cNews && NewsBlock()) { status = "Jeda berita: " + newsPause; Panel(); return; }

   UpdateSwing();
   double atr = 0; string why = "", reason = "";
   int want = Signal(atr, why, reason);
   if(atr > 0) atrNow = atr;
   bool re = false;
   if(want == 0 && InpReentry && reDir != 0 && TimeCurrent() <= reUntil && Scan0() == 0 && TrendStill(reDir))
   { want = reDir; re = true; reason = "masuk ulang: tren EMA 8/21/50 masih " + Arrow(reDir); why = "Tren lanjut, masuk ulang"; }
   if(reDir != 0 && TimeCurrent() > reUntil) reDir = 0;
   int dir = 0; bool safe = true;
   int n = Scan(dir, safe);
   status = why;
   if(want == 0) { Panel(); return; }

   if(n > 0 && dir != want) // tren berbalik penuh: tutup semua posisi lama
   {
      int c = CloseAll();
      Log("Tren berbalik (" + (want > 0 ? "BUY" : "SELL") + "): " + (string)c + " posisi lama ditutup.", true);
      n = Scan(dir, safe);
   }
   if(n >= cMaxPos) { status = "Posisi sudah maksimal (" + (string)n + ")"; Panel(); return; }
   if(n > 0 && !safe) { status = "Menunggu posisi sebelumnya aman (SL di impas) sebelum tambah posisi"; Panel(); return; }
   if(!re && lastEntryBar > 0 && (b - lastEntryBar) < InpGapBars * 60) { status = "Jeda antar entry"; Panel(); return; }
   if(InpMaxEntries > 0 && GVGet("DN") >= InpMaxEntries) { status = "Batas " + (string)InpMaxEntries + " entry hari ini tercapai"; Panel(); return; }

   MqlTick tk;
   if(!SymbolInfoTick(_Symbol, tk)) return;
   double price = (want > 0) ? tk.ask : tk.bid;
   double sl = price - want * InpSlAtr * atrNow;
   double lot = MathMin(MathMax(InpLot, SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN)), SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX));
   double mppE = MoneyPerPrice(want, lot, price);
   if(cRisk > 0 && mppE > 0 && mppE * MathAbs(price - sl) > cRisk)
   {
      double wide = mppE * MathAbs(price - sl);
      if(!InpRiskNarrow) { Log("Sinyal dilewati: risiko SL darurat " + DoubleToString(wide, 2) + " > batas " + DoubleToString(cRisk, 2)); status = "Sinyal dilewati: SL terlalu lebar"; Panel(); return; }
      sl = price - want * (cRisk / mppE);
      double stopMin = (SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) + 5) * _Point + (tk.ask - tk.bid);
      if((price - sl) * want < stopMin) { status = "Sinyal dilewati: SL terlalu sempit untuk broker"; Panel(); return; }
      Log("SL darurat dipersempit: risiko " + DoubleToString(wide, 2) + " -> " + DoubleToString(cRisk, 2));
   }
   bool ok = (want > 0)
      ? trade.Buy(lot, _Symbol, 0, NormalizeDouble(sl, _Digits), 0, "VNXY TRAIL")
      : trade.Sell(lot, _Symbol, 0, NormalizeDouble(sl, _Digits), 0, "VNXY TRAIL");
   uint rc = trade.ResultRetcode();
   if(ok && (rc == TRADE_RETCODE_DONE || rc == TRADE_RETCODE_PLACED))
   {
      lastEntryBar = b;
      GVSet("DN", GVGet("DN") + 1);
      double risk = MoneyPerPrice(want, lot, price) * MathAbs(price - sl);
      Log((want > 0 ? "BUY " : "SELL ") + DoubleToString(lot, 2) + " di ~" + Px(price) + " | SL darurat " + Px(sl) + " (risiko " + DoubleToString(risk, 2) + "), tanpa TP", true);
      Log("Alasan: " + reason, true);
      SaveReason((string)trade.ResultOrder(), reason);
      if(re) reDir = 0;
      status = "Posisi dibuka";
   }
   else Log("Order gagal: " + trade.ResultRetcodeDescription());
   Panel();
}
//+------------------------------------------------------------------+
