package com.example.expensetracker.ledger;

import java.math.BigDecimal;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * The cash that was there before the first entry of a profile. It is not income, because it came in earlier. A profile without
 * one started with nothing.
 */
@Entity
@Table(name = "opening_balances")
class OpeningBalance {

    @Id
    private Long profileId;
    private BigDecimal amount;

    protected OpeningBalance() {
        // for JPA
    }

    OpeningBalance(Long profileId, BigDecimal amount) {
        this.profileId = profileId;
        this.amount = amount;
    }

    BigDecimal getAmount() {
        return amount;
    }
}
