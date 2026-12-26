package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;

import com.example.expensetracker.ApiErrors;
import com.example.expensetracker.Years;
import com.example.expensetracker.profile.OpenProfile;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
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
import org.springframework.web.bind.annotation.RestController;

/** Every call answers with the targets as they are afterwards, and with the history of their changes. */
@RestController
@RequestMapping("/api/targets")
class PortfolioTargetController {

    record TargetRequest(
        @NotNull(message = "Enter an amount")
        @DecimalMin(value = "0.01", message = "Enter an amount above zero")
        @DecimalMax(value = "9999999999.99", message = "Enter less than 1,000 crores")
        @Digits(integer = 99, fraction = 2, message = "Use at most 2 decimal places")
        BigDecimal amount) {
    }

    record TargetResponse(int year, BigDecimal amount) {
    }

    /** The nearest target first, and the latest change. */
    record TargetsResponse(List<TargetResponse> targets, List<TargetChangeRepository.Line> targetHistory) {
    }

    private final PortfolioTargetService targets;
    private final Clock clock;

    PortfolioTargetController(PortfolioTargetService targets, Clock clock) {
        this.targets = targets;
        this.clock = clock;
    }

    @GetMapping
    TargetsResponse list(OpenProfile profile) {
        List<TargetResponse> current = targets.targetsOf(profile).stream()
            .map(target -> new TargetResponse(target.getTargetYear(), target.getAmount()))
            .toList();
        return new TargetsResponse(current, targets.historyOf(profile));
    }

    @PutMapping("/{year}")
    TargetsResponse set(@PathVariable int year, @Valid @RequestBody TargetRequest request, OpenProfile profile) {
        int thisYear = LocalDate.now(clock).getYear();
        if (year < thisYear || year > Years.LAST) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "year", "Choose a year from " + thisYear + " to " + Years.LAST);
        }
        targets.set(profile, year, request.amount(), clock.instant());
        return list(profile);
    }

    @DeleteMapping("/{year}")
    TargetsResponse remove(@PathVariable int year, OpenProfile profile) {
        targets.remove(profile, year, clock.instant());
        return list(profile);
    }
}
