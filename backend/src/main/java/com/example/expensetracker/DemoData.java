package com.example.expensetracker;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Month;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.SplittableRandom;
import java.util.stream.Stream;

import com.example.expensetracker.expense.Category;
import com.example.expensetracker.expense.Expense;
import com.example.expensetracker.expense.ExpenseRepository;
import com.example.expensetracker.income.Income;
import com.example.expensetracker.income.IncomeRepository;
import com.example.expensetracker.portfolio.PortfolioTarget;
import com.example.expensetracker.portfolio.PortfolioTargetService;
import com.example.expensetracker.user.UserAccount;
import com.example.expensetracker.user.UserAccountRepository;
import com.example.expensetracker.user.UserService;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * In development, keeps a demo account filled with sample expenses and income. It starts with this year and the two
 * before, and then gets the entries of each new day. It also always has a target for this year and one for a later year.
 */
@Component
@Profile("dev")
class DemoData {

    private static final String[] GROCERIES = { "Weekly groceries", "Vegetables and fruit", "Milk and bread", "Rice, dal and oil" };
    private static final String[] MEALS = { "Lunch with colleagues", "Dinner with friends", "Coffee and snacks", "Family dinner" };
    private static final String[] RIDES = { "Petrol", "Metro card top-up", "Auto to the station", "Cab to the airport" };
    private static final String[] FUN = { "Movie tickets", "Streaming subscription", "Concert tickets", "Board game" };
    private static final String[] SHOPS = { "New shoes", "Kitchen shelf", "Winter jacket", "Headphones" };
    private static final String[] QUARTERLY_INTEREST = { "412.35", "468.90", "505.15", "537.60" };
    private static final int SEED = 9228; // one that spreads the entries well over each month

    private final UserService users;
    private final UserAccountRepository accounts;
    private final ExpenseRepository expenses;
    private final IncomeRepository income;
    private final PortfolioTargetService targets;
    private final TransactionTemplate transaction;
    private final Clock clock;
    private final String email;
    private final String password;
    private LocalDate filledUntil; // null until the first look

    DemoData(UserService users, UserAccountRepository accounts, ExpenseRepository expenses, IncomeRepository income,
            PortfolioTargetService targets, TransactionTemplate transaction, Clock clock,
            @Value("${app.demo.email}") String email, @Value("${app.demo.password}") String password) {
        this.users = users;
        this.accounts = accounts;
        this.expenses = expenses;
        this.income = income;
        this.targets = targets;
        this.transaction = transaction;
        this.clock = clock;
        this.email = email;
        this.password = password;
    }

    /** Looks every minute and not only at midnight, because the computer may be asleep then. */
    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(cron = "1 * * * * *")
    synchronized void fill() {
        LocalDate today = LocalDate.now(clock);
        if (today.equals(filledUntil)) {
            return;
        }
        transaction.executeWithoutResult(status -> {
            Long userId = accounts.findByEmail(email).map(UserAccount::getId)
                .orElseGet(() -> users.register("Demo User", email, password).getId());
            addSample(userId, firstEmptyDay(userId, today), today);
            addTargets(userId, today);
        });
        filledUntil = today;
    }

    /** The day after the latest entry. An account without entries starts two years ago. */
    private LocalDate firstEmptyDay(Long userId, LocalDate today) {
        return Stream.of(Optional.ofNullable(filledUntil), expenses.latestDay(userId, today), income.latestDay(userId, today))
            .flatMap(Optional::stream)
            .max(Comparator.naturalOrder())
            .map(day -> day.plusDays(1))
            .orElse(LocalDate.of(today.getYear() - 2, 1, 1));
    }

    private void addSample(Long userId, LocalDate from, LocalDate to) {
        List<Expense> spent = new ArrayList<>();
        List<Income> cameIn = new ArrayList<>();
        for (YearMonth month = YearMonth.from(from); !month.isAfter(YearMonth.from(to)); month = month.plusMonths(1)) {
            SampleMonth sample = new SampleMonth(userId, month);
            spent.addAll(sample.expenses);
            cameIn.addAll(sample.income);
        }
        spent.removeIf(expense -> expense.getSpentOn().isBefore(from) || expense.getSpentOn().isAfter(to));
        cameIn.removeIf(entry -> entry.getReceivedOn().isBefore(from) || entry.getReceivedOn().isAfter(to));
        expenses.saveAll(spent);
        income.saveAll(cameIn);
    }

    /** Fills in what is missing, which after New Year is the target of the new year. */
    private void addTargets(Long userId, LocalDate today) {
        int thisYear = today.getYear();
        if (targets.targetsOf(userId).isEmpty() && !targets.hasHistory(userId)) {
            addTargetHistory(userId, today);
        }
        List<Integer> years = targets.targetsOf(userId).stream().map(PortfolioTarget::getTargetYear).toList();
        if (!years.contains(thisYear)) {
            targets.set(userId, thisYear, sampleTarget(thisYear), clock.instant());
        }
        if (years.stream().allMatch(year -> year == thisYear)) {
            targets.set(userId, thisYear + 4, sampleTarget(thisYear + 4), clock.instant());
        }
    }

