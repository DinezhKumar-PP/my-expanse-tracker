package app.expenses.tracker;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.window.OnBackInvokedDispatcher;
import androidx.core.view.WindowInsetsControllerCompat;
import app.expenses.tracker.Tracker.Answer;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import java.util.function.Supplier;

/**
 * What the app's icon opens: the tracker's page, in a window of this app. If the tracker doesn't answer, because the computer that
 * it runs on may be off, it says so, and opens the page as soon as there is an answer.
 */
public final class OpenActivity extends Activity implements Page.Owner {
    private static final int LOOK_AGAIN_MS = 5_000;
    private static final float LIGHT = 0.3f; // on brighter colors than this, dark signs can be read better than white ones
    private static final String PLACE = "place";

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler clock = new Handler(Looper.getMainLooper());
    private final Runnable look = this::look;
    private String address; // null as long as nobody has said where the tracker is
    private Uri place; // what to open, or null as long as that is not possible
    private Page page; // null if there is a screen of the app instead, or nothing yet
    private Screen screen;
    private boolean isVisible;
    private boolean isFresh; // somebody has just started the app, and it was not Android that had ended it for its memory
    private boolean isAway; // the tracker doesn't answer, and this asks it again and again
    private boolean isBehind; // the part of Android that shows pages is too old for this one
    private boolean isBusy; // with turning reminders on or off
    private boolean isRefused; // Android shows no notifications of this app, and doesn't ask about it any more

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false); // Page and Screen keep clear of its edges
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        paintStatusBar(getColor(R.color.night));
        address = Tracker.address(this);
        String placeBefore = state == null ? null : state.getString(PLACE);
        PackageInfo viewer = WebView.getCurrentWebViewPackage(); // the part of Android that shows pages
        if (viewer == null) {
            screen = new Screen(this, R.string.no_page_title, R.string.no_page_text);
            screen.offer(R.string.open_again, this::recreate);
        } else if (address == null) {
            askForAddress();
        } else if (placeBefore != null) {
            place = Uri.parse(placeBefore);
        } else {
            begin(getIntent().getData());
            if (Page.isTooOld(viewer.packageName, viewer.versionName)) offerNewViewer(viewer.packageName);
        }
    }

    /** Opens what a link or a notification leads to, or else the first page. */
    private void begin(Uri asked) {
        if (isUpdate(asked)) startActivity(new Intent(this, UpdateActivity.class));
        place = Page.isAt(address, asked) && !isUpdate(asked) ? asked : home();
        isFresh = true;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri uri = intent.getData();
        if (address == null || !Page.isAt(address, uri) || uri.equals(home())) return; // it only comes to the front
        boolean isReminder = uri.getQueryParameter("month") != null;
        if (isUpdate(uri)) startActivity(new Intent(this, UpdateActivity.class));
        else if (page == null) place = uri;
        else if (!isReminder || !page.say("?" + uri.getEncodedQuery())) page.open(uri);
    }

    @Override
    protected void onStart() {
        super.onStart();
        isVisible = true;
        if (page != null) page.goOn();
        else if (isAway) look();
        else if (isBehind && !isStillBehind()) open();
        else openIfVisible();
    }

    @Override
    protected void onResume() {
        super.onResume();
        Reminders.clear(this);
        if (!isBusy) say(state()); // somebody may have been in Android's settings
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (page != null) CookieManager.getInstance().flush(); // because Android may end the app from now on
    }

    @Override
    protected void onStop() {
        super.onStop();
        isVisible = false;
        clock.removeCallbacks(look);
        if (page != null) page.rest();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        Uri now = page == null ? place : page.place();
        if (now != null) state.putString(PLACE, now.toString());
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        worker.shutdownNow();
        if (page != null) page.end();
    }

    // The page

    private Uri home() {
        return Uri.parse(address + "/");
    }

    /** Whether an address is one of the app itself, as in the link to a new version. */
    private boolean isUpdate(Uri uri) {
        return Page.isAt(address, uri) && uri.getPath() != null && uri.getPath().startsWith("/app/");
    }

    private void openIfVisible() {
        if (isVisible && place != null && page == null && screen == null) open();
    }

    private void open() {
        clock.removeCallbacks(look);
        isAway = false;
        isBehind = false;
        screen = null;
        page = new Page(this, address, this);
        setContentView(page);
        if (isFresh) page.begin(place);
        else page.open(place);
        isFresh = false;
    }

    private void offerNewViewer(String packageName) {
        isBehind = true;
        screen = new Screen(this, R.string.old_page_title, R.string.old_page_text);
        screen.offer(R.string.open_store, () -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + packageName)));
            } catch (ActivityNotFoundException e) {
                screen.complain(R.string.failed_title); // a phone without a store
            }
        });
        screen.offerAlso(R.string.open_anyway, this::open);
    }

    private static boolean isStillBehind() {
        PackageInfo viewer = WebView.getCurrentWebViewPackage(); // none while it is being replaced
        return viewer == null || Page.isTooOld(viewer.packageName, viewer.versionName);
    }

    private void leavePage() {
        Page old = page;
        page = null;
        place = old.place();
        clock.post(old::end); // not at once, because it may be the page itself that asks for this
        paintStatusBar(getColor(R.color.night));
    }

    @Override
    public void onAway() {
        leavePage();
        isAway = true;
        screen = new Screen(this, R.string.away_title, R.string.away_text);
        screen.beBusy(true);
        if (!Tracker.isBuiltIn(this)) screen.offerAlso(R.string.another_address, this::askForAddress);
        if (isVisible) clock.postDelayed(look, LOOK_AGAIN_MS);
    }

    @Override
    public void onGone(boolean isFault) {
        leavePage();
        if (!isFault) {
            openIfVisible(); // or else when somebody comes back
            return;
        }
        screen = new Screen(this, R.string.stopped_title, R.string.stopped_text);
        screen.offer(R.string.open_again, this::open);
    }

    /** Opens the page again once the tracker answers. */
    private void look() {
        ask(address, (answer) -> {
            if (!isVisible || !isAway) return;
            if (answer == Answer.NOTHING) clock.postDelayed(look, LOOK_AGAIN_MS);
            else open();
        });
    }

    private void ask(String where, Consumer<Answer> then) {
        worker.execute(() -> {
            Answer answer = Tracker.ask(where);
            runOnUiThread(() -> { if (!isDestroyed()) then.accept(answer); });
        });
    }

    private void goBack() {
        if (page == null) moveTaskToBack(true);
        else page.goBack(() -> moveTaskToBack(true));
    }

    @Override
    @SuppressLint("GestureBackNavigation") // from Android 13 on it is the callback above, and this is not called any more
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    /** The color behind the clock, and signs on it that can be read. */
    private void paintStatusBar(int color) {
        if (page != null) page.setSky(color);
        getWindow().setStatusBarColor(Build.VERSION.SDK_INT >= 30 ? Color.TRANSPARENT : color);
        new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(Color.luminance(color) > LIGHT);
    }

    // What the page says, and what it hears

    @Override
    public void onWish(String wish) {
        if (wish.startsWith("sky ")) paintStatusBar(Color.parseColor(wish.substring(4)));
        // Somebody has just logged in, or out. That has to last, even if the app is ended in the next moment
        if (wish.equals("again") || wish.equals("off")) CookieManager.getInstance().flush();
        switch (wish) {
            case "update" -> startActivity(new Intent(this, UpdateActivity.class));
            case "settings" -> startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
            case "on" -> turnOnReminders(true);
            case "again" -> turnOnReminders(false);
            case "off" -> sayLater(() -> {
                Reminders.turnOff(this);
                return state();
            });
            default -> { }
        }
    }

    private void say(String words) {
        if (page != null) page.say(words);
    }

    private void sayLater(Supplier<String> work) {
        isBusy = true;
        worker.execute(() -> {
            String words = work.get();
            runOnUiThread(() -> {
                isBusy = false;
                if (!isDestroyed()) say(words);
            });
        });
    }

    /** How the reminders stand. */
    private String state() {
        boolean areOn = Reminders.areOn(this);
        // A new app is not allowed to show any since Android 13. That can be asked for, until somebody has said no for good
        boolean canAsk = Build.VERSION.SDK_INT >= 33 && !areOn && !isRefused;
        if (!Reminders.areAllowed(this) && !canAsk) return "blocked";
        return areOn ? "on" : "off";
    }

    private void turnOnReminders(boolean mayAsk) {
        if (Reminders.areAllowed(this)) {
            sayLater(() -> Reminders.turnOn(this) ? "on" : "failed");
        } else if (mayAsk && Build.VERSION.SDK_INT >= 33) { // before that nobody has to ask
            isBusy = true;
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
        } else {
            say(state());
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        isBusy = false;
        if (Reminders.areAllowed(this)) {
            turnOnReminders(false);
            return;
        }
        isRefused = !shouldShowRequestPermissionRationale(permissions.length == 0 ? "" : permissions[0]);
        say(isRefused ? "blocked" : "refused");
    }

    // An app without a built-in address

    private void askForAddress() {
        isAway = false;
        clock.removeCallbacks(look);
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
            place = home();
            open();
        });
    }
}
