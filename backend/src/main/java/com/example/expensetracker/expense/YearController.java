package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

import com.example.expensetracker.expense.ExpenseRepository.CategoryTotal;
import com.example.expensetracker.expense.ExpenseRepository.YearTotal;
import com.example.expensetracker.user.LoggedInUser;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/years")
class YearController {

    /**
     * @param previousTotal what was spent the year before. For the current year it only counts up to
     * today's date last year, so an unfinished year is never compared with a full one.
     * @param months twelve totals, January first
     */
    record YearSummary(int year, BigDecimal total, long count, BigDecimal previousTotal,
            List<BigDecimal> months, List<CategoryTotal> categories) {
    }

    private final ExpenseRepository expenses;
    private final Clock clock;

    YearController(ExpenseRepository expenses, Clock clock) {
        this.expenses = expenses;
        this.clock = clock;
    }

    /** Every year that has expenses, oldest first. */
    @GetMapping
    List<YearTotal> years(@AuthenticationPrincipal LoggedInUser user) {
        return expenses.totalsByYear(user.getId());
    }

    @GetMapping("/{year}")
    YearSummary summary(@PathVariable @Min(ExpenseController.FIRST_YEAR) @Max(ExpenseController.LAST_YEAR) int year,
            @AuthenticationPrincipal LoggedInUser user) {
        LocalDate from = LocalDate.of(year, 1, 1);
        LocalDate to = LocalDate.of(year, 12, 31);

        BigDecimal[] months = new BigDecimal[12];
        Arrays.fill(months, BigDecimal.ZERO);
        expenses.totalsByMonth(user.getId(), from, to)
            .forEach(month -> months[month.month() - 1] = month.total());

        List<CategoryTotal> categories = expenses.totalsByCategory(user.getId(), from, to);
        BigDecimal total = categories.stream().map(CategoryTotal::total).reduce(BigDecimal.ZERO, BigDecimal::add);
        long count = categories.stream().mapToLong(CategoryTotal::count).sum();

        LocalDate today = LocalDate.now(clock);
        LocalDate compareUntil = year == today.getYear() ? today : to;
        BigDecimal previousTotal = expenses.total(user.getId(), from.minusYears(1), compareUntil.minusYears(1));

        return new YearSummary(year, total, count, previousTotal, List.of(months), categories);
    }
}
