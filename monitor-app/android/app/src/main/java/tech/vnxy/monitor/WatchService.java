package tech.vnxy.monitor;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Layanan latar belakang: tiap 60 detik mengambil /api/events dari server monitor
 * dan menampilkan notifikasi untuk kejadian baru (entry, tutup, target, batas rugi).
 */
public class WatchService extends Service {
    private static final String CH_RUN = "monitor_run", CH_EV = "monitor";
    private volatile boolean running = false;
    private Thread loop;
    private int nid = 2000;

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            if (nm.getNotificationChannel(CH_RUN) == null)
                nm.createNotificationChannel(new NotificationChannel(CH_RUN, "Monitor berjalan", NotificationManager.IMPORTANCE_MIN));
            if (nm.getNotificationChannel(CH_EV) == null) {
                NotificationChannel ch = new NotificationChannel(CH_EV, "Aktivitas EA", NotificationManager.IMPORTANCE_HIGH);
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
        }
        Notification n = builder(CH_RUN).setSmallIcon(android.R.drawable.ic_popup_sync)
                .setContentTitle("vnxytech Monitor aktif").setContentText("Mengecek aktivitas EA tiap menit")
                .setContentIntent(openApp()).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(1, n);
        if (!running) {
            running = true;
            loop = new Thread(this::run);
            loop.start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        if (loop != null) loop.interrupt();
        super.onDestroy();
    }

    private Notification.Builder builder(String ch) {
        return Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, ch) : new Notification.Builder(this);
    }

    private PendingIntent openApp() {
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private void run() {
        while (running) {
            try { check(); } catch (Exception ignored) {}
            try { Thread.sleep(60000); } catch (InterruptedException e) { break; }
        }
    }

    private void check() throws Exception {
        SharedPreferences p = getSharedPreferences("mon", MODE_PRIVATE);
        String base = p.getString("url", ""), key = p.getString("key", "");
        if (!base.startsWith("https://") || key.isEmpty()) return;
        while (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        long since = 0;
        try { since = Long.parseLong(p.getString("lastEv", "0")); } catch (Exception ignored) {}
        HttpURLConnection c = (HttpURLConnection) new URL(base + "/api/events?since=" + since).openConnection();
        c.setRequestProperty("x-key", key);
        c.setRequestProperty("User-Agent", "vnxytech-monitor");
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        if (c.getResponseCode() != 200) return;
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
            String line; while ((line = r.readLine()) != null) sb.append(line);
        }
        JSONObject j = new JSONObject(sb.toString());
        long last = j.optLong("last", since);
        JSONArray evs = j.optJSONArray("events");
        // Kejadian pertama kali (since = 0): hanya catat posisi terakhir, jangan banjiri notifikasi.
        if (since > 0 && evs != null) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            for (int i = 0; i < evs.length(); i++) {
                JSONObject e = evs.getJSONObject(i);
                String kind = e.optString("kind"), title;
                switch (kind) {
                    case "open": title = "Entry baru"; break;
                    case "close": title = "Posisi ditutup"; break;
                    case "safe": title = "Posisi aman (SL impas)"; break;
                    case "target": title = "Target harian tercapai"; break;
                    case "limit": title = "Batas rugi harian"; break;
                    default: title = "vnxytech";
                }
                Notification.Builder b = builder(CH_EV).setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle(title).setContentText(e.optString("text"))
                        .setStyle(new Notification.BigTextStyle().bigText(e.optString("text")))
                        .setAutoCancel(true).setContentIntent(openApp());
                if (Build.VERSION.SDK_INT < 26) b.setDefaults(Notification.DEFAULT_ALL).setPriority(Notification.PRIORITY_HIGH);
                nm.notify(nid++, b.build());
            }
        }
        p.edit().putString("lastEv", String.valueOf(last)).apply();
    }
}
