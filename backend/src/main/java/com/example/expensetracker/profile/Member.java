package com.example.expensetracker.profile;

import java.time.Instant;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Someone in a profile, or someone who was invited into it. */
@Entity
@Table(name = "profile_members")
class Member {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long profileId;
    private Long userId;
    private Instant joinedAt; // null for as long as the invitation is open

    protected Member() {
        // for JPA
    }

    Member(Long profileId, Long userId) {
        this.profileId = profileId;
        this.userId = userId;
    }

    boolean hasJoined() {
        return joinedAt != null;
    }

    void join(Instant when) {
        joinedAt = when;
    }
}
