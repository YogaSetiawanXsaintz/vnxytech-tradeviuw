//+------------------------------------------------------------------+
//| vnxytech_M1.mq5                                                  |
//| EA XAU/USD M1: sinyal skor (tren MA20/50, MACD, RSI, BOS/CHoCH), |
//| wajib searah tren M15 & H1, hanya sesi London + New York.        |
//| SL 1,5 ATR, TP1/2/3 = 1R/2R/3R, tutup 50% di TP1 (SL ke entry),  |
//| 30% di TP2 (SL ke TP1), cut kalau profit turun 50% dari puncak.  |
//| Dikunci untuk akun DEMO.                                         |
//+------------------------------------------------------------------+
#property copyright "vnxytech"
#property version   "1.20"
#property description "vnxytech XAU M1 - One step to the next step. Khusus akun demo."
#include <Trade/Trade.mqh>

input double InpRiskPct      = 1.0;      // Risiko per trade (% balance)
input double InpDailyLossMoney = 10.0;   // Batas rugi harian dalam uang akun, mis. 10 = $10 (0 = pakai persen)
input double InpDailyLossPct = 5.0;      // Batas rugi harian (%), dipakai kalau batas uang = 0
input int    InpMaxTrades    = 10;       // Maks. trade per hari
input bool   InpSessionOnly  = true;     // Hanya sesi London + New York (14:00-04:00 WIB)
input double InpMaxLot       = 0.01;      // Batas lot maksimal
input double InpMaxLossMoney = 0;        // Maks. rugi per trade dalam uang akun (0 = tidak dibatasi)
input bool   InpPush         = true;     // Kirim notifikasi ke aplikasi MT5 di HP
input bool   InpAllowLive    = false;    // Izinkan akun LIVE (biarkan false)
input long   InpMagic        = 20261210; // Magic number

CTrade   trade;
datetime lastBar = 0;
string   status  = "Mulai...";
string   logs[8];

//--- penyimpanan kecil yang tetap ada walau MT5 ditutup (Global Variables terminal)
string GVN(string k)                 { return "VNXY_" + (string)InpMagic + "_" + k; }
double GVGet(string k, double d = 0) { return GlobalVariableCheck(GVN(k)) ? GlobalVariableGet(GVN(k)) : d; }
void   GVSet(string k, double v)     { GlobalVariableSet(GVN(k), v); }

void Log(string s, bool push = false)
{
   Print("vnxytech: ", s);
   for(int i = 7; i > 0; i--) logs[i] = logs[i - 1];
   logs[0] = TimeToString(TimeLocal(), TIME_MINUTES) + "  " + s;
   if(push && InpPush) SendNotification("vnxytech: " + s);
}
string Px(double v) { return DoubleToString(v, _Digits); }

//+------------------------------------------------------------------+
//| Indikator (sama persis dengan aplikasi & backtest)               |
//| Array candle urut lama -> baru, hanya candle yang sudah tutup.   |
//+------------------------------------------------------------------+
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

