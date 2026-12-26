package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;

import com.example.expensetracker.ApiErrors;
import com.example.expensetracker.Years;
import com.example.expensetracker.user.LoggedInUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Everyone can have two targets: one for the current year and one for a later year. The later one becomes the current
 * one by itself when its year begins. Every call answers with the targets as they are afterwards.
 */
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

    private final PortfolioTargetRepository targets;
    private final Clock clock;

    PortfolioTargetController(PortfolioTargetRepository targets, Clock clock) {
        this.targets = targets;
        this.clock = clock;
    }

    /** The nearest first. Those of years that are over do not count any more. */
    @GetMapping
    List<TargetResponse> list(@AuthenticationPrincipal LoggedInUser user) {
        return find(user).stream()
            .map(target -> new TargetResponse(target.getTargetYear(), target.getAmount()))
            .toList();
    }

    /** Sets the target for the current year or, for any other year, the later one. That may move it to another year. */
    @PutMapping("/{year}")
    List<TargetResponse> set(@PathVariable int year, @Valid @RequestBody TargetRequest request,
            @AuthenticationPrincipal LoggedInUser user) {
        int thisYear = thisYear();
        if (year < thisYear || year > Years.LAST) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "year", "Choose a year from " + thisYear + " to " + Years.LAST);
        }
        PortfolioTarget target = find(user).stream()
            .filter(old -> (old.getTargetYear() == thisYear) == (year == thisYear))
            .findFirst()
            .orElseGet(() -> new PortfolioTarget(user.getId(), year, request.amount()));
        target.update(year, request.amount());
        targets.save(target);
        return list(user);
    }

    @DeleteMapping("/{year}")
    List<TargetResponse> remove(@PathVariable int year, @AuthenticationPrincipal LoggedInUser user) {
        find(user).stream().filter(target -> target.getTargetYear() == year).forEach(targets::delete);
        return list(user);
    }

    private List<PortfolioTarget> find(LoggedInUser user) {
        return targets.findByUserIdAndTargetYearGreaterThanEqualOrderByTargetYear(user.getId(), thisYear());
    }

    private int thisYear() {
        return LocalDate.now(clock).getYear();
    }
}
