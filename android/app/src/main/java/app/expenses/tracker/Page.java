package app.expenses.tracker;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Insets;
import android.graphics.Paint;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.annotation.RequiresApi;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.Collections;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The tracker's page in a window of this app, without a browser. What a browser would keep for the page, such as the login, the app
 * keeps by itself. Only the tracker opens in here. Links to anywhere else open in the phone's browser.
 */
@SuppressLint("ViewConstructor") // it is in no layout file
final class Page extends FrameLayout {
    /** Whoever has the page on the screen. */
    interface Owner {
        /** The tracker doesn't answer. */
        void onAway();

        /** Android has ended the page, because of a fault or for its memory. This one is of no use any more. */
        void onGone(boolean isFault);

        /** The page wants something from the app: see frontend/src/android/channel.js. */
        void onWish(String wish);
    }

    private static final int PATIENCE_MS = 20_000;
    private static final int SILENCE_MS = 2_500;
    private static final int TURN_AFTER_MS = 700;
    private static final int FADE_MS = 300;
    private static final int RING_DP = 96;
    private static final int OLDEST_VIEWER = 114; // in an older Chrome, nothing would open the page's menus and its calendar
    /** What the Escape key closes: forms, menus, the calendar and lists. Older phones don't know all of these names. */
    private static final String IS_SOMETHING_OPEN = "['dialog[open]', '[popover=auto]:popover-open', 'select:open'].some((one) => {"
        + " try { return document.querySelector(one) !== null } catch { return false } })";

    private final String address;
    private final Owner owner;
    private final RingView ring;
    private final WebView web;
    private final Paint sky = new Paint();
    private final Runnable fail = this::fail;
    private final Runnable turn = this::turnRing;
    private JavaScriptReplyProxy channel; // to the page, once it has said something
    private Uri place;
    private boolean isUp; // there is something to see
    private boolean hasFailed;
    private boolean isOver;

