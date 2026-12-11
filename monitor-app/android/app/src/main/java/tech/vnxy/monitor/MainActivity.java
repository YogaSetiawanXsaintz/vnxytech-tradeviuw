package tech.vnxy.monitor;

import android.app.Activity;
import android.app.DownloadManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * vnxytech Monitor — WebView (assets) untuk memantau EA di beberapa akun MT5,
 * pengecek update dari GitHub Releases (tag monitor-v…), dan layanan notifikasi latar belakang.
 */
public class MainActivity extends Activity {
    private static final String APK_MIME = "application/vnd.android.package-archive";
    private static final java.util.concurrent.ExecutorService NET = java.util.concurrent.Executors.newFixedThreadPool(4);
    private WebView web;
    private static final String CH_ID = "monitor";
    private int notifId = 100;
    private long downloadId = -1;
    private String pendingUrl = null, pendingVersion = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#000000"));
        getWindow().setNavigationBarColor(Color.parseColor("#000000"));

        web = new WebView(this);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setTextZoom(100);
        web.setBackgroundColor(Color.parseColor("#000000"));
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("file".equals(u.getScheme())) return false;
                openExternal(u.toString());
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");

        IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(onDone, f, Context.RECEIVER_EXPORTED);
        else registerReceiver(onDone, f);
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Setelah user mengizinkan "instal aplikasi tidak dikenal", lanjutkan unduhan yang tertunda.
        if (pendingUrl != null && canInstall()) {
            String u = pendingUrl, v = pendingVersion;
            pendingUrl = null; pendingVersion = null;
            startDownload(u, v);
        }
    }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(onDone); } catch (Exception ignored) {}
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    private void js(final String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    private void status(String msg) {
        js("window.vnxyStatus && window.vnxyStatus(" + JSONObject.quote(msg) + ")");
    }

    private void openExternal(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls();
    }

    /** Angka build dari tag rilis, mis. "v1.0.12" -> 12 */
    private static int buildNumber(String tag) {
        if (tag == null) return -1;
        String digits = tag.replaceAll(".*?(\\d+)\\D*$", "$1");
        try { return Integer.parseInt(digits); } catch (Exception e) { return -1; }
    }

    private void checkUpdate(final boolean manual) {
        final String repo = BuildConfig.UPDATE_REPO;
        if (repo == null || repo.isEmpty()) {
            if (manual) status("Alamat update belum diatur di build ini");
            return;
        }
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL("https://api.github.com/repos/" + repo + "/releases?per_page=30").openConnection();
                c.setRequestProperty("Accept", "application/vnd.github+json");
                c.setRequestProperty("User-Agent", "vnxytech-app");
                c.setConnectTimeout(10000);
                c.setReadTimeout(15000);
                if (c.getResponseCode() != 200) {
                    if (manual) status("Belum ada rilis atau gagal cek update (" + c.getResponseCode() + ")");
                    return;
                }
                StringBuilder sb = new StringBuilder();
                try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                    String line; while ((line = r.readLine()) != null) sb.append(line);
                }
                JSONArray all = new JSONArray(sb.toString());
                JSONObject rel = null;
                for (int i = 0; i < all.length(); i++) {
                    JSONObject r0 = all.getJSONObject(i);
                    if (r0.optString("tag_name").startsWith("monitor-v") && !r0.optBoolean("draft")) { rel = r0; break; }
                }
                if (rel == null) { if (manual) js("window.vnxyUpdate && window.vnxyUpdate(null)"); return; }
                String tag = rel.optString("tag_name");
                String apk = null;
                JSONArray assets = rel.optJSONArray("assets");
                if (assets != null) for (int i = 0; i < assets.length(); i++) {
                    JSONObject a = assets.getJSONObject(i);
                    if (a.optString("name").endsWith(".apk")) { apk = a.optString("browser_download_url"); break; }
                }
                if (apk != null && buildNumber(tag) > BuildConfig.VERSION_CODE) {
                    JSONObject info = new JSONObject();
                    info.put("version", tag);
                    info.put("notes", rel.optString("body", ""));
                    info.put("url", apk);
                    js("window.vnxyUpdate && window.vnxyUpdate(" + info.toString() + ")");
                } else if (manual) {
                    js("window.vnxyUpdate && window.vnxyUpdate(null)");
                }
            } catch (Exception e) {
                if (manual) status("Tidak bisa cek update. Periksa koneksi internet.");
            }
        }).start();
    }

    private void startDownload(String url, String version) {
        try {
            DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            DownloadManager.Request rq = new DownloadManager.Request(Uri.parse(url))
                    .setTitle("vnxytech Monitor " + version)
                    .setDescription("Mengunduh update aplikasi")
                    .setMimeType(APK_MIME)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "vnxy-monitor-" + version + ".apk");
            downloadId = dm.enqueue(rq);
            status("Mengunduh update…");
        } catch (Exception e) {
            status("Unduhan gagal, membuka browser…");
            openExternal(url);
        }
    }

    private final BroadcastReceiver onDone = new BroadcastReceiver() {
        @Override
        public void onReceive(Context ctx, Intent intent) {
            long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
            if (id != downloadId) return;
            DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            Uri uri = dm.getUriForDownloadedFile(id);
            if (uri == null) { status("Unduhan gagal. Coba lagi."); return; }
            status("Membuka pemasang…");
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, APK_MIME);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            try { startActivity(i); } catch (Exception e) { status("Buka file update dari notifikasi unduhan."); }
        }
    };

    /** Dipanggil dari JavaScript sebagai window.Android */
    public class Bridge {
        @JavascriptInterface public String getVersionName() { return "v" + BuildConfig.VERSION_NAME; }
        @JavascriptInterface public int getVersionCode() { return BuildConfig.VERSION_CODE; }
        @JavascriptInterface public void checkUpdate(boolean manual) { MainActivity.this.checkUpdate(manual); }
        @JavascriptInterface public void openUrl(String url) { openExternal(url); }

        @JavascriptInterface
        public void requestNotify() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
                }
            });
        }

        /** Notifikasi sistem untuk peringatan sinyal (TP, SL, cut profit, cut loss). */
        @JavascriptInterface
        public void notifyUser(final String title, final String text) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH_ID) == null) {
                    NotificationChannel ch = new NotificationChannel(CH_ID, "Aktivitas EA", NotificationManager.IMPORTANCE_HIGH);
                    ch.setDescription("Entry, posisi tutup, target dan batas rugi");
                    ch.enableVibration(true);
                    nm.createNotificationChannel(ch);
                }
                Intent open = new Intent(MainActivity.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
                PendingIntent pi = PendingIntent.getActivity(MainActivity.this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(MainActivity.this, CH_ID) : new Notification.Builder(MainActivity.this);
                b.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(text)
                        .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(pi);
                if (Build.VERSION.SDK_INT < 26) b.setDefaults(Notification.DEFAULT_ALL).setPriority(Notification.PRIORITY_HIGH);
                nm.notify(notifId++, b.build());
            } catch (Exception ignored) {}
        }

        /** HTTPS GET/POST dengan header (untuk server bot). Hasil ke window.vnxyHttp(id, ok, body). */
        @JavascriptInterface
        public void httpRequest(final String method, final String url, final String headersJson, final String body, final String id) {
            if (url == null || !url.startsWith("https://")) {
                js("window.vnxyHttp && window.vnxyHttp(" + JSONObject.quote(id) + ",false," + JSONObject.quote("URL harus https://") + ")");
                return;
            }
            NET.execute(() -> {
                boolean ok = false; String out;
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setRequestMethod("POST".equals(method) ? "POST" : "GET");
                    c.setRequestProperty("User-Agent", "vnxytech-app");
                    c.setRequestProperty("Accept", "application/json");
                    if (headersJson != null && !headersJson.isEmpty()) {
                        JSONObject h = new JSONObject(headersJson);
                        java.util.Iterator<String> it = h.keys();
                        while (it.hasNext()) { String k = it.next(); c.setRequestProperty(k, h.optString(k)); }
                    }
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(30000);
                    if ("POST".equals(method)) {
                        c.setDoOutput(true);
                        c.setRequestProperty("Content-Type", "application/json");
                        byte[] b = (body == null ? "" : body).getBytes("UTF-8");
                        try (java.io.OutputStream os = c.getOutputStream()) { os.write(b); }
                    }
                    int code = c.getResponseCode();
                    StringBuilder sb = new StringBuilder();
                    java.io.InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in != null) try (BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"))) {
                        String line; while ((line = r.readLine()) != null) sb.append(line);
                    }
                    out = sb.toString();
                    ok = code < 400 || out.startsWith("{");
                    if (!ok) out = "HTTP " + code;
                } catch (Exception e) {
                    out = "Tidak bisa terhubung (" + e.getClass().getSimpleName() + ")";
                }
                js("window.vnxyHttp && window.vnxyHttp(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(out) + ")");
            });
        }

        /** Ambil data pasar (HTTPS GET) di thread latar, hasil dikirim ke window.vnxyHttp(id, ok, body). */
        @JavascriptInterface
        public void httpGet(final String url, final String id) {
            if (url == null || !url.startsWith("https://")) {
                js("window.vnxyHttp && window.vnxyHttp(" + JSONObject.quote(id) + ",false," + JSONObject.quote("URL tidak valid") + ")");
                return;
            }
            NET.execute(() -> {
                boolean ok = false; String body;
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setRequestProperty("User-Agent", "vnxytech-app");
                    c.setRequestProperty("Accept", "application/json");
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(20000);
                    int code = c.getResponseCode();
                    StringBuilder sb = new StringBuilder();
                    java.io.InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in != null) try (BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"))) {
                        String line; while ((line = r.readLine()) != null) sb.append(line);
                    }
                    body = sb.toString();
                    ok = code < 400 || body.startsWith("{");
                    if (!ok) body = "HTTP " + code;
                } catch (Exception e) {
                    body = "Tidak ada koneksi (" + e.getClass().getSimpleName() + ")";
                }
                js("window.vnxyHttp && window.vnxyHttp(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(body) + ")");
            });
        }

        @JavascriptInterface
        public void setBarColor(final String hex, final boolean light) {
            runOnUiThread(() -> {
                try {
                    int c = Color.parseColor(hex);
                    getWindow().setStatusBarColor(c);
                    getWindow().setNavigationBarColor(c);
                    if (Build.VERSION.SDK_INT >= 23) {
                        View d = getWindow().getDecorView();
                        int flags = d.getSystemUiVisibility();
                        flags = light ? (flags | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) : (flags & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
                        d.setSystemUiVisibility(flags);
                    }
                } catch (Exception ignored) {}
            });
        }

        /** Simpan & baca pengaturan kecil (alamat server, kunci) di SharedPreferences. */
        @JavascriptInterface public void setPref(String k, String v) { getSharedPreferences("mon", MODE_PRIVATE).edit().putString(k, v).apply(); }
        @JavascriptInterface public String getPref(String k) { return getSharedPreferences("mon", MODE_PRIVATE).getString(k, ""); }

        /** Nyalakan / matikan notifikasi latar belakang (layanan yang mengecek server tiap menit). */
        @JavascriptInterface
        public void startWatch() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(MainActivity.this, WatchService.class);
                    if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
                } catch (Exception e) { status("Notifikasi latar belakang tidak bisa dinyalakan"); }
            });
        }
        @JavascriptInterface
        public void stopWatch() { runOnUiThread(() -> stopService(new Intent(MainActivity.this, WatchService.class))); }

        @JavascriptInterface
        public void downloadUpdate(final String url, final String version) {
            runOnUiThread(() -> {
                if (!canInstall()) {
                    pendingUrl = url; pendingVersion = version;
                    status("Izinkan vnxytech Monitor memasang update, lalu kembali ke aplikasi");
                    try {
                        startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                    } catch (Exception e) { openExternal(url); }
                    return;
                }
                startDownload(url, version);
            });
        }
    }
}
