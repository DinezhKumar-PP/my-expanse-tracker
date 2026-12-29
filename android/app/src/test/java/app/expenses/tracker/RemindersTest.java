package app.expenses.tracker;

import static org.junit.Assert.assertEquals;

import java.time.LocalDateTime;
import org.junit.Test;

public class RemindersTest {
    private static void asks(String next, String now, boolean hasAsked) {
        assertEquals(LocalDateTime.parse(next), Reminders.next(LocalDateTime.parse(now), hasAsked));
    }

    @Test
    public void asksOnceInTheMorning() {
        asks("2026-12-29T09:05", "2026-12-29T06:30", false);
        asks("2026-12-30T09:05", "2026-12-29T09:06", true);
        asks("2027-01-01T09:05", "2026-12-31T23:59", true);
    }

    @Test
    public void asksAgainUntilTheEveningIfThereIsNoAnswer() {
        asks("2026-12-29T10:05", "2026-12-29T09:05", false);
        asks("2026-12-29T20:59", "2026-12-29T19:59", false);
        asks("2026-12-30T09:05", "2026-12-29T20:00", false);
        asks("2026-12-30T09:05", "2026-12-29T23:30", false);
    }
}
