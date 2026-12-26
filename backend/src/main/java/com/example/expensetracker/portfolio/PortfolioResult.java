package com.example.expensetracker.portfolio;

import java.math.BigDecimal;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** What the investments of a profile were worth at the end of a year that is over. */
@Entity
@Table(name = "portfolio_results")
class PortfolioResult {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long profileId;
    private int resultYear;
    private BigDecimal worth;

    protected PortfolioResult() {
        // for JPA
    }

    PortfolioResult(Long profileId, int resultYear, BigDecimal worth) {
        this.profileId = profileId;
        this.resultYear = resultYear;
        this.worth = worth;
    }

    int getResultYear() {
        return resultYear;
    }

    BigDecimal getWorth() {
        return worth;
    }

    void setWorth(BigDecimal worth) {
        this.worth = worth;
    }
}
