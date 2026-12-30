package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.NavigableMap;
import java.util.TreeMap;

import com.example.expensetracker.expense.Category;
import com.example.expensetracker.expense.ExpenseRepository;
import com.example.expensetracker.expense.ExpenseRepository.MonthTotal;
import com.example.expensetracker.income.IncomeRepository;
import com.example.expensetracker.portfolio.Pace.Average;
import com.example.expensetracker.profile.OpenProfile;

import org.springframework.stereotype.Service;

/** Works out from a ledger how much is invested and kept in an average month. */
@Service
class PaceService {

    private static final int MONTHS_BACK = 12; // a whole year, so that a bonus or a yearly deposit counts, too

    private final ExpenseRepository expenses;
    private final IncomeRepository income;
    private final Clock clock;

    PaceService(ExpenseRepository expenses, IncomeRepository income, Clock clock) {
        this.expenses = expenses;
        this.income = income;
        this.clock = clock;
    }

    Pace of(OpenProfile profile) {
        YearMonth current = YearMonth.now(clock);
        LocalDate from = current.minusMonths(MONTHS_BACK).atDay(1);
        LocalDate until = current.atEndOfMonth();
        List<MonthTotal> wentOut = expenses.totalsByMonth(profile.id(), from, until);

        NavigableMap<YearMonth, BigDecimal> invested = new TreeMap<>();
        NavigableMap<YearMonth, BigDecimal> kept = new TreeMap<>();
        for (MonthTotal part : wentOut) {
            YearMonth month = YearMonth.of(part.year(), part.month());
            switch (part.category()) {
                case SAVINGS -> invested.merge(month, part.total(), BigDecimal::add);
                case SAVINGS_OUT -> invested.merge(month, part.total().negate(), BigDecimal::add);
                default -> kept.merge(month, part.total().negate(), BigDecimal::add);
            }
        }
        income.totalsByMonth(profile.id(), from, until)
            .forEach(part -> kept.merge(YearMonth.of(part.year(), part.month()), part.total(), BigDecimal::add));
        return new Pace(averageOf(invested, current), averageOf(kept, current), invested.getOrDefault(current, BigDecimal.ZERO));
    }

    /** The months before the first one with an entry don't count, and neither does the current one, unless it is that first one. */
    private static Average averageOf(NavigableMap<YearMonth, BigDecimal> amounts, YearMonth current) {
        NavigableMap<YearMonth, BigDecimal> full = amounts.headMap(current, false);
        if (full.isEmpty()) {
            return new Average(amounts.getOrDefault(current, BigDecimal.ZERO), 0);
        }
        BigDecimal total = full.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Average(total, (int) ChronoUnit.MONTHS.between(full.firstKey(), current));
    }
}
