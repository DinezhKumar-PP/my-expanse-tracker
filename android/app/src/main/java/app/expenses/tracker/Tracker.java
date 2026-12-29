package app.expenses.tracker;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** The tracker that this app opens: where it is, and what the app asks it. */
final class Tracker {
    /** YES: a tracker that knows this app. NO: something else answers there. NOTHING: nobody does. */
    enum Answer { YES, NO, NOTHING }

    private static final int PATIENCE_MS = 8_000;
    private static final int LONGEST_TEXT = 100_000;

    private Tracker() {}

    /** Whether the address is built in. An app that comes from a tracker's own page belongs to that tracker. */
    static boolean isBuiltIn(Context context) {
        return !context.getString(R.string.host).isEmpty();
    }

    /** Such as https://money.example.com, or null as long as nobody has said where the tracker is. */
    static String address(Context context) {
        if (isBuiltIn(context)) return "https://" + context.getString(R.string.host);
        return settings(context).getString("address", null);
    }

    static void remember(Context context, String address) {
        settings(context).edit().putString("address", address).apply();
    }

    private static SharedPreferences settings(Context context) {
        return context.getSharedPreferences("tracker", Context.MODE_PRIVATE);
    }

    /** What was typed or pasted, as an address: money.example.com/#ledger is https://money.example.com. Null if it is none. */
    static String tidy(String typed) {
        String text = typed.trim();
        if (!text.contains("://")) text = "https://" + text;
        try {
            URI uri = new URI(text);
            String host = uri.getHost();
            if (host == null || !host.contains(".")) return null;
            if (!uri.getScheme().toLowerCase(Locale.ROOT).startsWith("http")) return null;
            return "https://" + host.toLowerCase(Locale.ROOT) + (uri.getPort() == -1 ? "" : ":" + uri.getPort());
        } catch (URISyntaxException e) {
            return null;
        }
    }

    /** Whether there is a tracker at this address. It has a list of the apps that may show it, and this one has to be on it. */
    static Answer ask(String address) {
        try {
            HttpURLConnection connection = connect(address + "/.well-known/assetlinks.json");
            try {
                int status = connection.getResponseCode();
                // Cloudflare may let nobody but a browser in, and the page opens in what is one to it
                if ("challenge".equals(connection.getHeaderField("cf-mitigated"))) return Answer.YES;
                if (status >= 500) return Answer.NOTHING; // from somebody on the way, because the computer is off
                return status == 200 && read(connection).contains(BuildConfig.APPLICATION_ID) ? Answer.YES : Answer.NO;
            } finally {
                connection.disconnect();
            }
        } catch (IOException e) {
            return Answer.NOTHING;
        }
    }

    static HttpURLConnection connect(String url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(PATIENCE_MS);
        connection.setReadTimeout(PATIENCE_MS);
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setRequestProperty("User-Agent", "ExpenseTracker/" + BuildConfig.VERSION_NAME + " (Android)");
        return connection;
    }

    static String read(HttpURLConnection connection) throws IOException {
        ByteArrayOutputStream text = new ByteArrayOutputStream();
        try (InputStream in = connection.getInputStream()) {
            byte[] part = new byte[8192];
            for (int length; text.size() < LONGEST_TEXT && (length = in.read(part)) != -1; ) text.write(part, 0, length);
        }
        return new String(text.toByteArray(), StandardCharsets.UTF_8);
    }
}
