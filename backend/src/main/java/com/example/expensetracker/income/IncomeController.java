package com.example.expensetracker.income;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import com.example.expensetracker.Years;
import com.example.expensetracker.user.LoggedInUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/income")
class IncomeController {

    record IncomeRequest(
        @NotBlank(message = "Enter a description")
        @Size(max = 140, message = "Use 140 characters or fewer")
        String description,

        @NotNull(message = "Enter an amount")
        @DecimalMin(value = "0.01", message = "Enter an amount above zero")
        @Digits(integer = 10, fraction = 2, message = "Use at most 10 digits and 2 decimal places")
        BigDecimal amount,

        @NotNull(message = "Choose a date")
        LocalDate receivedOn) {
    }

    record IncomeResponse(Long id, String description, BigDecimal amount, LocalDate receivedOn) {

        static IncomeResponse of(Income income) {
            return new IncomeResponse(income.getId(), income.getDescription(), income.getAmount(), income.getReceivedOn());
        }
    }

    private final IncomeRepository income;

    IncomeController(IncomeRepository income) {
        this.income = income;
    }

    /** Oldest first, the order of a ledger. */
    @GetMapping
    List<IncomeResponse> list(@RequestParam @Min(Years.FIRST) @Max(Years.LAST) int year,
            @AuthenticationPrincipal LoggedInUser user) {
        return income
            .findByUserIdAndReceivedOnBetweenOrderByReceivedOnAscIdAsc(user.getId(),
                LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31))
            .stream()
            .map(IncomeResponse::of)
            .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    IncomeResponse create(@Valid @RequestBody IncomeRequest request, @AuthenticationPrincipal LoggedInUser user) {
        Years.check("receivedOn", request.receivedOn());
        return IncomeResponse.of(income.save(
            new Income(user.getId(), request.description(), request.amount(), request.receivedOn())));
    }

    @PutMapping("/{id}")
    IncomeResponse update(@PathVariable Long id, @Valid @RequestBody IncomeRequest request,
            @AuthenticationPrincipal LoggedInUser user) {
        Years.check("receivedOn", request.receivedOn());
        Income entry = find(id, user);
        entry.update(request.description(), request.amount(), request.receivedOn());
        return IncomeResponse.of(income.save(entry));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id, @AuthenticationPrincipal LoggedInUser user) {
        income.delete(find(id, user));
    }

    private Income find(Long id, LoggedInUser user) {
        return income.findByIdAndUserId(id, user.getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
