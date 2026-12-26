package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "expenses")
public class Expense {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long profileId;
    private Long userId; // whose expense it is
    private String description;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR) // plain text column, not a MySQL ENUM
    private Category category;
    private BigDecimal amount;
    private LocalDate spentOn;

    protected Expense() {
        // for JPA
    }

    public Expense(Long profileId, Long userId, String description, Category category, BigDecimal amount, LocalDate spentOn) {
        this.profileId = profileId;
        update(userId, description, category, amount, spentOn);
    }

    public void update(Long userId, String description, Category category, BigDecimal amount, LocalDate spentOn) {
        this.userId = userId;
        this.description = description.strip();
        this.category = category;
        this.amount = amount;
        this.spentOn = spentOn;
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

    public Category getCategory() {
        return category;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public LocalDate getSpentOn() {
        return spentOn;
    }
}
