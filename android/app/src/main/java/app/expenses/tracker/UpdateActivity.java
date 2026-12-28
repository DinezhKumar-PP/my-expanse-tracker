package app.expenses.tracker;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.HttpURLConnection;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Fetches the newest version of this app from the tracker and hands it to Android, which asks before it installs anything, and
 * refuses what is not signed with the key of this app. The tracker's page opens this with a link: expense-tracker://update
 */
public final class UpdateActivity extends Activity {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Screen screen;
    private File update; // once it is here
    private boolean isInFront;
    private boolean isWithAndroid;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        begin();
    }

    @Override
    protected void onResume() {
        super.onResume();
        isInFront = true;
        if (isWithAndroid) finish(); // somebody said no to Android
        else if (update != null) install();
    }

    @Override
    protected void onPause() {
        super.onPause();
        isInFront = false;
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        worker.shutdownNow();
    }

    private void begin() {
        screen = new Screen(this, R.string.update_title, R.string.update_text);
        screen.ring.fillTo(0);
        worker.execute(() -> {
            try {
                File file = fetch(Tracker.address(this));
                runOnUiThread(() -> {
                    update = file;
                    if (file == null) end(R.string.newest_title, R.string.newest_text);
                    else if (isInFront) install();
                });
            } catch (IOException | JSONException | GeneralSecurityException e) {
                runOnUiThread(() -> {
                    end(R.string.failed_title, R.string.failed_text);
                    screen.offer(R.string.try_again, this::begin);
                });
            }
        });
    }

    private void end(int title, int text) {
        screen = new Screen(this, title, text);
        screen.offerAlso(R.string.back, this::finish);
    }

    /** The newest version, or null if this is it. */
    private File fetch(String address) throws IOException, JSONException, GeneralSecurityException {
        if (address == null) return null;
        HttpURLConnection question = Tracker.connect(address + "/app/latest.json");
        JSONObject newest;
        try {
            newest = new JSONObject(Tracker.read(question));
        } finally {
            question.disconnect();
        }
        if (newest.getInt("versionCode") <= BuildConfig.VERSION_CODE) return null;

        File folder = new File(getCacheDir(), "updates");
        File[] old = folder.listFiles();
        if (old != null) for (File file : old) file.delete();
        folder.mkdirs();
        File file = new File(folder, "update.apk");
        HttpURLConnection connection = Tracker.connect(address + "/app/" + Uri.encode(newest.getString("file")));
        try {
            String sum = save(connection, file, newest.getLong("size"));
            if (!sum.equals(newest.getString("sha256"))) throw new IOException("This is not the file that was promised");
        } finally {
            connection.disconnect();
        }
        return file;
    }

    /** Saves what comes, and fills the ring meanwhile. Returns the SHA-256 of it. */
    private String save(HttpURLConnection connection, File file, long size) throws IOException, GeneralSecurityException {
        MessageDigest sum = MessageDigest.getInstance("SHA-256");
        try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(file)) {
            byte[] part = new byte[64 * 1024];
            long done = 0;
            for (int length; (length = in.read(part)) != -1; ) {
                out.write(part, 0, length);
                sum.update(part, 0, length);
                done += length;
                float share = Math.min(1, (float) done / size);
                runOnUiThread(() -> screen.ring.fillTo(share));
            }
        }
        return String.format(Locale.ROOT, "%064x", new BigInteger(1, sum.digest()));
    }

    private void install() {
        isWithAndroid = true;
        Uri uri = FileProvider.getUriForFile(this, BuildConfig.APPLICATION_ID + ".files", update);
        startActivity(new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    }
}
