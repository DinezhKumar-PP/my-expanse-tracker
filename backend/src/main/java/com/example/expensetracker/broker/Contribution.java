package com.example.expensetracker.broker;

import java.time.Instant;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Says that someone added the money at their brokers to a joint profile. Without it, the others in there never see that money. */
@Entity
@Table(name = "contributions")
class Contribution {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long profileId;
    private Long userId;
    private Instant createdAt; // the others see what was there from this month on

    protected Contribution() {
        // for JPA
    }

    Contribution(Long profileId, Long userId, Instant createdAt) {
        this.profileId = profileId;
        this.userId = userId;
        this.createdAt = createdAt;
    }
}
