package com.example.expensetracker.reminder;

import java.time.LocalDate;
import java.util.List;

import com.example.expensetracker.reminder.ReminderService.News;
import com.example.expensetracker.user.LoggedInUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.format.annotation.DateTimeFormat.ISO;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Turns reminders on and off, for each device on its own. */
@RestController
@RequestMapping("/api/reminders")
class ReminderController {

    /** What a browser says about itself once its push service has taken it on. The names are its own. */
    record Subscription(
        @NotNull @Size(max = 2000)
        String endpoint,

        @NotNull @Valid
        Keys keys) {
    }

    record Keys(
        @NotNull @Pattern(regexp = "[A-Za-z0-9_-]{87}")
        String p256dh,

        @NotNull @Pattern(regexp = "[A-Za-z0-9_-]{22}")
        String auth) {
    }

    /**
     * @param key whose messages a browser has to accept, for signing up at its push service
     * @param devices the public keys of the ones that are on
     */
    record RemindersResponse(String key, List<String> devices) {
    }

    private final ReminderService reminders;
    private final PushKey key;

    ReminderController(ReminderService reminders, PushKey key) {
        this.reminders = reminders;
        this.key = key;
    }

    @GetMapping
    RemindersResponse mine(@AuthenticationPrincipal LoggedInUser user) {
        return new RemindersResponse(key.forBrowsers(), reminders.devicesOf(user.getId()));
    }

    /** For the Android app. Without a day it gets only the first message, that reminders are on. */
    @GetMapping("/news")
    News news(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate since,
            @AuthenticationPrincipal LoggedInUser user) {
        return reminders.newsFor(user.getId(), since);
    }

    @PutMapping("/devices")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void turnOn(@Valid @RequestBody Subscription device, @AuthenticationPrincipal LoggedInUser user) {
        reminders.turnOn(user.getId(), device.endpoint(), device.keys().p256dh(), device.keys().auth());
    }

    @DeleteMapping("/devices/{publicKey}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void turnOff(@PathVariable String publicKey, @AuthenticationPrincipal LoggedInUser user) {
        reminders.turnOff(user.getId(), publicKey);
    }
}
