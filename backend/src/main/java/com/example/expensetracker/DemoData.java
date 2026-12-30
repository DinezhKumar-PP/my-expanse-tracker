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
import java.util.Set;
import java.util.SplittableRandom;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.IntFunction;
import java.util.stream.Stream;

import com.example.expensetracker.expense.Category;
import com.example.expensetracker.expense.Expense;
import com.example.expensetracker.expense.ExpenseRepository;
import com.example.expensetracker.expense.MonthlyExpenseService;
import com.example.expensetracker.expense.MonthlyExpenseService.MonthlyView;
import com.example.expensetracker.income.Income;
import com.example.expensetracker.income.IncomeRepository;
import com.example.expensetracker.ledger.OpeningBalances;
import com.example.expensetracker.portfolio.PortfolioTarget;
import com.example.expensetracker.portfolio.PortfolioTargetService;
import com.example.expensetracker.portfolio.PortfolioTargetService.PastTarget;
import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;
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
 * before, and then gets the entries of each new day. Its bills come back every month, and one of them always waits to be paid.
 * It also always has a target for this year, one for a later year, and those of the two years before.
 * All of that is there twice: in its own ledger, and in a joint profile that it keeps together with a second account.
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
    private static final String ELECTRICITY = "Electricity bill";
    private static final List<String> BILLS = List.of("House rent", "Cook and cleaning", "Broadband", ELECTRICITY, "Mobile recharge",
        "Phone EMI", "Fridge EMI");
    private static final String WAITING_BILL = "Society maintenance"; // paid only when its month is over
    private static final int SEED = 9228; // one that spreads the entries well over each month

    private static final String JOINT = "Home";
    private static final int JOINT_SEED = 4417;
    private static final String PARTNER = "priya."; // goes before the username and the email of the demo account
    private static final String[] MEALS_OUT = { "Dinner out", "Pizza night", "Sunday brunch", "Ice cream" };
    private static final String[] EVENINGS = { "Movie night", "Streaming subscription", "Concert tickets", "Board game" };
    private static final String[] FURNISHINGS = { "Curtains", "Bed linen", "Table lamp", "Kitchen shelf" };

    private final UserService users;
    private final UserAccountRepository accounts;
    private final ProfileService profiles;
    private final ExpenseRepository expenses;
    private final MonthlyExpenseService monthlyExpenses;
    private final IncomeRepository income;
    private final OpeningBalances openingBalances;
    private final PortfolioTargetService targets;
    private final TransactionTemplate transaction;
    private final Clock clock;
    private final String email;
    private final String password;
    private LocalDate filledUntil; // null until the first look

    DemoData(UserService users, UserAccountRepository accounts, ProfileService profiles, ExpenseRepository expenses,
            MonthlyExpenseService monthlyExpenses, IncomeRepository income, OpeningBalances openingBalances,
            PortfolioTargetService targets, TransactionTemplate transaction, Clock clock,
            @Value("${app.demo.email}") String email, @Value("${app.demo.password}") String password) {
        this.users = users;
        this.accounts = accounts;
        this.profiles = profiles;
        this.expenses = expenses;
        this.monthlyExpenses = monthlyExpenses;
        this.income = income;
        this.openingBalances = openingBalances;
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
            Long userId = accountOf("Demo User", email, password);
            OpenProfile own = profiles.ownOf(userId);
            addOpeningBalance(own, 25_000);
            addSample(own, month -> new OwnMonth(own, month), today);
            addMonthly(own, 1500, today);
            addTargets(own, own, year -> BigDecimal.valueOf(350_000 + 37_500L * (year - 2026)), today);
            addPastTargets(own, year -> BigDecimal.valueOf(300_000 + 20_000L * (year - 2026)),
                year -> BigDecimal.valueOf(338_000 + 45_000L * (year - 2026)), today);

            Long partnerId = accountOf("Priya", PARTNER + email, UUID.randomUUID().toString()); // nobody logs in to this one
            OpenProfile joint = profiles.find(userId, JOINT).orElseGet(() -> createJoint(userId, partnerId));
            OpenProfile asPartner = new OpenProfile(joint.id(), partnerId);
            addOpeningBalance(joint, 8_000);
            addSample(joint, month -> new JointMonth(joint, asPartner, month), today);
            addMonthly(asPartner, 2400, today);
            addTargets(joint, asPartner, year -> BigDecimal.valueOf(160_000 + 60_000L * (year - 2026)), today);
            addPastTargets(joint, year -> BigDecimal.valueOf(150_000 + 50_000L * (year - 2026)), year -> null, today);
        });
        filledUntil = today;
    }

    private Long accountOf(String name, String email, String password) {
        return accounts.findByEmail(email).map(UserAccount::getId)
            .orElseGet(() -> users.register(name, email.split("@")[0], email, password).getId());
    }

    private OpenProfile createJoint(Long userId, Long partnerId) {
        OpenProfile joint = profiles.create(userId, JOINT);
        profiles.invite(userId, joint.id(), PARTNER + email.split("@")[0]);
        profiles.join(partnerId, joint.id());
        return joint;
    }

    private void addOpeningBalance(OpenProfile profile, int rupees) {
        if (openingBalances.of(profile).signum() == 0) {
            openingBalances.set(profile, BigDecimal.valueOf(rupees));
        }
    }

    /** The day after the latest entry or the last look, if there are entries. */
    private Optional<LocalDate> firstEmptyDay(OpenProfile profile, LocalDate today) {
        return Stream.of(expenses.latestDay(profile.id(), today), income.latestDay(profile.id(), today))
            .flatMap(Optional::stream)
            .max(Comparator.naturalOrder())
            .map(day -> filledUntil != null && filledUntil.isAfter(day) ? filledUntil : day)
            .map(day -> day.plusDays(1));
    }

    /** From the first empty day on. A category that is not there at all is new, so it gets the two years before as well. */
    private void addSample(OpenProfile profile, Function<YearMonth, SampleMonth> samples, LocalDate to) {
        LocalDate start = LocalDate.of(to.getYear() - 2, 1, 1);
        LocalDate from = firstEmptyDay(profile, to).orElse(start);
        Set<Category> known = expenses.categoriesOf(profile.id());
        List<Expense> spent = new ArrayList<>();
        List<Income> cameIn = new ArrayList<>();
        for (YearMonth month = YearMonth.from(start); !month.isAfter(YearMonth.from(to)); month = month.plusMonths(1)) {
            SampleMonth sample = samples.apply(month);
            spent.addAll(sample.expenses);
            cameIn.addAll(sample.income);
        }
        spent.removeIf(expense -> expense.getSpentOn().isAfter(to)
            || expense.getSpentOn().isBefore(from) && known.contains(expense.getCategory()));
        cameIn.removeIf(entry -> entry.getReceivedOn().isBefore(from) || entry.getReceivedOn().isAfter(to));
        List<MonthlyView> monthly = monthlyThatGoOn(profile);
        spent.forEach(expense -> enter(profile, expense, monthly));
        income.saveAll(cameIn);
        profiles.changed(profile);
    }

    /** A bill that comes back every month is marked as paid. If it was raised, the months after it are, too. */
    private void enter(OpenProfile profile, Expense expense, List<MonthlyView> monthly) {
        YearMonth month = YearMonth.from(expense.getSpentOn());
        Optional<MonthlyView> found = monthly.stream().filter(item -> item.description().equals(expense.getDescription())).findFirst();
        if (found.isEmpty()) {
            expenses.save(expense);
            return;
        }
        MonthlyView bill = found.get();
        if (bill.months().stream().anyMatch(other -> other.month().equals(month) && other.paidOn() != null)) {
            return; // someone who tried it out was faster
        }
        if (!bill.description().equals(ELECTRICITY) && bill.amount().compareTo(expense.getAmount()) != 0) {
            monthlyExpenses.adjust(profile, bill.id(), month, expense.getAmount(), true);
        }
        monthlyExpenses.pay(profile, bill.id(), month, expense.getAmount());
    }

    /** Lets the bills come back every month, each from the latest one on. One that is new here joins the others. */
    private void addMonthly(OpenProfile profile, int waiting, LocalDate today) {
        List<String> known = monthlyExpenses.listFor(profile).stream().map(MonthlyView::description).toList();
        for (String bill : BILLS) {
            if (!known.contains(bill)) {
                expenses.findFirstByProfileIdAndDescriptionOrderBySpentOnDesc(profile.id(), bill)
                    .ifPresent(latest -> monthlyExpenses.start(profile, latest, null));
            }
        }
        if (!known.contains(WAITING_BILL)) {
            monthlyExpenses.start(profile, new Expense(profile.id(), profile.userId(), WAITING_BILL, Category.HOUSING,
                BigDecimal.valueOf(waiting), today.withDayOfMonth(28)), null);
        }
        for (MonthlyView item : monthlyThatGoOn(profile)) {
            if (item.description().equals(WAITING_BILL)) {
                for (YearMonth month = item.firstMonth(); month.isBefore(YearMonth.from(today)); month = month.plusMonths(1)) {
                    monthlyExpenses.pay(profile, item.id(), month, item.amount());
                }
            }
        }
    }

    private List<MonthlyView> monthlyThatGoOn(OpenProfile profile) {
        return monthlyExpenses.listFor(profile).stream().filter(item -> item.lastMonth() == null).toList();
    }

    /** Fills in what is missing, which after New Year is the target of the new year. */
    private void addTargets(OpenProfile profile, OpenProfile other, IntFunction<BigDecimal> samples, LocalDate today) {
        int thisYear = today.getYear();
        if (targets.targetsOf(profile).isEmpty() && !targets.hasHistory(profile)) {
            addTargetHistory(profile, other, samples, today);
        }
        List<Integer> years = targets.targetsOf(profile).stream().map(PortfolioTarget::getTargetYear).toList();
        if (!years.contains(thisYear)) {
            targets.set(profile, thisYear, samples.apply(thisYear), clock.instant());
        }
        if (years.stream().allMatch(year -> year == thisYear)) {
            targets.set(profile, thisYear + 4, samples.apply(thisYear + 4), clock.instant());
        }
    }

    /** What was done with the targets of a new demo account in the months before. */
    private void addTargetHistory(OpenProfile profile, OpenProfile other, IntFunction<BigDecimal> samples, LocalDate today) {
        int thisYear = today.getYear();
        BigDecimal now = samples.apply(thisYear);
        BigDecimal later = samples.apply(thisYear + 4);
        BigDecimal less = BigDecimal.valueOf(50_000);
        targets.set(profile, thisYear, now.subtract(less), at(today.minusDays(340), 20, 12));
        targets.set(other, thisYear, now, at(today.minusDays(170), 9, 47));
        targets.set(other, thisYear + 4, later.subtract(less), at(today.minusDays(43), 13, 31));
        targets.set(profile, thisYear + 4, later, at(today.minusDays(19), 21, 26));
    }

    /** The targets of the two years before this one, and what became of them. Where that is null, the ledger tells. */
    private void addPastTargets(OpenProfile profile, IntFunction<BigDecimal> samples, IntFunction<BigDecimal> worths,
            LocalDate today) {
        List<PastTarget> known = targets.pastTargetsOf(profile);
        for (int year = today.getYear() - 2; year < today.getYear(); year++) {
            int wanted = year;
            BigDecimal worth = worths.apply(year);
            Optional<PastTarget> past = known.stream().filter(item -> item.year() == wanted).findFirst();
            if (past.isEmpty() || past.get().worth() == null && worth != null) {
                BigDecimal amount = past.map(PastTarget::amount).orElseGet(() -> samples.apply(wanted));
                targets.setPast(profile, year, amount, worth, at(LocalDate.of(year, 1, 5), 20, 12));
            }
        }
    }

    private Instant at(LocalDate day, int hour, int minute) {
        return day.atTime(hour, minute).atZone(clock.getZone()).toInstant();
    }

    /** What happens in a month. That never changes, so it can be added all at once or day by day. */
    private abstract static class SampleMonth {

        final List<Expense> expenses = new ArrayList<>();
        final List<Income> income = new ArrayList<>();
        final YearMonth month;
        final int raises; // salary, rent and savings go up every January
        final boolean summer; // fans and air conditioning
        private final SplittableRandom random;

        SampleMonth(YearMonth month, int seed) {
            this.month = month;
            raises = month.getYear() - 2026;
            summer = month.getMonthValue() >= 4 && month.getMonthValue() <= 6;
            random = new SplittableRandom(seed + month.getYear() * 12L + month.getMonthValue());
        }

        void add(OpenProfile profile, int day, Category category, String description, int rupees) {
            expenses.add(new Expense(profile.id(), profile.userId(), description, category, BigDecimal.valueOf(rupees), month.atDay(day)));
        }

        void add(OpenProfile profile, int day, String description, BigDecimal amount) {
            income.add(new Income(profile.id(), profile.userId(), description, amount, month.atDay(day)));
        }

        int anyDay() {
            return between(1, month.lengthOfMonth());
        }

        int between(int low, int high) {
            return random.nextInt(low, high + 1);
        }

        String pick(String[] options) {
            return options[random.nextInt(options.length)];
        }
    }

    /** In the ledger that the demo account has for itself. */
    private static class OwnMonth extends SampleMonth {

        private final OpenProfile own;

        OwnMonth(OpenProfile own, YearMonth month) {
            super(month, SEED);
            this.own = own;
            addIncome();
            addRegularExpenses();
            addOtherExpenses();
            addYearlyExpenses();
        }

        private void addIncome() {
            add(own, 1, "Salary", BigDecimal.valueOf(54000 + 4000 * raises));
            if (month.getMonthValue() % 3 == 0) {
                BigDecimal interest = new BigDecimal(QUARTERLY_INTEREST[month.getMonthValue() / 3 - 1]);
                add(own, month.lengthOfMonth(), "Savings account interest", interest);
            }
            if (month.getMonth() == Month.OCTOBER) {
                add(own, 15, "Diwali bonus", BigDecimal.valueOf(20000 + 2500 * raises));
            }
        }

        private void addRegularExpenses() {
            add(own, 1, Category.HOUSING, "House rent", 18500 + 1000 * raises);
            add(own, 3, Category.POCKET_MONEY, "For my little brother", 1500 + 250 * raises);
            add(own, 5, Category.BILLS, "Broadband", 799);
            add(own, 7, Category.SAVINGS, "Index fund SIP", 4000 + 500 * raises);
            add(own, 8, Category.BILLS, ELECTRICITY, between(summer ? 1900 : 850, summer ? 3100 : 1500));
            add(own, 10, Category.EMI, "Phone EMI", 999);
            add(own, 12, Category.BILLS, "Mobile recharge", 349);
            for (int week = 0; week < 4; week++) {
                add(own, 2 + week * 7, Category.GROCERIES, pick(GROCERIES), between(700, 2300));
            }
        }

        private void addOtherExpenses() {
            for (int i = 0; i < 3; i++) {
                add(own, anyDay(), Category.EATING_OUT, pick(MEALS), between(250, 2100));
            }
            for (int i = 0; i < 2; i++) {
                add(own, anyDay(), Category.TRANSPORT, pick(RIDES), between(300, 1600));
            }
            add(own, anyDay(), Category.ENTERTAINMENT, pick(FUN), between(250, 1200));
            if (between(1, 3) == 1) {
                add(own, anyDay(), Category.HEALTH, "Pharmacy", between(150, 1400));
            }
            if (between(1, 3) == 1) {
                add(own, anyDay(), Category.SHOPPING, pick(SHOPS), between(900, 5200));
            }
        }

        private void addYearlyExpenses() {
            switch (month.getMonth()) {
                case MARCH -> add(own, 14, Category.HEALTH, "Health insurance premium", between(13500, 16500));
                case MAY -> add(own, 18, Category.TRAVEL, "Train tickets home", between(3200, 5200));
                case JULY -> add(own, 6, Category.EDUCATION, "Online course", between(2900, 6900));
                case OCTOBER -> add(own, 19, Category.SHOPPING, "Diwali gifts and sweets", between(7500, 12500));
                case DECEMBER -> add(own, 20, Category.TRAVEL, "Year-end trip to Goa", between(16500, 24500));
                default -> { }
            }
        }
    }

    /** In the joint profile: a home that two people share. */
    private static class JointMonth extends SampleMonth {

        private final OpenProfile one;
        private final OpenProfile other;

        JointMonth(OpenProfile one, OpenProfile other, YearMonth month) {
            super(month, JOINT_SEED);
            this.one = one;
            this.other = other;
            addShares();
            addRegularExpenses();
            addOtherExpenses();
            addYearlyExpenses();
        }

        private void addShares() {
            add(one, 1, "Monthly share", BigDecimal.valueOf(30000 + 2000 * raises));
            add(other, 1, "Monthly share", BigDecimal.valueOf(30000 + 2000 * raises));
        }

        private void addRegularExpenses() {
            add(one, 2, Category.HOUSING, "House rent", 25000 + 1500 * raises);
            add(other, 3, Category.BILLS, "Cook and cleaning", 4200 + 300 * raises);
            add(one, 5, Category.POCKET_MONEY, "For the children", 2000 + 500 * raises);
            add(other, 6, Category.BILLS, ELECTRICITY, between(summer ? 2200 : 1100, summer ? 3900 : 1900));
            add(other, 7, Category.SAVINGS, "Recurring deposit", 5000 + 500 * raises);
            add(one, 10, Category.BILLS, "Broadband", 999);
            add(one, 12, Category.EMI, "Fridge EMI", 1450);
            for (int week = 0; week < 4; week++) {
                add(either(), 4 + week * 7, Category.GROCERIES, pick(GROCERIES), between(900, 2600));
            }
        }

        private void addOtherExpenses() {
            for (int i = 0; i < 2; i++) {
                add(either(), anyDay(), Category.EATING_OUT, pick(MEALS_OUT), between(600, 2400));
            }
            add(either(), anyDay(), Category.ENTERTAINMENT, pick(EVENINGS), between(300, 1400));
            if (between(1, 3) == 1) {
                add(either(), anyDay(), Category.SHOPPING, pick(FURNISHINGS), between(900, 4800));
            }
            if (between(1, 4) == 1) {
                add(either(), anyDay(), Category.HEALTH, "Pharmacy", between(150, 1200));
            }
        }

        private void addYearlyExpenses() {
            switch (month.getMonth()) {
                case JANUARY -> add(one, 17, Category.TRAVEL, "Holiday in Kerala", between(18000, 24000));
                case MAY -> add(other, 16, Category.TRAVEL, "Weekend in Coorg", between(9000, 14000));
                case OCTOBER -> add(other, 18, Category.SHOPPING, "Diwali lights and sweets", between(5000, 9000));
                default -> { }
            }
        }

        private OpenProfile either() {
            return between(1, 2) == 1 ? one : other;
        }
    }
}