    /** What the owner of a new demo account did with the targets in the months before. */
    private void addTargetHistory(Long userId, LocalDate today) {
        int thisYear = today.getYear();
        BigDecimal less = BigDecimal.valueOf(50_000);
        targets.set(userId, thisYear, sampleTarget(thisYear).subtract(less), at(today.minusDays(340), 20, 12));
        targets.set(userId, thisYear + 3, sampleTarget(thisYear + 2), at(today.minusDays(340), 20, 14));
        targets.set(userId, thisYear, sampleTarget(thisYear), at(today.minusDays(170), 9, 47));
        targets.remove(userId, thisYear + 3, at(today.minusDays(116), 18, 5));
        targets.set(userId, thisYear + 4, sampleTarget(thisYear + 4).subtract(less), at(today.minusDays(43), 13, 31));
        targets.set(userId, thisYear + 4, sampleTarget(thisYear + 4), at(today.minusDays(19), 21, 26));
    }

    private Instant at(LocalDate day, int hour, int minute) {
        return day.atTime(hour, minute).atZone(clock.getZone()).toInstant();
    }

    private static BigDecimal sampleTarget(int year) {
        return BigDecimal.valueOf(350_000 + 37_500L * (year - 2026));
    }

    /** What happens in a month. That never changes, so it can be added all at once or day by day. */
    private static class SampleMonth {

        final List<Expense> expenses = new ArrayList<>();
        final List<Income> income = new ArrayList<>();
        private final Long userId;
        private final YearMonth month;
        private final SplittableRandom random;

        SampleMonth(Long userId, YearMonth month) {
            this.userId = userId;
            this.month = month;
            random = new SplittableRandom(SEED + month.getYear() * 12L + month.getMonthValue());
            int raises = month.getYear() - 2026; // salary, rent and savings go up every January
            addIncome(raises);
            addRegularExpenses(raises);
            addOtherExpenses();
            addYearlyExpenses();
        }

        private void addIncome(int raises) {
            add(1, "Salary", BigDecimal.valueOf(54000 + 4000 * raises));
            if (month.getMonthValue() % 3 == 0) {
                add(month.lengthOfMonth(), "Savings account interest", new BigDecimal(QUARTERLY_INTEREST[month.getMonthValue() / 3 - 1]));
            }
            if (month.getMonth() == Month.OCTOBER) {
                add(15, "Diwali bonus", BigDecimal.valueOf(20000 + 2500 * raises));
            }
        }

        private void addRegularExpenses(int raises) {
            boolean summer = month.getMonthValue() >= 4 && month.getMonthValue() <= 6; // fans and air conditioning
            add(1, Category.HOUSING, "House rent", 18500 + 1000 * raises);
            add(5, Category.BILLS, "Broadband", 799);
            add(7, Category.SAVINGS, "Index fund SIP", 4000 + 500 * raises);
            add(8, Category.BILLS, "Electricity bill", between(summer ? 1900 : 850, summer ? 3100 : 1500));
            add(12, Category.BILLS, "Mobile recharge", 349);
            for (int week = 0; week < 4; week++) {
                add(2 + week * 7, Category.GROCERIES, pick(GROCERIES), between(700, 2300));
            }
        }

        private void addOtherExpenses() {
            for (int i = 0; i < 3; i++) {
                add(anyDay(), Category.EATING_OUT, pick(MEALS), between(250, 2100));
            }
            for (int i = 0; i < 2; i++) {
                add(anyDay(), Category.TRANSPORT, pick(RIDES), between(300, 1600));
            }
            add(anyDay(), Category.ENTERTAINMENT, pick(FUN), between(250, 1200));
            if (between(1, 3) == 1) {
                add(anyDay(), Category.HEALTH, "Pharmacy", between(150, 1400));
            }
            if (between(1, 3) == 1) {
                add(anyDay(), Category.SHOPPING, pick(SHOPS), between(900, 5200));
            }
        }

        private void addYearlyExpenses() {
            switch (month.getMonth()) {
                case MARCH -> add(14, Category.HEALTH, "Health insurance premium", between(13500, 16500));
                case MAY -> add(18, Category.TRAVEL, "Train tickets home", between(3200, 5200));
                case JULY -> add(6, Category.EDUCATION, "Online course", between(2900, 6900));
                case OCTOBER -> add(19, Category.SHOPPING, "Diwali gifts and sweets", between(7500, 12500));
                case DECEMBER -> add(20, Category.TRAVEL, "Year-end trip to Goa", between(16500, 24500));
                default -> { }
            }
        }

        private void add(int day, Category category, String description, int rupees) {
            expenses.add(new Expense(userId, description, category, BigDecimal.valueOf(rupees), month.atDay(day)));
        }

        private void add(int day, String description, BigDecimal amount) {
            income.add(new Income(userId, description, amount, month.atDay(day)));
        }

        private int anyDay() {
            return between(1, month.lengthOfMonth());
        }

        private int between(int low, int high) {
            return random.nextInt(low, high + 1);
        }

        private String pick(String[] options) {
            return options[random.nextInt(options.length)];
        }
    }
}
