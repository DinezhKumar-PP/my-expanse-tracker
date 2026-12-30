package com.example.expensetracker.portfolio;

import java.time.Instant;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Says that someone lets a joint profile count with what they invest and keep in an average month. Without it, the others in there
 * never see these averages, which come from that person's own ledger.
 */
@Entity
@Table(name = "shared_paces")
class SharedPace {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long profileId;
    private Long userId;
    private Instant createdAt;

    protected SharedPace() {
        // for JPA
    }

    SharedPace(Long profileId, Long userId, Instant createdAt) {
        this.profileId = profileId;
        this.userId = userId;
        this.createdAt = createdAt;
    }
}
