package com.example.expensetracker.reminder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.example.expensetracker.expense.MonthlyExpenseService.OpenPayment;
import com.example.expensetracker.reminder.ReminderService.Message;

/**
 * A message in words, for the Android app, which shows it at once. A browser finds the same words by itself
 * (frontend/public/sw.js), because it may show a message on the day after it was sent.
 *
 * @param topic a note takes the place of the one before it about the same topic
 * @param path what it opens
 */
record Note(String topic, String title, String text, String path) {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH);

    static Note of(Message message, LocalDate today) {
        List<OpenPayment> payments = message.payments();
        List<String> lines = payments.stream().map(payment -> due(payment, today) + ", " + money(payment.amount())).toList();
        if (message.welcome()) {
            return new Note("welcome", "Reminders are on", lines.isEmpty()
                ? "One comes three days before a payment is due, and again on the day."
                : "Next: " + lines.getFirst(), "/");
        }
        String topic = "profile " + (message.profile() == null ? "" : message.profile());
        String where = message.profile() == null ? "" : message.name() + ": ";
        if (message.count() == 1) {
            OpenPayment only = payments.getFirst();
            return new Note(topic, where + due(only, today), money(only.amount()), path(message, only.id()));
        }
        int more = message.count() - lines.size();
        String text = Stream.concat(lines.stream(), more > 0 ? Stream.of("and " + more + " more") : Stream.empty())
            .collect(Collectors.joining("\n"));
        String title = where + message.count() + " payments, " + money(message.total()) + " in all";
        return new Note(topic, title, text, path(message, null));
    }

    /** "House rent is due today", or "is due on 1 Jan", or "was due on 25 Dec" */
    private static String due(OpenPayment payment, LocalDate today) {
        LocalDate day = payment.dueOn();
        String when = day.equals(today) ? "today" : day.equals(today.plusDays(1)) ? "tomorrow" : "on " + DAY.format(day);
        return payment.title() + (day.isBefore(today) ? " was" : " is") + " due " + when;
    }

    /** ₹1,24,000 or ₹1,240.50 */
    private static String money(BigDecimal amount) {
        boolean isWhole = amount.stripTrailingZeros().scale() <= 0;
        String digits = amount.setScale(isWhole ? 0 : 2).toPlainString();
        return "₹" + digits.replaceAll("(?<=\\d)(?=(\\d\\d)+\\d(\\.|$))", ",");
    }

    /** The month where the first payment waits, and the payment itself if there is only one. */
    private static String path(Message message, Long payment) {
        YearMonth month = YearMonth.from(message.payments().getFirst().dueOn());
        return "/?profile=" + (message.profile() == null ? "" : message.profile()) + "&month=" + month
            + "&payment=" + (payment == null ? "" : payment) + "#overview";
    }
}
