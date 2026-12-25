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

    record YearTotal(int year, BigDecimal total) {
    }

    /**
     * Money put into savings or investments still belongs to the user. So it is not spent, but it does leave the balance.
     *
     * @param total what was spent
     * @param previousTotal what was spent the year before. For the current year it only counts up to
     * today's date last year, so an unfinished year is never compared with a full one.
     * @param invested what was put into savings and investments, less what was taken out again
     * @param openingBalance the cash that earlier years left over, below zero if more went out than came in
     * @param openingInvested what earlier years put into savings and investments, less what they took out
     * @param months what was spent in each month, January first
     * @param categories what the money was spent on, largest first
     */
    record YearSummary(int year, BigDecimal total, long count, BigDecimal previousTotal, BigDecimal invested,
            BigDecimal openingBalance, BigDecimal openingInvested,
            List<BigDecimal> months, List<CategoryTotal> categories) {
    }

    private final ExpenseRepository expenses;
    private final IncomeRepository income;
    private final Clock clock;

    YearController(ExpenseRepository expenses, IncomeRepository income, Clock clock) {
        this.expenses = expenses;
        this.income = income;
        this.clock = clock;
    }

    /** Every year that has entries, oldest first, with what was spent. */
    @GetMapping
    List<YearTotal> years(@AuthenticationPrincipal LoggedInUser user) {
        Map<Integer, BigDecimal> spent = new TreeMap<>();
        income.years(user.getId()).forEach(year -> spent.put(year, BigDecimal.ZERO));
        expenses.totalsByYear(user.getId()).forEach(part ->
            spent.merge(part.period(), part.category().isSpending() ? part.total() : BigDecimal.ZERO, BigDecimal::add));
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
        expenses.totalsByMonth(user.getId(), from, to).stream()
            .filter(part -> part.category().isSpending())
            .forEach(part -> months[part.period() - 1] = months[part.period() - 1].add(part.total()));

        List<CategoryTotal> totals = expenses.totalsByCategory(user.getId(), from, to);
        List<CategoryTotal> spending = totals.stream().filter(part -> part.category().isSpending()).toList();
        long count = spending.stream().mapToLong(CategoryTotal::count).sum();

        LocalDate today = LocalDate.now(clock);
        LocalDate compareUntil = year == today.getYear() ? today : to;
        BigDecimal previousTotal = spentIn(
            expenses.totalsByCategory(user.getId(), from.minusYears(1), compareUntil.minusYears(1)));

        LocalDate first = LocalDate.of(Years.FIRST, 1, 1);
        LocalDate dayBefore = from.minusDays(1);
        List<CategoryTotal> earlier = expenses.totalsByCategory(user.getId(), first, dayBefore);
        BigDecimal openingInvested = investedIn(earlier);
        BigDecimal openingBalance = income.total(user.getId(), first, dayBefore)
            .subtract(spentIn(earlier)).subtract(openingInvested);

        return new YearSummary(year, spentIn(totals), count, previousTotal, investedIn(totals),
            openingBalance, openingInvested, List.of(months), spending);
    }

    private static BigDecimal spentIn(List<CategoryTotal> totals) {
        return totals.stream()
            .filter(part -> part.category().isSpending())
            .map(CategoryTotal::total)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static BigDecimal investedIn(List<CategoryTotal> totals) {
        return totals.stream()
            .map(part -> switch (part.category()) {
                case SAVINGS -> part.total();
                case SAVINGS_OUT -> part.total().negate();
                default -> BigDecimal.ZERO;
            })
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
