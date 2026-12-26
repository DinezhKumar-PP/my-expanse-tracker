package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * An expense as someone enters it.
 *
 * @param by the username of whom it belongs to. Without one that is whoever adds it, and stays the same in a change.
 * @param monthly whether it comes back every month
 * @param until the last of these months, or null if there is no end
 */
record ExpenseRequest(
    @Size(max = 140, message = "Use 140 characters or fewer")
    String description,

    @NotNull(message = "Choose a category")
    Category category,

    @NotNull(message = "Enter an amount")
    @DecimalMin(value = "0.01", message = "Enter an amount above zero")
    @Digits(integer = 10, fraction = 2, message = "Use at most 10 digits and 2 decimal places")
    BigDecimal amount,

    @NotNull(message = "Choose a date")
    LocalDate spentOn,

    String by,
    Boolean monthly,
    YearMonth until) {

    ExpenseRequest {
        description = description == null ? "" : description;
        monthly = monthly != null && monthly;
    }

    /** Has the name of the field that the message belongs to. */
    @AssertTrue(message = "Enter a description")
    boolean isDescription() {
        return category == null || category.saysEnough() || !description.isBlank();
    }
}
