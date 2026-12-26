package com.example.expensetracker.reminder;

import java.time.LocalDate;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** A browser on a phone or a computer that shows someone's reminders as notifications. */
@Entity
@Table(name = "reminder_devices")
class Device {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String address; // at its push service
    private String publicKey;
    private String secret;
    private LocalDate remindedOn;

    protected Device() {
        // for JPA
    }

    /** @param remindedOn the last day whose reminders it does not need any more */
    Device(Long userId, String address, String publicKey, String secret, LocalDate remindedOn) {
        this.userId = userId;
        this.address = address;
        this.publicKey = publicKey;
        this.secret = secret;
        this.remindedOn = remindedOn;
    }

    Long getId() {
        return id;
    }

    Long getUserId() {
        return userId;
    }

    String getAddress() {
        return address;
    }

    String getPublicKey() {
        return publicKey;
    }

    String getSecret() {
        return secret;
    }

    LocalDate getRemindedOn() {
        return remindedOn;
    }
}