//+------------------------------------------------------------------+
//| Sinyal: 1 BUY, -1 SELL, 0 tidak ada                              |
//+------------------------------------------------------------------+
string Arrow(int x) { return x > 0 ? "naik" : x < 0 ? "turun" : "netral"; }
int Signal(double &sl, string &why, string &reason)
{
   MqlRates m1[], m15[], h1[];
   int n1  = CopyRates(_Symbol, PERIOD_M1, 1, 300, m1);
   int n15 = CopyRates(_Symbol, PERIOD_M15, 1, 120, m15);
   int n60 = CopyRates(_Symbol, PERIOD_H1, 1, 120, h1);
   if(n1 < 80 || n15 < 55 || n60 < 55) { why = "Data candle belum cukup (tunggu sebentar)"; return 0; }

   int    tr    = TrendOf(m1, n1);
   double r     = RsiLast(m1, n1, 14);
   double atr   = AtrLast(m1, n1, 14);
   double hist  = MacdHist(m1, n1);
   int    ev    = SmcDir(m1, n1);
   int    score = tr + (hist > 0 ? 1 : -1) + ((r == EMPTY_VALUE || r > 70 || r < 30) ? 0 : (r >= 50 ? 1 : -1)) + ev;
   int    t15   = TrendOf(m15, n15), t60 = TrendOf(h1, n60);
   double close = m1[n1 - 1].close;
   int rsiS = (r == EMPTY_VALUE || r > 70 || r < 30) ? 0 : (r >= 50 ? 1 : -1);
   reason = "skor " + (string)score + ": tren M1 " + Arrow(tr) + ", MACD " + Arrow(hist > 0 ? 1 : -1) +
            ", RSI " + (r == EMPTY_VALUE ? "-" : DoubleToString(r, 0)) + " " + Arrow(rsiS) +
            ", BOS/CHoCH " + (ev == 0 ? "tidak ada" : Arrow(ev)) + " | M15 " + Arrow(t15) + ", H1 " + Arrow(t60);

   MqlDateTime g; TimeToStruct(TimeGMT(), g);
   if(InpSessionOnly && (g.hour < 7 || g.hour >= 21)) { why = "Di luar sesi London/NY (skor " + (string)score + ")"; return 0; }

   int want = 0;
   if(score >= 2 && tr >= 0 && t15 != -1) want = 1;
   else if(score <= -2 && tr <= 0 && t15 != 1) want = -1;
   if(want == 0) { why = "Menunggu sinyal (skor " + (string)score + ")"; return 0; }
   if(t60 != want) { why = "Sinyal tidak searah tren H1 (dilewati)"; return 0; }

   double lo = DBL_MAX, hi = -DBL_MAX;
   for(int i = n1 - 10; i < n1; i++) { lo = MathMin(lo, m1[i].low); hi = MathMax(hi, m1[i].high); }
   double k = 1.5;
   if(want > 0) { sl = MathMin(close - k * atr, lo - 0.2 * atr); sl = MathMax(sl, close - 2.5 * k * atr); }
   else         { sl = MathMax(close + k * atr, hi + 0.2 * atr); sl = MathMin(sl, close + 2.5 * k * atr); }
   why = "Setup terpenuhi (skor " + (string)score + ")";
   return want;
}

//+------------------------------------------------------------------+
//| Posisi milik EA                                                  |
//+------------------------------------------------------------------+
bool IsMine()
{
   return PositionGetString(POSITION_SYMBOL) == _Symbol && PositionGetInteger(POSITION_MAGIC) == InpMagic;
}
int CountOwn(int &dir)
{
   int c = 0; dir = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || !IsMine()) continue;
      c++;
      dir = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? 1 : -1;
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
double VolStep()  { return SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP); }
double VolMin()   { return SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN); }
int    VolDigits(){ double st = VolStep(); return (st >= 1) ? 0 : (int)MathCeil(-MathLog10(st) - 1e-9); }
double RoundVol(double v) { double st = VolStep(); return NormalizeDouble(MathFloor(v / st + 1e-9) * st, VolDigits()); }

double CalcLot(int dir, double price, double sl)
{
   double loss = 0;
   if(!OrderCalcProfit(dir > 0 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL, _Symbol, 1.0, price, sl, loss)) return 0;
   loss = MathAbs(loss);
   if(loss <= 0) return 0;
   double v = AccountInfoDouble(ACCOUNT_BALANCE) * InpRiskPct / 100.0 / loss;
   v = RoundVol(v);
   v = MathMax(v, VolMin());
   v = MathMin(v, MathMin(SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX), InpMaxLot));
   return NormalizeDouble(v, VolDigits());
}

void Partial(ulong tk, double want, double vol, string label, double price)
{
   double v = MathMin(RoundVol(want), RoundVol(vol - VolMin()));
   if(v < VolMin()) return;
   if(trade.PositionClosePartial(tk, v)) Log(label + ": tutup " + DoubleToString(v, VolDigits()) + " lot di " + Px(price), true);
   else Log(label + ": tutup sebagian gagal (" + trade.ResultRetcodeDescription() + ")");
}
void MoveSL(ulong tk, double sl, double tp)
{
   if(!PositionSelectByTicket(tk)) return;
   if(trade.PositionModify(tk, NormalizeDouble(sl, _Digits), tp)) Log("SL digeser ke " + Px(sl));
   else Log("Geser SL gagal (" + trade.ResultRetcodeDescription() + ")");
}

