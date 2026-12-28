package app.expenses.tracker;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import androidx.browser.customtabs.CustomTabsCallback;
import app.expenses.tracker.Tracker.Answer;
import com.google.androidbrowserhelper.trusted.LauncherActivity;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/**
 * What the app's icon opens: the tracker's own page, full screen in the phone's browser. Before that it finds out whether the
 * tracker answers at all, because the computer that it runs on may be off.
 */
public final class OpenActivity extends LauncherActivity {
    private static final int LONGEST_LOOK_MS = 2_500;
    private static final int LOOK_AGAIN_MS = 5_000;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler clock = new Handler(Looper.getMainLooper());
    private String address;
    private Screen screen; // null as long as there is nothing to say
    private boolean isVisible;
    private boolean isOpen;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (isFinishing()) return; // the tracker is open already
        address = Tracker.address(this);
        if (address == null) askForAddress();
    }

    @Override
    protected void onStart() {
        super.onStart();
        isVisible = true;
        if (address == null || isFinishing()) return;
        look();
        if (screen == null) clock.postDelayed(this::open, LONGEST_LOOK_MS); // a slow answer is one too
    }

    @Override
    protected void onStop() {
        super.onStop();
        isVisible = false;
        clock.removeCallbacksAndMessages(null);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        worker.shutdownNow();
    }

    /** Opens the tracker once it answers. */
    private void look() {
        ask(address, (answer) -> {
            if (!isVisible) return; // it looks again when somebody comes back
            if (answer != Answer.NOTHING) {
                open();
                return;
            }
            showAway();
            clock.removeCallbacksAndMessages(null);
            clock.postDelayed(this::look, LOOK_AGAIN_MS);
        });
    }

    private void ask(String where, Consumer<Answer> then) {
        worker.execute(() -> {
            Answer answer = Tracker.ask(where);
            runOnUiThread(() -> { if (!isDestroyed()) then.accept(answer); });
        });
    }

    private void open() {
        clock.removeCallbacksAndMessages(null);
        if (isOpen || !isVisible || isFinishing()) return;
        isOpen = true;
        launchTwa();
    }

    // What there is to say

    private void askForAddress() {
        address = null;
        clock.removeCallbacksAndMessages(null);
        screen = new Screen(this, R.string.where_title, R.string.where_text);
        screen.askFor(this::connect);
        screen.offer(R.string.open, this::connect);
        screen.offerAlso(R.string.paste, this::paste);
    }

    private void paste() {
        ClipData copied = getSystemService(ClipboardManager.class).getPrimaryClip();
        if (copied == null || copied.getItemCount() == 0) return;
        screen.field.setText(copied.getItemAt(0).coerceToText(this));
        connect();
    }

    private void connect() {
        String typed = Tracker.tidy(screen.field.getText().toString());
        if (typed == null) {
            screen.complain(R.string.not_an_address);
            return;
        }
        screen.beBusy(true);
        ask(typed, (answer) -> {
            screen.beBusy(false);
            if (answer != Answer.YES) {
                screen.complain(answer == Answer.NO ? R.string.not_a_tracker : R.string.no_answer);
                return;
            }
            Tracker.remember(this, typed);
            address = typed;
            open();
        });
    }

    private void showAway() {
        if (screen != null) return;
        screen = new Screen(this, R.string.away_title, R.string.away_text);
        screen.beBusy(true);
        if (!Tracker.isBuiltIn(this)) screen.offerAlso(R.string.another_address, this::askForAddress);
    }

    // How the page is opened

    @Override
    protected boolean shouldLaunchImmediately() {
        return false;
    }

    /** What a link or a notification leads to, or else the first page. The page is told the version, to offer a newer one. */
    @Override
    protected Uri getLaunchingUrl() {
        Uri home = Uri.parse(address + "/");
        Uri asked = getIntent().getData();
        boolean isInside = asked != null && address.equals(asked.getScheme() + "://" + asked.getEncodedAuthority());
        return (isInside ? asked : home).buildUpon().appendQueryParameter("app", BuildConfig.VERSION_NAME).build();
    }

    /** The usual one makes the app crash if the browser does not like something about the page. */
    @Override
    protected CustomTabsCallback getCustomTabsCallback() {
        return new CustomTabsCallback();
    }
}
