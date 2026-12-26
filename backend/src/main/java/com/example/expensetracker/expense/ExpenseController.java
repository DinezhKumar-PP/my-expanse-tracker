package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

import com.example.expensetracker.Years;
import com.example.expensetracker.expense.ExpenseRepository.Line;
import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;
import com.example.expensetracker.user.UserAccount;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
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

    /** @param by the username of whom it belongs to. Without one that is whoever adds it, and stays the same in a change. */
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

        String by) {

        ExpenseRequest {
            description = description == null ? "" : description;
        }

        /** Has the name of the field that the message belongs to. */
        @AssertTrue(message = "Enter a description")
        boolean isDescription() {
            return category == null || category.saysEnough() || !description.isBlank();
        }
    }

    record CategoryOption(Category code, String label) {
    }

    private final ExpenseRepository expenses;
    private final ProfileService profiles;

    ExpenseController(ExpenseRepository expenses, ProfileService profiles) {
        this.expenses = expenses;
        this.profiles = profiles;
    }

    /** What money can be spent on. */
    @GetMapping("/categories")
    List<CategoryOption> categories() {
        return Arrays.stream(Category.values())
            .filter(Category::isSpending)
            .map(category -> new CategoryOption(category, category.getLabel()))
            .toList();
    }

    /** Oldest first, the order of a ledger. */
    @GetMapping("/expenses")
    List<Line> list(@RequestParam @Min(Years.FIRST) @Max(Years.LAST) int year, OpenProfile profile) {
        return expenses.lines(profile.id(), LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31));
    }

    @PostMapping("/expenses")
    @ResponseStatus(HttpStatus.CREATED)
    Line create(@Valid @RequestBody ExpenseRequest request, OpenProfile profile) {
        Years.check("spentOn", request.spentOn());
        UserAccount person = profiles.personFor(profile, request.by(), profile.userId());
        Expense expense = new Expense(profile.id(), person.getId(), request.description(), request.category(),
            request.amount(), request.spentOn());
        return save(expense, person, profile);
    }

    @PutMapping("/expenses/{id}")
    Line update(@PathVariable Long id, @Valid @RequestBody ExpenseRequest request, OpenProfile profile) {
        Years.check("spentOn", request.spentOn());
        Expense expense = find(id, profile);
        UserAccount person = profiles.personFor(profile, request.by(), expense.getUserId());
        expense.update(person.getId(), request.description(), request.category(), request.amount(), request.spentOn());
        return save(expense, person, profile);
    }

    @DeleteMapping("/expenses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id, OpenProfile profile) {
        expenses.delete(find(id, profile));
        profiles.changed(profile);
    }

    private Expense find(Long id, OpenProfile profile) {
        return expenses.findByIdAndProfileId(id, profile.id())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private Line save(Expense expense, UserAccount person, OpenProfile profile) {
        expenses.save(expense);
        profiles.changed(profile);
        return new Line(expense.getId(), expense.getDescription(), expense.getCategory(), expense.getAmount(),
            expense.getSpentOn(), person.getUsername());
    }
}