// kelola semua posisi EA: TP bertahap, geser SL, cut saat berbalik
void Manage()
{
   int own = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || !IsMine()) continue;
      own++;
      string id    = (string)tk;
      int    d     = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? 1 : -1;
      double entry = PositionGetDouble(POSITION_PRICE_OPEN);
      double cur   = PositionGetDouble(POSITION_PRICE_CURRENT);
      double vol   = PositionGetDouble(POSITION_VOLUME);
      double tp    = PositionGetDouble(POSITION_TP);
      if(!GlobalVariableCheck(GVN("R" + id)))
      {
         double s = PositionGetDouble(POSITION_SL);
         if(s <= 0) continue;
         GVSet("R" + id, MathAbs(entry - s)); GVSet("V" + id, vol); GVSet("S" + id, 0); GVSet("P" + id, 0);
      }
      double R = GVGet("R" + id), v0 = GVGet("V" + id), stg = GVGet("S" + id), pk = GVGet("P" + id);
      if(R <= 0) continue;
      double prog = (cur - entry) * d;
      if(prog > pk) { pk = prog; GVSet("P" + id, pk); }

      if(prog >= 3 * R)
      {
         if(trade.PositionClose(tk)) Log("TP3 tercapai, posisi ditutup di " + Px(cur), true);
      }
      else if(pk >= R && prog <= 0.5 * pk)
      {
         if(trade.PositionClose(tk)) Log("Harga berbalik: cut profit di " + Px(cur) + " (profit turun 50% dari puncak)", true);
      }
      else if(prog >= 2 * R && stg < 2)
      {
         GVSet("S" + id, 2);
         Partial(tk, v0 * 0.3, vol, "TP2", cur);
         MoveSL(tk, entry + d * R, tp);
      }
      else if(prog >= R && stg < 1)
      {
         GVSet("S" + id, 1);
         Partial(tk, v0 * 0.5, vol, "TP1", cur);
         MoveSL(tk, entry, tp);
      }
   }
   if(own == 0 && GVGet("HASPOS") > 0)
   {
      Log("Posisi bot sudah tertutup (SL/TP/manual).", true);
      GlobalVariablesDeleteAll(GVN("R")); GlobalVariablesDeleteAll(GVN("V"));
      GlobalVariablesDeleteAll(GVN("S")); GlobalVariablesDeleteAll(GVN("P"));
   }
   GVSet("HASPOS", own);
}

double DailyLimit(double start) { return InpDailyLossMoney > 0 ? InpDailyLossMoney : InpDailyLossPct / 100.0 * start; }
// batas rugi harian (pakai equity, dihitung dari balance awal hari UTC)
void DailyCheck()
{
   long g = (long)TimeGMT(), day = g - g % 86400;
   if((long)GVGet("DAY") != day)
   {
      GVSet("DAY", (double)day); GVSet("DSTART", AccountInfoDouble(ACCOUNT_BALANCE)); GVSet("DN", 0);
      if(GVGet("HALT") > 0) Log("Hari baru: batas harian direset.");
      GVSet("HALT", 0);
   }
   double start = GVGet("DSTART"), eq = AccountInfoDouble(ACCOUNT_EQUITY);
   double lim = DailyLimit(start);
   if(GVGet("HALT") == 0 && start > 0 && eq - start <= -lim)
   {
      int n = CloseAll();
      GVSet("HALT", 1);
      Log("Batas rugi harian " + DoubleToString(lim, 2) + " tercapai. " + (string)n + " posisi EA ditutup, EA berhenti sampai 07:00 WIB besok.", true);
   }
}

void Panel()
{
   double start = GVGet("DSTART"), eq = AccountInfoDouble(ACCOUNT_EQUITY);
   string s = "vnxytech EA M1  |  One step to the next step\n";
   s += "Akun: " + (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO ? "DEMO" : "LIVE") + "   Balance " + DoubleToString(AccountInfoDouble(ACCOUNT_BALANCE), 2) + "   Equity " + DoubleToString(eq, 2) + "\n";
   s += "Hari ini: " + (start > 0 ? DoubleToString(eq - start, 2) : "-") + "   Batas rugi " + DoubleToString(DailyLimit(start), 2) + "   Trade " + (string)(int)GVGet("DN") + "/" + (string)InpMaxTrades + "   Risiko " + DoubleToString(InpRiskPct, 1) + "%\n";
   s += "Status: " + status + "\n\nLog:\n";
   for(int i = 0; i < 8; i++) if(logs[i] != "") s += logs[i] + "\n";
   Comment(s);
}

