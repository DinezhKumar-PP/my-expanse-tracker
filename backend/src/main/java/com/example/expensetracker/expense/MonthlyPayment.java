package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** One month of a monthly expense that has an amount of its own, or that is paid. */
@Entity
@Table(name = "monthly_payments")
class MonthlyPayment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long monthlyExpenseId;
    private LocalDate dueMonth;
    private BigDecimal amount;
    private Long expenseId; // in the ledger, once it is paid

    protected MonthlyPayment() {
        // for JPA
    }

    MonthlyPayment(Long monthlyExpenseId, YearMonth month, BigDecimal amount) {
        this.monthlyExpenseId = monthlyExpenseId;
        this.dueMonth = month.atDay(1);
        this.amount = amount;
    }

    boolean isFor(YearMonth month) {
        return dueMonth.equals(month.atDay(1));
    }

    void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    void payWith(Expense expense) {
        amount = expense.getAmount();
        expenseId = expense.getId();
    }

    void takeBack() {
        expenseId = null;
    }

    boolean isPaid() {
        return expenseId != null;
    }

    BigDecimal getAmount() {
        return amount;
    }

    Long getExpenseId() {
        return expenseId;
    }
}
