package com.example.expensetracker.expense;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

import com.example.expensetracker.Years;
import com.example.expensetracker.expense.ExpenseRepository.Line;
import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;
import com.example.expensetracker.user.UserAccount;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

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

    record CategoryOption(Category code, String label) {
    }

    private final ExpenseRepository expenses;
    private final MonthlyExpenseService monthly;
    private final ProfileService profiles;

    ExpenseController(ExpenseRepository expenses, MonthlyExpenseService monthly, ProfileService profiles) {
        this.expenses = expenses;
        this.monthly = monthly;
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
        return save(expense, person, request, profile);
    }

    @PutMapping("/expenses/{id}")
    Line update(@PathVariable Long id, @Valid @RequestBody ExpenseRequest request, OpenProfile profile) {
        Years.check("spentOn", request.spentOn());
        Expense expense = findToChange(id, profile);
        UserAccount person = profiles.personFor(profile, request.by(), expense.getUserId());
        expense.update(person.getId(), request.description(), request.category(), request.amount(), request.spentOn());
        return save(expense, person, request, profile);
    }

    @DeleteMapping("/expenses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id, OpenProfile profile) {
        expenses.delete(findToChange(id, profile));
        profiles.changed(profile);
    }

    private Expense findToChange(Long id, OpenProfile profile) {
        Expense expense = expenses.findByIdAndProfileId(id, profile.id())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (monthly.hasPaidWith(id)) {
            throw MonthlyExpenseService.isPaid();
        }
        return expense;
    }

    private Line save(Expense expense, UserAccount person, ExpenseRequest request, OpenProfile profile) {
        if (request.monthly()) {
            monthly.start(profile, expense, request.until());
        }
        else {
            expenses.save(expense);
            profiles.changed(profile);
        }
        return new Line(expense.getId(), expense.getDescription(), expense.getCategory(), expense.getAmount(),
            expense.getSpentOn(), person.getUsername());
    }
}