//+------------------------------------------------------------------+
int OnInit()
{
   if(AccountInfoInteger(ACCOUNT_TRADE_MODE) != ACCOUNT_TRADE_MODE_DEMO && !InpAllowLive)
   {
      Alert("vnxytech EA: akun ini BUKAN demo. EA dikunci untuk akun demo, jadi tidak dijalankan.");
      return INIT_FAILED;
   }
   if(_Period != PERIOD_M1) Print("vnxytech: sebaiknya pasang di chart M1 (sinyal tetap dihitung dari M1).");
   trade.SetExpertMagicNumber(InpMagic);
   trade.SetDeviationInPoints(50);
   trade.SetTypeFillingBySymbol(_Symbol);
   lastBar = iTime(_Symbol, PERIOD_M1, 0); // sinyal pertama dinilai di candle berikutnya
   EventSetTimer(5);
   Log("EA aktif di " + _Symbol + ". Risiko " + DoubleToString(InpRiskPct, 1) + "% per trade.");
   DailyCheck(); Panel();
   return INIT_SUCCEEDED;
}
void OnDeinit(const int reason) { EventKillTimer(); Comment(""); }
void OnTimer() { Panel(); }

void OnTick()
{
   if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) || !MQLInfoInteger(MQL_TRADE_ALLOWED))
   { status = "Tombol Algo Trading belum hijau / izin trading EA belum dicentang"; Panel(); return; }

   DailyCheck();
   Manage();

   datetime b = iTime(_Symbol, PERIOD_M1, 0);
   if(b == 0 || b == lastBar) { Panel(); return; }
   lastBar = b;

   if(GVGet("HALT") > 0) { status = "Berhenti: batas rugi harian tercapai (lanjut besok)"; Panel(); return; }

   double sl = 0; string why = "", reason = "";
   int want = Signal(sl, why, reason);
   int dir = 0, own = CountOwn(dir);
   status = (own > 0 && want == 0) ? "Memantau posisi | " + why : why;
   if(want == 0) { Panel(); return; }
   if(own > 0 && dir == want) { status = "Memantau posisi (sinyal searah)"; Panel(); return; }
   if(own > 0) { int n = CloseAll(); Log("Sinyal berlawanan: " + (string)n + " posisi lama ditutup.", true); }
   if(GVGet("DN") >= InpMaxTrades) { status = "Jumlah trade hari ini sudah maksimal"; Panel(); return; }

   MqlTick t;
   if(!SymbolInfoTick(_Symbol, t)) { Panel(); return; }
   double price = (want > 0) ? t.ask : t.bid;
   if((price - sl) * want <= 0) { status = "Harga sudah lewat SL, sinyal dilewati"; Panel(); return; }
   double R = MathAbs(price - sl), tp3 = price + want * 3 * R;
   double lot = CalcLot(want, price, sl);
   if(lot <= 0) { Log("Lot tidak bisa dihitung, order dibatalkan."); Panel(); return; }
   double riskMoney = 0;
   if(OrderCalcProfit(want > 0 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL, _Symbol, lot, price, sl, riskMoney)) riskMoney = MathAbs(riskMoney);
   if(InpMaxLossMoney > 0 && riskMoney > InpMaxLossMoney)
   {
      Log("Sinyal " + (want > 0 ? "BUY" : "SELL") + " dilewati: kalau kena SL rugi " + DoubleToString(riskMoney, 2) +
          ", lebih dari batas " + DoubleToString(InpMaxLossMoney, 2) + ".");
      status = "Sinyal dilewati: SL terlalu lebar"; Panel(); return;
   }

   bool ok = (want > 0)
      ? trade.Buy(lot, _Symbol, 0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp3, _Digits), "VNXY M1")
      : trade.Sell(lot, _Symbol, 0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp3, _Digits), "VNXY M1");
   uint rc = trade.ResultRetcode();
   if(ok && (rc == TRADE_RETCODE_DONE || rc == TRADE_RETCODE_PLACED))
   {
      GVSet("DN", GVGet("DN") + 1);
      Log((want > 0 ? "BUY " : "SELL ") + DoubleToString(lot, VolDigits()) + " lot di ~" + Px(price) + " | SL " + Px(sl) +
          " | TP1 " + Px(price + want * R) + " | TP2 " + Px(price + want * 2 * R) + " | TP3 " + Px(tp3) + " | risiko " + DoubleToString(riskMoney, 2), true);
      Log("Alasan: " + reason, true);
      status = "Posisi dibuka";
   }
   else Log("Order gagal: " + trade.ResultRetcodeDescription());
   Panel();
}
//+------------------------------------------------------------------+
