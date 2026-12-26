package com.example.expensetracker.portfolio;

import java.math.BigDecimal;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** What the investments of a profile should be worth at the end of a year. */
@Entity
@Table(name = "portfolio_targets")
public class PortfolioTarget {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long profileId;
    private int targetYear;
    private BigDecimal amount;

    protected PortfolioTarget() {
        // for JPA
    }

    PortfolioTarget(Long profileId, int targetYear, BigDecimal amount) {
        this.profileId = profileId;
        update(targetYear, amount);
    }

    void update(int targetYear, BigDecimal amount) {
        this.targetYear = targetYear;
        this.amount = amount;
    }

    public int getTargetYear() {
        return targetYear;
    }

    public BigDecimal getAmount() {
        return amount;
    }
}
