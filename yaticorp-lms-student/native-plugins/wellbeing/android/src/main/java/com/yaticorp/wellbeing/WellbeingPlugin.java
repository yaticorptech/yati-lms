package com.yaticorp.wellbeing;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;

import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.concurrent.TimeUnit;

/**
 * Digital Wellbeing (Android). Reads the phone's usage stats for the opt-in, under-18 parent view and hands them to
 * the web layer (collect), or syncs them in the background (start/stop via WorkManager). Read only — it never changes
 * anything on the phone, and the student grants "Usage access" themselves.
 */
@CapacitorPlugin(name = "Wellbeing")
public class WellbeingPlugin extends Plugin {

    static final String PREFS = "yati_wellbeing";
    static final String KEY_ENDPOINT = "endpoint";
    static final String KEY_TOKEN = "token";
    private static final String WORK_NAME = "yati-wellbeing-sync";

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("supported", true); // this implementation only loads on Android
        call.resolve(ret);
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", UsageReader.hasPermission(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            // Deep-link to this app's own entry where the OS supports it.
            try {
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            } catch (Exception ignored) { }
            getContext().startActivity(intent);
        } catch (Exception e) {
            // Fall back to the plain settings screen.
            try {
                getContext().startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignored) { }
        }
        JSObject ret = new JSObject();
        ret.put("granted", UsageReader.hasPermission(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void collect(PluginCall call) {
        if (!UsageReader.hasPermission(getContext())) {
            call.reject("NO_PERMISSION");
            return;
        }
        int days = call.getInt("days", 7);
        try {
            JSONObject result = UsageReader.collect(getContext(), days);
            call.resolve(new JSObject(result.toString()));
        } catch (Exception e) {
            call.reject("COLLECT_FAILED", e);
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        String endpoint = call.getString("endpoint");
        String token = call.getString("token");
        if (endpoint == null || token == null) {
            call.reject("MISSING_PARAMS");
            return;
        }
        int everyMinutes = call.getInt("everyMinutes", 120);
        if (everyMinutes < 15) everyMinutes = 15; // WorkManager's floor for periodic work

        SharedPreferences prefs = getContext().getSharedPreferences(PREFS, 0);
        prefs.edit().putString(KEY_ENDPOINT, endpoint).putString(KEY_TOKEN, token).apply();

        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();
        PeriodicWorkRequest work = new PeriodicWorkRequest.Builder(SyncWorker.class, everyMinutes, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build();
        WorkManager.getInstance(getContext()).enqueueUniquePeriodicWork(WORK_NAME, ExistingPeriodicWorkPolicy.UPDATE, work);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        WorkManager.getInstance(getContext()).cancelUniqueWork(WORK_NAME);
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS, 0);
        prefs.edit().remove(KEY_TOKEN).apply(); // keep nothing to sync with; leaves the permission alone
        call.resolve();
    }
}
