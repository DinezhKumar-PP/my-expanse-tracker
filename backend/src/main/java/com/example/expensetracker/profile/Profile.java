package com.example.expensetracker.profile;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A ledger with everything that belongs to it: expenses, income and targets. Everyone has one for themselves. The others are
 * joint profiles, which several people keep together.
 */
@Entity
@Table(name = "profiles")
class Profile {

    /** The name of the one that everyone has for themselves. */
    static final String OWN = "";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long ownerId;
    private String name;
    private long revision; // goes up with every change

    protected Profile() {
        // for JPA
    }

    Profile(Long ownerId, String name) {
        this.ownerId = ownerId;
        this.name = name;
    }

    Long getId() {
        return id;
    }

    Long getOwnerId() {
        return ownerId;
    }

    String getName() {
        return name;
    }

    long getRevision() {
        return revision;
    }

    boolean isJoint() {
        return !name.equals(OWN);
    }
}
