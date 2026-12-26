package com.example.expensetracker.portfolio;

import java.math.BigDecimal;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** What someone wants their investments to be worth at the end of a year. */
@Entity
@Table(name = "portfolio_targets")
public class PortfolioTarget {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private int targetYear;
    private BigDecimal amount;

    protected PortfolioTarget() {
        // for JPA
    }

    public PortfolioTarget(Long userId, int targetYear, BigDecimal amount) {
        this.userId = userId;
        update(targetYear, amount);
    }

    public void update(int targetYear, BigDecimal amount) {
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
