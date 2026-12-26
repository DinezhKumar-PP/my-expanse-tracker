package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;

import com.example.expensetracker.Years;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** An expense that comes back every month. It only says what to expect: money that was spent is an {@link Expense}. */
@Entity
@Table(name = "monthly_expenses")
class MonthlyExpense {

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
    private int dueDay;
    private LocalDate firstMonth;
    private LocalDate lastMonth;

    protected MonthlyExpense() {
        // for JPA
    }

    /** @param until the last month, or null if there is no end */
    MonthlyExpense(Long profileId, Expense first, YearMonth until) {
        this.profileId = profileId;
        userId = first.getUserId();
        description = first.getDescription();
        category = first.getCategory();
        amount = first.getAmount();
        dueDay = first.getSpentOn().getDayOfMonth();
        firstMonth = first.getSpentOn().withDayOfMonth(1);
        if (until != null) {
            endWith(until);
        }
    }

    boolean includes(YearMonth month) {
        return !month.isBefore(getFirstMonth()) && month.getYear() <= Years.LAST
            && (lastMonth == null || !month.isAfter(YearMonth.from(lastMonth)));
    }

    /** A month that is too short for the day has it on its last one. */
    LocalDate dueIn(YearMonth month) {
        return month.atDay(Math.min(dueDay, month.lengthOfMonth()));
    }

    void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    void endWith(YearMonth month) {
        lastMonth = month.atDay(1);
    }

    Long getId() {
        return id;
    }

    Long getUserId() {
        return userId;
    }

    String getDescription() {
        return description;
    }

    Category getCategory() {
        return category;
    }

    BigDecimal getAmount() {
        return amount;
    }

    YearMonth getFirstMonth() {
        return YearMonth.from(firstMonth);
    }
}
