package com.example.expensetracker.reminder;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.IntStream;

import com.example.expensetracker.ApiErrors;
import com.example.expensetracker.expense.MonthlyExpenseService;
import com.example.expensetracker.expense.MonthlyExpenseService.OpenPayment;
import com.example.expensetracker.profile.ProfileService;
import com.example.expensetracker.reminder.WebPush.Answer;
import com.example.expensetracker.user.PasswordChanged;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.context.event.EventListener;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Sends notifications about monthly expenses that are not paid yet: three days before the day they are due, on that day, and once
 * more on the day after. Each lists everything else as well that is due by then, because on the phone it takes the place of the
 * one before it.
 */
@Service
public class ReminderService {

    private static final int DAYS_BEFORE = 3;
    private static final int[] REMINDERS = { -DAYS_BEFORE, 0, 1 }; // in days after it is due
    private static final int MOST_DEVICES = 10; // of one person
    private static final int MOST_PAYMENTS = 5; // that one message names. There is no room for much more.
    private static final int MONTHS_BACK = 6; // for the Android app, if it could not ask any sooner

    /**
     * What a device gets. It finds the words itself (frontend/public/sw.js), because only it knows whether something is due
     * "today" or "tomorrow" by the time it shows the message.
     *
     * @param welcome whether it only says that reminders are on, with the next payment as an example
     * @param profile the id of a joint profile, or null for one's own
     * @param name that of the joint profile
     * @param payments the first ones of them, if there are many
     * @param count how many there are in all
     */
    record Message(boolean welcome, Long profile, String name, List<OpenPayment> payments, int count, BigDecimal total) {
    }

    /** @param day the one to ask from the next time */
    record News(LocalDate day, List<Note> notes) {
    }

    private final DeviceRepository devices;
    private final WebPush push;
    private final ProfileService profiles;
    private final MonthlyExpenseService monthlyExpenses;
    private final JsonMapper json;
    private final Clock clock;

    ReminderService(DeviceRepository devices, WebPush push, ProfileService profiles, MonthlyExpenseService monthlyExpenses,
            JsonMapper json, Clock clock) {
        this.devices = devices;
        this.push = push;
        this.profiles = profiles;
        this.monthlyExpenses = monthlyExpenses;
        this.json = json;
        this.clock = clock;
    }

    /** The public keys of the devices that are on. */
    List<String> devicesOf(Long userId) {
        return devices.findByUserIdOrderByIdDesc(userId).stream().map(Device::getPublicKey).toList();
    }

    /**
     * Turns reminders on for a device, if a first message gets through to it. If it was someone else's, who used the same browser,
     * it is not any more.
     */
    void turnOn(Long userId, String address, String publicKey, String secret) {
        if (devices.existsByUserIdAndPublicKey(userId, publicKey)) {
            return;
        }
        LocalDate today = LocalDate.now(clock);
        Device device = new Device(userId, address, publicKey, secret, today);
        Answer answer = send(welcome(userId, today), device);
        if (answer == Answer.SILENT) {
            throw ApiErrors.forField(HttpStatus.SERVICE_UNAVAILABLE, "form",
                "The notification service of this browser does not answer. Try again in a moment.");
        }
        if (answer != Answer.ACCEPTED) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "form", "The notification service of this browser refused. Try another browser.");
        }
        devices.deleteByPublicKey(publicKey);
        try {
            devices.save(device);
        }
        catch (DataIntegrityViolationException e) {
            return; // two tabs of the browser did this at the same moment
        }
        devices.deleteAll(devices.findByUserIdOrderByIdDesc(userId).stream().skip(MOST_DEVICES).toList());
    }

    void turnOff(Long userId, String publicKey) {
        devices.deleteByUserIdAndPublicKey(userId, publicKey);
    }

    /** Someone who knew the old password may have turned them on for a device of their own. */
    @EventListener
    void lockOut(PasswordChanged change) {
        devices.deleteByUserIdAndPublicKeyNot(change.userId(), change.device() == null ? "" : change.device());
    }

    /**
     * What the Android app shows. No push service reaches it, so it asks once a day.
     *
     * @param last the last day whose reminders it has, or null right after someone has turned them on
     */
    News newsFor(Long userId, LocalDate last) {
        LocalDate today = LocalDate.now(clock);
        LocalDate longAgo = today.minusMonths(MONTHS_BACK);
        List<Message> messages = last == null
            ? List.of(welcome(userId, today))
            : messagesFor(userId, last.isBefore(longAgo) ? longAgo : last, today);
        return new News(today, messages.stream().map(message -> Note.of(message, today)).toList());
    }

    /** Whoever gets nothing now, because this computer is off or the push service does not answer, gets it the next time. */
    @Scheduled(cron = "${app.push.schedule}")
    public void remind() {
        LocalDate today = LocalDate.now(clock);
        for (Device device : devices.findByRemindedOnBefore(today)) {
            Answer answer = messagesFor(device.getUserId(), device.getRemindedOn(), today).stream()
                .map(message -> send(message, device))
                .filter(one -> one == Answer.GONE || one == Answer.SILENT) // the rest would fare no better
                .findFirst().orElse(Answer.ACCEPTED);
            if (answer == Answer.GONE) {
                devices.deleteById(device.getId());
            }
            else if (answer != Answer.SILENT) {
                devices.setRemindedOn(device.getId(), today);
            }
        }
    }

    /** One for each profile where a payment has reached a day for reminders since the last time. */
    private List<Message> messagesFor(Long userId, LocalDate last, LocalDate today) {
        List<Message> messages = new ArrayList<>();
        profiles.openTo(userId).forEach((profile, name) -> {
            List<OpenPayment> payments = monthlyExpenses.openPayments(profile, last, today.plusDays(DAYS_BEFORE));
            boolean isTime = payments.stream()
                .flatMap(payment -> IntStream.of(REMINDERS).mapToObj(payment.dueOn()::plusDays))
                .anyMatch(day -> day.isAfter(last) && !day.isAfter(today));
            if (isTime) {
                BigDecimal total = payments.stream().map(OpenPayment::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
                messages.add(new Message(false, name.isEmpty() ? null : profile.id(), name,
                    payments.stream().limit(MOST_PAYMENTS).toList(), payments.size(), total));
            }
        });
        return messages;
    }

    /** The first one, with the next payment as an example. */
    private Message welcome(Long userId, LocalDate today) {
        List<OpenPayment> next = profiles.openTo(userId).keySet().stream()
            .flatMap(profile -> monthlyExpenses.openPayments(profile, today, today.plusMonths(1)).stream())
            .min(Comparator.comparing(OpenPayment::dueOn)).stream().toList();
        return new Message(true, null, null, next, 0, BigDecimal.ZERO);
    }

    private Answer send(Message message, Device device) {
        String topic = message.welcome() ? "welcome" : "profile-" + message.profile();
        return push.send(json.writeValueAsBytes(message), topic, device);
    }
}
