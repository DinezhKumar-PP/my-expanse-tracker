package app.expenses.tracker;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PageTest {
    @Test
    public void knowsWhenThePartThatShowsPagesIsTooOld() {
        assertTrue(Page.isTooOld("com.google.android.webview", "113.0.5672.136"));
        assertTrue(Page.isTooOld("com.android.webview", "74.0.3729.185"));
        assertFalse(Page.isTooOld("com.google.android.webview", "114.0.5735.60"));
        assertFalse(Page.isTooOld("com.android.chrome", "143.0.7499.40"));
    }

    @Test
    public void doesNotJudgeWhatIsNumberedInItsOwnWay() {
        assertFalse(Page.isTooOld("com.huawei.webview", "14.0.0.331"));
        assertFalse(Page.isTooOld("com.google.android.webview", null));
        assertFalse(Page.isTooOld("com.google.android.webview", "unknown"));
    }
}
