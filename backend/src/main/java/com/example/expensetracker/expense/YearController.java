package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.example.expensetracker.Years;
import com.example.expensetracker.expense.ExpenseRepository.CategoryTotal;
import com.example.expensetracker.expense.ExpenseRepository.MonthTotal;
import com.example.expensetracker.expense.ExpenseRepository.PartTotal;
import com.example.expensetracker.income.IncomeRepository;
import com.example.expensetracker.income.IncomeRepository.YearIncome;
import com.example.expensetracker.ledger.OpeningBalances;
import com.example.expensetracker.profile.OpenProfile;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/years")
class YearController {

    /**
     * @param total what was spent
     * @param income what came in
     * @param invested what was put into savings and investments, less what was taken out again
     * @param months what was spent in each month, January first
     */
    record YearTotal(int year, BigDecimal total, BigDecimal income, BigDecimal invested, List<BigDecimal> months) {
    }

    /**
     * Money put into savings or investments still belongs to the user. So it is not spent, but it does leave the balance.
     *
     * @param total what was spent
     * @param previousTotal what was spent the year before. For the current year it only counts up to
     * today's date last year, so an unfinished year is never compared with a full one.
     * @param invested what was put into savings and investments, less what was taken out again
     * @param startingBalance the cash that was there before the first entry of all
     * @param openingBalance the cash at the start of the year: what earlier years left over of the starting balance and what came
     * in, below zero if more went out
     * @param openingInvested what earlier years put into savings and investments, less what they took out
     * @param months what was spent in each month, January first
     * @param categories what the money was spent on, largest first
     */
    record YearSummary(int year, BigDecimal total, long count, BigDecimal previousTotal, BigDecimal invested,
            BigDecimal startingBalance, BigDecimal openingBalance, BigDecimal openingInvested,
            List<BigDecimal> months, List<CategoryTotal> categories) {
    }

    private final ExpenseRepository expenses;
    private final IncomeRepository income;
    private final OpeningBalances openingBalances;
    private final Clock clock;

    YearController(ExpenseRepository expenses, IncomeRepository income, OpeningBalances openingBalances, Clock clock) {
        this.expenses = expenses;
        this.income = income;
        this.openingBalances = openingBalances;
        this.clock = clock;
    }

    /** Every year that has entries, oldest first. */
    @GetMapping
    List<YearTotal> years(OpenProfile profile) {
        Map<Integer, BigDecimal> cameIn = income.totalsByYear(profile.id()).stream()
            .collect(Collectors.toMap(YearIncome::year, YearIncome::total));
        Map<Integer, List<MonthTotal>> wentOut = expenses
            .totalsByMonth(profile.id(), LocalDate.of(Years.FIRST, 1, 1), LocalDate.of(Years.LAST, 12, 31)).stream()
            .collect(Collectors.groupingBy(MonthTotal::year));
        return Stream.concat(cameIn.keySet().stream(), wentOut.keySet().stream()).distinct().sorted()
            .map(year -> {
                List<MonthTotal> parts = wentOut.getOrDefault(year, List.of());
                return new YearTotal(year, spentIn(parts), cameIn.getOrDefault(year, BigDecimal.ZERO), investedIn(parts),
                    spentEachMonth(parts));
            })
            .toList();
    }

    @GetMapping("/{year}")
    YearSummary summary(@PathVariable @Min(Years.FIRST) @Max(Years.LAST) int year, OpenProfile profile) {
        LocalDate from = LocalDate.of(year, 1, 1);
        LocalDate to = LocalDate.of(year, 12, 31);

        List<BigDecimal> months = spentEachMonth(expenses.totalsByMonth(profile.id(), from, to));
        List<CategoryTotal> totals = expenses.totalsByCategory(profile.id(), from, to);
        List<CategoryTotal> spending = totals.stream().filter(part -> part.category().isSpending()).toList();
        long count = spending.stream().mapToLong(CategoryTotal::count).sum();

        LocalDate today = LocalDate.now(clock);
        LocalDate compareUntil = year == today.getYear() ? today : to;
        BigDecimal previousTotal = spentIn(
            expenses.totalsByCategory(profile.id(), from.minusYears(1), compareUntil.minusYears(1)));

        LocalDate first = LocalDate.of(Years.FIRST, 1, 1);
        LocalDate dayBefore = from.minusDays(1);
        List<CategoryTotal> earlier = expenses.totalsByCategory(profile.id(), first, dayBefore);
        BigDecimal openingInvested = investedIn(earlier);
        BigDecimal startingBalance = openingBalances.of(profile);
        BigDecimal openingBalance = startingBalance.add(income.total(profile.id(), first, dayBefore))
            .subtract(spentIn(earlier)).subtract(openingInvested);

        return new YearSummary(year, spentIn(totals), count, previousTotal, investedIn(totals),
            startingBalance, openingBalance, openingInvested, months, spending);
    }

    private static List<BigDecimal> spentEachMonth(List<MonthTotal> parts) {
        BigDecimal[] months = new BigDecimal[12];
        Arrays.fill(months, BigDecimal.ZERO);
        parts.stream()
            .filter(part -> part.category().isSpending())
            .forEach(part -> months[part.month() - 1] = months[part.month() - 1].add(part.total()));
        return List.of(months);
    }

    private static BigDecimal spentIn(List<? extends PartTotal> parts) {
        return parts.stream()
            .filter(part -> part.category().isSpending())
            .map(PartTotal::total)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static BigDecimal investedIn(List<? extends PartTotal> parts) {
        return parts.stream()
            .map(part -> switch (part.category()) {
                case SAVINGS -> part.total();
                case SAVINGS_OUT -> part.total().negate();
                default -> BigDecimal.ZERO;
            })
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
