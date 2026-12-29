package app.expenses.tracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.CookieManager;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Shows what has to be paid about now, as notifications of this app. No push service brings them, so the app asks the tracker by
 * itself: every day after 9 in the morning and, as long as there is no answer, again every hour until the evening. Android wakes
 * it up for that. A phone that lies around asleep has no network for its apps, so there it is when somebody takes it.
 */
final class Reminders {
    private static final LocalTime FIRST = LocalTime.of(9, 5);
    private static final LocalTime LAST = LocalTime.of(21, 0);
    private static final int JOB = 1;
    private static final String CHANNEL = "reminders";
    private static final String SINCE = "since"; // the last day whose reminders are here, by the tracker's calendar
    private static final String ASKED = "asked"; // the last day on which the tracker has answered, by this phone's

    private Reminders() {}

    /** Whether Android shows them. In its settings somebody can switch off all notifications of the app, or only this kind. */
    static boolean areAllowed(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        boolean isSilenced = channel != null && channel.getImportance() == NotificationManager.IMPORTANCE_NONE;
        return manager.areNotificationsEnabled() && !isSilenced;
    }

    static boolean areOn(Context context) {
        return settings(context).contains(SINCE);
    }

    /** Shows a first message. If that doesn't work, no other one would, and they stay off. Whether they are on. */
    static synchronized boolean turnOn(Context context) {
        try {
            if (!areOn(context)) ask(context);
        } catch (IOException | JSONException e) {
            return false;
        }
        // Also if they were on, because Android forgets it if somebody stops the app in its settings
        if (context.getSystemService(JobScheduler.class).getPendingJob(JOB) == null) plan(context);
        return areOn(context);
    }

    static synchronized void turnOff(Context context) {
        settings(context).edit().clear().apply();
        clear(context);
        plan(context);
    }

    /** Whoever opens the app sees there what has to be paid. */
    static void clear(Context context) {
        context.getSystemService(NotificationManager.class).cancelAll();
    }

    /** What happens every day, see ReminderJob. */
    static synchronized void wakeUp(Context context) {
        LocalTime now = LocalTime.now();
        boolean isTime = !now.isBefore(FIRST) && now.isBefore(LAST);
        try {
            if (isTime && areOn(context) && areAllowed(context) && !hasAsked(context)) ask(context);
        } catch (IOException | JSONException e) {
            // it asks again in an hour
        }
        plan(context);
    }

    private static boolean hasAsked(Context context) {
        return LocalDate.now().toString().equals(settings(context).getString(ASKED, null));
    }

    /** Tells Android when to wake the app up the next time. */
    private static void plan(Context context) {
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        if (!areOn(context)) {
            jobs.cancel(JOB);
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime next = next(now, hasAsked(context) || !areAllowed(context));
        jobs.schedule(new JobInfo.Builder(JOB, new ComponentName(context, ReminderJob.class))
            .setMinimumLatency(now.until(next, ChronoUnit.MILLIS))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true) // also if the phone is off in between
            .build());
    }

    /** When to ask the next time. */
    static LocalDateTime next(LocalDateTime now, boolean isDone) {
        LocalDateTime morning = now.toLocalDate().atTime(FIRST);
        LocalDateTime later = now.plusHours(1);
        if (isDone) return morning.plusDays(1);
        if (now.isBefore(morning)) return morning;
        return later.isBefore(now.toLocalDate().atTime(LAST)) ? later : morning.plusDays(1);
    }

    /** Asks the tracker for what is new, and shows it. If reminders were off, it is a message that they are on now. */
    private static void ask(Context context) throws IOException, JSONException {
        SharedPreferences settings = settings(context);
        String address = Tracker.address(context);
        String since = settings.getString(SINCE, null);
        String login = CookieManager.getInstance().getCookie(address);
        HttpURLConnection connection = Tracker.connect(address + "/api/reminders/news" + (since == null ? "" : "?since=" + since));
        try {
            connection.setRequestProperty("Cookie", login == null ? "" : login);
            int status = connection.getResponseCode();
            SharedPreferences.Editor answered = settings.edit().putString(ASKED, LocalDate.now().toString());
            if (status == HttpURLConnection.HTTP_OK) {
                JSONObject news = new JSONObject(Tracker.read(connection));
                JSONArray notes = news.getJSONArray("notes");
                for (int i = 0; i < notes.length(); i++) show(context, address, notes.getJSONObject(i));
                answered.putString(SINCE, news.getString("day"));
            } else if (status != HttpURLConnection.HTTP_UNAUTHORIZED) { // that one says that nobody is logged in, so there is nothing to show
                throw new IOException("Status " + status);
            }
            answered.apply();
        } finally {
            connection.disconnect();
        }
    }

    private static void show(Context context, String address, JSONObject note) throws JSONException {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(
            CHANNEL, context.getString(R.string.reminders), NotificationManager.IMPORTANCE_DEFAULT));
        Uri place = Uri.parse(address + note.getString("path"));
        Intent open = new Intent(Intent.ACTION_VIEW, place, context, OpenActivity.class);
        manager.notify(note.getString("topic"), 0, new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.notification)
            .setColor(context.getColor(R.color.ring_end))
            .setCategory(Notification.CATEGORY_REMINDER)
            .setContentTitle(note.getString("title"))
            .setContentText(note.getString("text"))
            .setStyle(new Notification.BigTextStyle().bigText(note.getString("text")))
            .setContentIntent(PendingIntent.getActivity(
                context, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .setAutoCancel(true)
            .build());
    }

    private static SharedPreferences settings(Context context) {
        return context.getSharedPreferences("reminders", Context.MODE_PRIVATE);
    }
}
