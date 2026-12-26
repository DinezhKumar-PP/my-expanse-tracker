package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.List;

import com.example.expensetracker.expense.MonthlyExpenseService.MonthlyView;
import com.example.expensetracker.profile.OpenProfile;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Monthly expenses begin in ExpenseController, because they are entered as an expense. Here is what becomes of their months. */
@RestController
@RequestMapping("/api/monthly")
class MonthlyExpenseController {

    /** @param andLater whether it goes for all the months after it as well */
    record Adjustment(
        @NotNull(message = "Enter an amount")
        @Digits(integer = 10, fraction = 2, message = "Use at most 10 digits and 2 decimal places")
        BigDecimal amount,

        @NotNull
        Boolean andLater) {

        /** Has the name of the field that the message belongs to. A single month can have nothing to pay. */
        @AssertTrue(message = "Enter an amount above zero")
        boolean isAmount() {
            return amount == null || amount.signum() > 0 || amount.signum() == 0 && Boolean.FALSE.equals(andLater);
        }
    }

    record Payment(
        @NotNull(message = "Enter an amount")
        @DecimalMin(value = "0.01", message = "Enter an amount above zero")
        @Digits(integer = 10, fraction = 2, message = "Use at most 10 digits and 2 decimal places")
        BigDecimal amount) {
    }

    private final MonthlyExpenseService monthly;

    MonthlyExpenseController(MonthlyExpenseService monthly) {
        this.monthly = monthly;
    }

    @GetMapping
    List<MonthlyView> list(OpenProfile profile) {
        return monthly.listFor(profile);
    }

    @PutMapping("/{id}/{month}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void adjust(@PathVariable Long id, @PathVariable YearMonth month, @Valid @RequestBody Adjustment request, OpenProfile profile) {
        monthly.adjust(profile, id, month, request.amount(), request.andLater());
    }

    /** Stops it, from this month on. */
    @DeleteMapping("/{id}/{month}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void stop(@PathVariable Long id, @PathVariable YearMonth month, OpenProfile profile) {
        monthly.stop(profile, id, month);
    }

    @PutMapping("/{id}/{month}/payment")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void pay(@PathVariable Long id, @PathVariable YearMonth month, @Valid @RequestBody Payment request, OpenProfile profile) {
        monthly.pay(profile, id, month, request.amount());
    }

    @DeleteMapping("/{id}/{month}/payment")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void takeBack(@PathVariable Long id, @PathVariable YearMonth month, OpenProfile profile) {
        monthly.takeBack(profile, id, month);
    }
}
