package com.yaticorp.wellbeing;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * The background sync (WorkManager, ~every 2 hours while sharing is on). It reads the last 7 days of usage and POSTs
 * them to the saved /api/wellbeing/sync with the student's token. No persistent notification — this is scheduled work,
 * not a foreground service. If the token was cleared (sharing stopped) it does nothing.
 */
public class SyncWorker extends Worker {

    public SyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences prefs = ctx.getSharedPreferences(WellbeingPlugin.PREFS, 0);
        String endpoint = prefs.getString(WellbeingPlugin.KEY_ENDPOINT, null);
        String token = prefs.getString(WellbeingPlugin.KEY_TOKEN, null);
        if (endpoint == null || token == null) return Result.success(); // sharing is off
        if (!UsageReader.hasPermission(ctx)) return Result.success(); // permission revoked; nothing to send

        HttpURLConnection conn = null;
        try {
            JSONObject body = UsageReader.collect(ctx, 7);
            byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);

            URL url = new URL(endpoint);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(20000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Authorization", "Bearer " + token);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload);
            }
            int code = conn.getResponseCode();
            if (code == 401 || code == 403 || code == 409) {
                // Session gone, over 18, or sharing turned off server-side: stop trying until the app re-enables it.
                prefs.edit().remove(WellbeingPlugin.KEY_TOKEN).apply();
                return Result.success();
            }
            if (code >= 500) return Result.retry();
            return Result.success();
        } catch (Exception e) {
            return Result.retry();
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
