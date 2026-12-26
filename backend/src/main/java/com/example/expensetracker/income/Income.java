package com.example.expensetracker.income;

import java.math.BigDecimal;
import java.time.LocalDate;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Money that came in: the credit side of the ledger. */
@Entity
@Table(name = "income")
public class Income {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long profileId;
    private Long userId; // who received it
    private String description;
    private BigDecimal amount;
    private LocalDate receivedOn;

    protected Income() {
        // for JPA
    }

    public Income(Long profileId, Long userId, String description, BigDecimal amount, LocalDate receivedOn) {
        this.profileId = profileId;
        update(userId, description, amount, receivedOn);
    }

    public void update(Long userId, String description, BigDecimal amount, LocalDate receivedOn) {
        this.userId = userId;
        this.description = description.strip();
        this.amount = amount;
        this.receivedOn = receivedOn;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getDescription() {
        return description;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public LocalDate getReceivedOn() {
        return receivedOn;
    }
}
