package com.yaticorp.wellbeing;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Reads Android usage stats into the shape /api/wellbeing/sync expects. Pure data, read only — nothing here changes
 * the phone. Used both on demand (WellbeingPlugin.collect) and in the background (SyncWorker).
 *
 * How the day is built: we walk the usage events, pair each app's MOVE_TO_FOREGROUND with its MOVE_TO_BACKGROUND, and
 * add that span to the app's — and the day's — foreground time, bucketed by the local day the span started in. Unlocks
 * are KEYGUARD_HIDDEN events (API 28+). "active" is the app most recently brought to the foreground, for a near-live
 * "last used" line.
 */
public class UsageReader {

    private static final int EV_FOREGROUND = UsageEvents.Event.MOVE_TO_FOREGROUND; // 1
    private static final int EV_BACKGROUND = UsageEvents.Event.MOVE_TO_BACKGROUND; // 2
    private static final int EV_KEYGUARD_HIDDEN = 18; // UsageEvents.Event.KEYGUARD_HIDDEN, API 28+

    /** Whether "Usage access" is on for this app. */
    public static boolean hasPermission(Context ctx) {
        try {
            AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) return false;
            int mode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
            } else {
                mode = appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
            }
            if (mode == AppOpsManager.MODE_DEFAULT) {
                return ctx.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS)
                        == PackageManager.PERMISSION_GRANTED;
            }
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    /** The intent that opens the system "Usage access" settings screen. */
    public static String settingsAction() {
        return Settings.ACTION_USAGE_ACCESS_SETTINGS;
    }

    private static final class DayBucket {
        long screenMs = 0;
        long nightMs = 0;
        int unlocks = 0;
        long firstMs = Long.MAX_VALUE;
        long lastMs = 0;
        final Map<String, Long> apps = new HashMap<>(); // package -> ms
    }

    /** Collect the last `days` local days (1..14). */
    public static JSONObject collect(Context ctx, int days) throws JSONException {
        PackageManager pm = ctx.getPackageManager();
        int span = Math.max(1, Math.min(14, days));

        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, 0); cal.set(Calendar.MINUTE, 0); cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0);
        cal.add(Calendar.DAY_OF_YEAR, -(span - 1));
        long begin = cal.getTimeInMillis();
        long end = System.currentTimeMillis();

        SimpleDateFormat dayFmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        SimpleDateFormat hm = new SimpleDateFormat("HH:mm", Locale.US);

        Map<String, DayBucket> byDay = new HashMap<>();
        Map<String, Long> openFrom = new HashMap<>(); // package -> foreground start ms
        String activeApp = null; long activeAt = 0;

        UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return wrap(ctx, byDay, dayFmt, hm, pm, activeApp, activeAt);

        UsageEvents events = usm.queryEvents(begin, end);
        UsageEvents.Event e = new UsageEvents.Event();
        while (events.hasNextEvent()) {
            events.getNextEvent(e);
            String pkg = e.getPackageName();
            int type = e.getEventType();
            long when = e.getTimeStamp();

            if (type == EV_FOREGROUND) {
                openFrom.put(pkg, when);
                activeApp = pkg; activeAt = when;
            } else if (type == EV_BACKGROUND) {
                Long startedAt = openFrom.remove(pkg);
                if (startedAt != null && when > startedAt) {
                    addSpan(byDay, dayFmt, pkg, startedAt, when);
                }
            } else if (type == EV_KEYGUARD_HIDDEN) {
                DayBucket d = dayOf(byDay, dayFmt, when);
                d.unlocks += 1;
            }
        }
        // Any app still "open" at the end of the window: count up to now.
        for (Map.Entry<String, Long> open : openFrom.entrySet()) {
            if (end > open.getValue()) addSpan(byDay, dayFmt, open.getKey(), open.getValue(), end);
        }

        return wrap(ctx, byDay, dayFmt, hm, pm, activeApp, activeAt);
    }

    private static DayBucket dayOf(Map<String, DayBucket> byDay, SimpleDateFormat dayFmt, long ms) {
        String key = dayFmt.format(ms);
        DayBucket d = byDay.get(key);
        if (d == null) { d = new DayBucket(); byDay.put(key, d); }
        return d;
    }

    private static void addSpan(Map<String, DayBucket> byDay, SimpleDateFormat dayFmt, String pkg, long start, long stop) {
        long ms = stop - start;
        if (ms <= 0 || ms > 12L * 3600 * 1000) return; // ignore absurd spans (over 12h = a missed background event)
        DayBucket d = dayOf(byDay, dayFmt, start);
        d.screenMs += ms;
        d.firstMs = Math.min(d.firstMs, start);
        d.lastMs = Math.max(d.lastMs, stop);
        Long cur = d.apps.get(pkg);
        d.apps.put(pkg, (cur == null ? 0 : cur) + ms);
        // After 23:00 local counts as night.
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(start);
        if (c.get(Calendar.HOUR_OF_DAY) >= 23) d.nightMs += ms;
    }

    private static JSONObject wrap(Context ctx, Map<String, DayBucket> byDay, SimpleDateFormat dayFmt, SimpleDateFormat hm,
                                   PackageManager pm, String activeApp, long activeAt) throws JSONException {
        JSONArray daysArr = new JSONArray();
        for (Map.Entry<String, DayBucket> entry : byDay.entrySet()) {
            DayBucket d = entry.getValue();
            JSONObject day = new JSONObject();
            day.put("day", entry.getKey());
            day.put("screenTimeMin", Math.round(d.screenMs / 60000.0));
            day.put("unlocks", d.unlocks);
            day.put("nightMin", Math.round(d.nightMs / 60000.0));
            day.put("firstUse", d.firstMs == Long.MAX_VALUE ? "" : hm.format(d.firstMs));
            day.put("lastUse", d.lastMs == 0 ? "" : hm.format(d.lastMs));
            JSONArray apps = new JSONArray();
            for (Map.Entry<String, Long> a : d.apps.entrySet()) {
                long min = Math.round(a.getValue() / 60000.0);
                if (min <= 0) continue;
                JSONObject app = new JSONObject();
                app.put("name", labelOf(pm, a.getKey()));
                app.put("pkg", a.getKey());
                app.put("min", min);
                app.put("category", categoryOf(pm, a.getKey()));
                apps.put(app);
            }
            day.put("apps", apps);
            daysArr.put(day);
        }

        JSONObject out = new JSONObject();
        out.put("days", daysArr);
        if (activeApp != null) {
            JSONObject active = new JSONObject();
            active.put("app", labelOf(pm, activeApp));
            active.put("at", activeAt);
            out.put("active", active);
        } else {
            out.put("active", JSONObject.NULL);
        }
        out.put("device", (Build.MANUFACTURER == null ? "" : Build.MANUFACTURER) + " " + (Build.MODEL == null ? "" : Build.MODEL));
        out.put("appVersion", appVersion(ctx));
        return out;
    }

    private static String labelOf(PackageManager pm, String pkg) {
        try {
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            CharSequence label = pm.getApplicationLabel(ai);
            return label != null ? label.toString() : pkg;
        } catch (Exception e) {
            return pkg;
        }
    }

    private static String categoryOf(PackageManager pm, String pkg) {
        String p = pkg.toLowerCase(Locale.US);
        if (p.contains("whatsapp") || p.contains("telegram") || p.contains("messenger") || p.contains("signal")
                || p.contains("gmail") || p.contains("android.apps.messaging")) return "communication";
        if (p.contains("instagram") || p.contains("facebook") || p.contains("snapchat") || p.contains("twitter")
                || p.contains("com.twitter") || p.contains("reddit") || p.contains("pinterest") || p.contains("threads")
                || p.contains("tiktok") || p.contains("musically")) return "social";
        if (p.contains("youtube") || p.contains("netflix") || p.contains("hotstar") || p.contains("primevideo")
                || p.contains("disney") || p.contains("mxplayer") || p.contains("vlc") || p.contains("video")) return "video";
        if (p.contains("yaticorp") || p.contains("byjus") || p.contains("khan") || p.contains("coursera")
                || p.contains("udemy") || p.contains("duolingo") || p.contains("unacademy") || p.contains("vedantu")) return "learning";
        // The OS's own app category is the most reliable signal for games.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                if (ai.category == ApplicationInfo.CATEGORY_GAME) return "games";
                if (ai.category == ApplicationInfo.CATEGORY_SOCIAL) return "social";
                if (ai.category == ApplicationInfo.CATEGORY_VIDEO) return "video";
                if (ai.category == ApplicationInfo.CATEGORY_PRODUCTIVITY) return "other";
            } catch (Exception ignored) { }
        }
        if (p.contains("game") || p.contains("bgmi") || p.contains("pubg") || p.contains("ludo")
                || p.contains("freefire") || p.contains("dream11")) return "games";
        return "other";
    }

    private static String appVersion(Context ctx) {
        try {
            return ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }
}
