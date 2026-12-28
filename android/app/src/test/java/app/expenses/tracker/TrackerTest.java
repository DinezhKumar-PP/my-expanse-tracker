package app.expenses.tracker;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class TrackerTest {
    @Test
    public void takesAnAddressAsPeopleWriteIt() {
        assertEquals("https://money.example.com", Tracker.tidy("money.example.com"));
        assertEquals("https://money.example.com", Tracker.tidy("  https://Money.Example.com/ "));
        assertEquals("https://money.example.com", Tracker.tidy("http://money.example.com/?month=2026-12#ledger"));
        assertEquals("https://money.example.com:8443", Tracker.tidy("money.example.com:8443/"));
    }

    @Test
    public void refusesWhatIsNoAddress() {
        assertNull(Tracker.tidy(""));
        assertNull(Tracker.tidy("my tracker"));
        assertNull(Tracker.tidy("tracker"));
        assertNull(Tracker.tidy("ftp://money.example.com"));
        assertNull(Tracker.tidy("https://"));
    }
}