    Page(Activity activity, String address, Owner owner) {
        super(activity);
        this.address = address;
        this.owner = owner;
        setBackgroundColor(activity.getColor(R.color.night));
        sky.setColor(activity.getColor(R.color.night));

        ring = new RingView(activity, null); // exactly where the one is that Android shows while an app starts
        int size = Math.round(RING_DP * getResources().getDisplayMetrics().density);
        addView(ring, new LayoutParams(size, size, Gravity.CENTER));
        web = new WebView(activity);
        web.setAlpha(0);
        web.setBackgroundColor(activity.getColor(R.color.night));
        web.setWebViewClient(new Client());
        web.setVerticalScrollBarEnabled(false); // it would light up whenever the page changes its height, also under a dialog
        web.setHorizontalScrollBarEnabled(false);
        addView(web);
        prepare(web.getSettings());
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "expenseTracker", Collections.singleton(address),
                (view, message, origin, isMainFrame, reply) -> {
                    channel = reply;
                    show();
                    owner.onWish(message.getData());
                });
        }
        if (Build.VERSION.SDK_INT >= 30) setOnApplyWindowInsetsListener((view, insets) -> stayClear(insets));
        postDelayed(turn, TURN_AFTER_MS);
        postDelayed(fail, PATIENCE_MS);
    }

    @SuppressLint("SetJavaScriptEnabled") // nothing but the tracker's own page runs in here
    private static void prepare(WebSettings settings) {
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        // As in a browser: the page chooses the size of its text, and two fingers make everything larger
        settings.setTextZoom(100);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
    }

    /** Keeps the page clear of the bars at the top and the bottom, and of the keyboard. Before Android 11 the window does that. */
    @RequiresApi(30)
    private WindowInsets stayClear(WindowInsets insets) {
        int covered = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
        Insets edges = insets.getInsets(covered);
        LayoutParams room = (LayoutParams) web.getLayoutParams();
        room.setMargins(edges.left, edges.top, edges.right, edges.bottom);
        web.setLayoutParams(room);
        return new WindowInsets.Builder(insets).setInsets(covered, Insets.NONE).build(); // or the page would do it once more
    }

    /** Whether the part of Android that shows pages is too old for this one. Only Google's is numbered like Chrome. */
    static boolean isTooOld(String packageName, String version) {
        boolean isChrome = packageName.contains("android.webview") || packageName.equals("com.android.chrome");
        Matcher number = Pattern.compile("^(\\d+)\\.").matcher(version == null ? "" : version);
        return isChrome && number.find() && Integer.parseInt(number.group(1)) < OLDEST_VIEWER;
    }

    /** Whether an address is one of the tracker's. */
    static boolean isAt(String address, Uri uri) {
        return uri != null && address.equals(uri.getScheme() + "://" + uri.getEncodedAuthority());
    }

    /** Opens the first page after the app was started. */
    void begin(Uri uri) {
        place = uri;
        // Some logins are only for as long as the app is open. A browser would forget them when it is closed, and so does this
        CookieManager.getInstance().removeSessionCookies((any) -> {
            if (!isOver) open(place);
        });
    }

    /** Opens one of the tracker's addresses. The page is told the version of the app, to offer a newer one. */
    void open(Uri uri) {
        place = uri;
        web.loadUrl(uri.buildUpon().appendQueryParameter("app", BuildConfig.VERSION_NAME).build().toString());
        web.requestFocus();
    }

    /** What is open, to open it again later. */
    Uri place() {
        return place;
    }

    /** Tells the page something. Whether there is one that listens. */
    boolean say(String words) {
        if (channel == null || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return false;
        channel.postMessage(words);
        return true;
    }

    /** The color of the sky on the page, which goes on behind the clock. */
    void setSky(int color) {
        sky.setColor(color);
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        canvas.drawRect(0, 0, getWidth(), web.getTop(), sky);
    }

    private void turnRing() {
        ring.turn(true);
    }

    private void show() {
        if (isUp || hasFailed) return;
        isUp = true;
        stopWaiting();
        web.animate().alpha(1).setDuration(FADE_MS).withEndAction(() -> removeView(ring));
    }

    private void fail() {
        if (hasFailed) return;
        hasFailed = true;
        stopWaiting();
        owner.onAway();
    }

    private void stopWaiting() {
        removeCallbacks(turn);
        removeCallbacks(fail);
    }

    /** What the Back button does: it closes what is open on the page, or goes to the view before. If there is none, it leaves. */
    void goBack(Runnable leave) {
        web.evaluateJavascript(IS_SOMETHING_OPEN, (answer) -> {
            if ("true".equals(answer)) {
                web.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ESCAPE));
                web.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ESCAPE));
            } else if (web.canGoBack()) {
                web.goBack();
            } else {
                leave.run();
            }
        });
    }

    void rest() {
        web.onPause();
    }

    void goOn() {
        web.onResume();
    }

    void end() {
        isOver = true;
        stopWaiting();
        removeAllViews();
        web.destroy();
    }

    /** In the browser, even if there is an app for that address, because it may not have the page that is meant. */
    private void openOutside(Uri uri) {
        if (!"https".equals(uri.getScheme()) && !"http".equals(uri.getScheme())) return;
        Intent open = new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE);
        open.setSelector(new Intent(Intent.ACTION_VIEW, Uri.fromParts("http", "", null)).addCategory(Intent.CATEGORY_BROWSABLE));
        try {
            getContext().startActivity(open);
        } catch (ActivityNotFoundException e) {
            // this phone has none
        }
    }

    private final class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isAt(address, uri)) return false;
            if (uri.toString().startsWith("intent://update")) owner.onWish("update");
            else openOutside(uri);
            return true;
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            Uri uri = Uri.parse(url);
            if (isAt(address, uri) && uri.getQueryParameter("app") == null) place = uri; // with it, that is what open() has made
        }

        /** The tracker's page says something as soon as there is something to see. Anything else that answers there does not. */
        @Override
        public void onPageFinished(WebView view, String url) {
            postDelayed(Page.this::show, SILENCE_MS);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (isNeeded(request)) fail();
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            // from somebody on the way, because the computer with the tracker is off
            if (isNeeded(request) && response.getStatusCode() >= 500) fail();
        }

        /** As in a Wi-Fi that wants a login of its own first. */
        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel();
            if (channel == null) post(fail);
        }

        /** The page itself and, until it has said something, the files that it is made of. */
        private boolean isNeeded(WebResourceRequest request) {
            String path = request.getUrl().getPath();
            return request.isForMainFrame() || (channel == null && path != null && path.startsWith("/assets/"));
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            hasFailed = true;
            owner.onGone(detail.didCrash());
            return true;
        }
    }
}
