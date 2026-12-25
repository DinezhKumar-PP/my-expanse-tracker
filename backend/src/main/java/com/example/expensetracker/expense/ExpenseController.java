package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

import com.example.expensetracker.ApiErrors;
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
@RequestMapping("/api")
class ExpenseController {

    static final int FIRST_YEAR = 2000;
    static final int LAST_YEAR = 2100;

    record ExpenseRequest(
        @NotBlank(message = "Enter a description")
        @Size(max = 140, message = "Use 140 characters or fewer")
        String description,

        @NotNull(message = "Choose a category")
        Category category,

        @NotNull(message = "Enter an amount")
        @DecimalMin(value = "0.01", message = "Enter an amount above zero")
        @Digits(integer = 10, fraction = 2, message = "Use at most 10 digits and 2 decimal places")
        BigDecimal amount,

        @NotNull(message = "Choose a date")
        LocalDate spentOn) {
    }

    record ExpenseResponse(Long id, String description, Category category, BigDecimal amount, LocalDate spentOn) {

        static ExpenseResponse of(Expense expense) {
            return new ExpenseResponse(expense.getId(), expense.getDescription(), expense.getCategory(),
                expense.getAmount(), expense.getSpentOn());
        }
    }

    record CategoryOption(Category code, String label) {
    }

    private final ExpenseRepository expenses;

    ExpenseController(ExpenseRepository expenses) {
        this.expenses = expenses;
    }

    @GetMapping("/categories")
    List<CategoryOption> categories() {
        return Arrays.stream(Category.values())
            .map(category -> new CategoryOption(category, category.getLabel()))
            .toList();
    }

    @GetMapping("/expenses")
    List<ExpenseResponse> list(@RequestParam @Min(FIRST_YEAR) @Max(LAST_YEAR) int year,
            @AuthenticationPrincipal LoggedInUser user) {
        return expenses
            .findByUserIdAndSpentOnBetweenOrderBySpentOnDescIdDesc(user.getId(),
                LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31))
            .stream()
            .map(ExpenseResponse::of)
            .toList();
    }

    @PostMapping("/expenses")
    @ResponseStatus(HttpStatus.CREATED)
    ExpenseResponse create(@Valid @RequestBody ExpenseRequest request, @AuthenticationPrincipal LoggedInUser user) {
        checkDate(request.spentOn());
        Expense expense = new Expense(user.getId(), request.description(), request.category(),
            request.amount(), request.spentOn());
        return ExpenseResponse.of(expenses.save(expense));
    }

    @PutMapping("/expenses/{id}")
    ExpenseResponse update(@PathVariable Long id, @Valid @RequestBody ExpenseRequest request,
            @AuthenticationPrincipal LoggedInUser user) {
        checkDate(request.spentOn());
        Expense expense = find(id, user);
        expense.update(request.description(), request.category(), request.amount(), request.spentOn());
        return ExpenseResponse.of(expenses.save(expense));
    }

    @DeleteMapping("/expenses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id, @AuthenticationPrincipal LoggedInUser user) {
        expenses.delete(find(id, user));
    }

    private Expense find(Long id, LoggedInUser user) {
        return expenses.findByIdAndUserId(id, user.getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    /** Catches typos such as the year 0206, which would otherwise be saved where nobody looks. */
    private static void checkDate(LocalDate date) {
        if (date.getYear() < FIRST_YEAR || date.getYear() > LAST_YEAR) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "spentOn",
                "Use a date between " + FIRST_YEAR + " and " + LAST_YEAR);
        }
    }
}
