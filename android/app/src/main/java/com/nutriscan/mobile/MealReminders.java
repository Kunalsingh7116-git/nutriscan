package com.nutriscan.mobile;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import java.util.Calendar;

public final class MealReminders extends BroadcastReceiver {
    private static final String CHANNEL = "meal-reminders";
    private static final String FIRE = "com.nutriscan.mobile.MEAL";
    private static final int BASE = 7100;
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    private static final int[] TIMES = { 900, 1330, 1730, 2100 };
    private static final String[] MESSAGES = {
        "Nashta ho gaya? 🥞 Snap your breakfast before the day gets busy!",
        "Lunch break! 🍛 Take a quick photo of your plate.",
        "Chai ke saath kuch chatpata? ☕ Log your evening snack!",
        "Dinner time! 🌙 Snap your last meal of the day."
    };

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE);
    }

    static boolean enabled(Context c) {
        return prefs(c).getBoolean("enabled", false);
    }

    static boolean allowed(Context c) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
            if (channel != null && channel.getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        return true;
    }

    static boolean exact(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    private static PendingIntent alarm(Context c, int slot) {
        Intent intent = new Intent(c, MealReminders.class).setAction(FIRE).putExtra("slot", slot);
        return PendingIntent.getBroadcast(c, BASE + slot, intent, FLAGS);
    }

    // Recompute local wall time each day, including daylight saving transitions.
    static void restore(Context c) {
        if (!enabled(c)) return;
        AlarmManager manager = c.getSystemService(AlarmManager.class);
        long now = System.currentTimeMillis();
        for (int i = 0; i < TIMES.length; i++) {
            Calendar next = Calendar.getInstance();
            next.setTimeInMillis(now);
            next.set(Calendar.HOUR_OF_DAY, TIMES[i] / 100);
            next.set(Calendar.MINUTE, TIMES[i] % 100);
            next.set(Calendar.SECOND, 0);
            next.set(Calendar.MILLISECOND, 0);
            if (next.getTimeInMillis() <= now) next.add(Calendar.DATE, 1);
            PendingIntent operation = alarm(c, i);
            if (exact(c)) {
                try {
                    manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), operation);
                    continue;
                } catch (SecurityException ignored) { /* Access changed while scheduling. */ }
            }
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), operation);
        }
    }

    static void setEnabled(Context c, boolean value) {
        prefs(c).edit().putBoolean("enabled", value).apply();
        if (value) {
            restore(c);
        } else {
            for (int i = 0; i < TIMES.length; i++) {
                c.getSystemService(AlarmManager.class).cancel(alarm(c, i));
                c.getSystemService(NotificationManager.class).cancel(BASE + i);
            }
            c.getSystemService(NotificationManager.class).cancel(BASE + TIMES.length);
        }
    }

    static void welcome(Context c) {
        show(c, TIMES.length, "NutriScan Reminders Active! 🔥",
            "Hum aapko breakfast, lunch, chai-snacks aur dinner par yaad dila denge!");
    }

    private static void show(Context c, int slot, String title, String body) {
        if (!allowed(c)) return;
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Meal reminders",
                NotificationManager.IMPORTANCE_HIGH));
        }
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), FLAGS);
        NotificationCompat.Builder notification = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_meal_notification).setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body)).setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH).setContentIntent(open);
        try { manager.notify(BASE + slot, notification.build()); }
        catch (SecurityException ignored) { /* Permission revoked by the OS. */ }
    }

    @Override public void onReceive(Context c, Intent intent) {
        if (!enabled(c)) return;
        int slot = intent.getIntExtra("slot", -1);
        if (FIRE.equals(intent.getAction()) && slot >= 0 && slot < TIMES.length) {
            show(c, slot, "NutriScan", MESSAGES[slot]);
        }
        restore(c);
    }
}
