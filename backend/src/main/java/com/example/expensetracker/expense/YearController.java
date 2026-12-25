package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import com.example.expensetracker.Years;
import com.example.expensetracker.expense.ExpenseRepository.CategoryTotal;
import com.example.expensetracker.expense.ExpenseRepository.YearTotal;
import com.example.expensetracker.income.IncomeRepository;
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
     * @param total what was spent; income only counts towards the balance
     * @param previousTotal what was spent the year before. For the current year it only counts up to
     * today's date last year, so an unfinished year is never compared with a full one.
     * @param openingBalance what earlier years left over, below zero if more was spent than came in
     * @param months twelve totals, January first
     */
    record YearSummary(int year, BigDecimal total, long count, BigDecimal previousTotal,
            BigDecimal openingBalance, List<BigDecimal> months, List<CategoryTotal> categories) {
    }

    private final ExpenseRepository expenses;
    private final IncomeRepository income;
    private final Clock clock;

    YearController(ExpenseRepository expenses, IncomeRepository income, Clock clock) {
        this.expenses = expenses;
        this.income = income;
        this.clock = clock;
    }

    /** Every year that has expenses or income, oldest first, with what was spent. */
    @GetMapping
    List<YearTotal> years(@AuthenticationPrincipal LoggedInUser user) {
        Map<Integer, BigDecimal> spent = new TreeMap<>();
        income.years(user.getId()).forEach(year -> spent.put(year, BigDecimal.ZERO));
        expenses.totalsByYear(user.getId()).forEach(year -> spent.put(year.year(), year.total()));
        return spent.entrySet().stream()
            .map(year -> new YearTotal(year.getKey(), year.getValue()))
            .toList();
    }

    @GetMapping("/{year}")
    YearSummary summary(@PathVariable @Min(Years.FIRST) @Max(Years.LAST) int year,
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

        return new YearSummary(year, total, count, previousTotal, balanceBefore(from, user), List.of(months), categories);
    }

    private BigDecimal balanceBefore(LocalDate date, LoggedInUser user) {
        LocalDate first = LocalDate.of(Years.FIRST, 1, 1);
        LocalDate last = date.minusDays(1);
        return income.total(user.getId(), first, last).subtract(expenses.total(user.getId(), first, last));
    }
}
