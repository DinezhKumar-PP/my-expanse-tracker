package com.example.expensetracker.ledger;

import java.math.BigDecimal;

import com.example.expensetracker.profile.OpenProfile;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Changes what a profile started with. YearController tells what it is, together with the balances that follow from it. */
@RestController
@RequestMapping("/api/opening-balance")
class OpeningBalanceController {

    record OpeningBalanceRequest(
        @NotNull(message = "Enter an amount")
        @DecimalMin(value = "0", message = "Enter zero or more")
        @Digits(integer = 10, fraction = 2, message = "Use at most 10 digits and 2 decimal places")
        BigDecimal amount) {
    }

    private final OpeningBalances balances;

    OpeningBalanceController(OpeningBalances balances) {
        this.balances = balances;
    }

    @PutMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void set(@Valid @RequestBody OpeningBalanceRequest request, OpenProfile profile) {
        balances.set(profile, request.amount());
    }
}
