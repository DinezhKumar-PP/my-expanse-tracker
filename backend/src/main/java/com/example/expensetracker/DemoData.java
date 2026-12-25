package com.example.expensetracker;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import com.example.expensetracker.expense.Category;
import com.example.expensetracker.expense.Expense;
import com.example.expensetracker.expense.ExpenseRepository;
import com.example.expensetracker.income.Income;
import com.example.expensetracker.income.IncomeRepository;
import com.example.expensetracker.user.UserAccount;
import com.example.expensetracker.user.UserAccountRepository;
import com.example.expensetracker.user.UserService;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** In development, creates a demo account with sample expenses and income for this year and the two before. */
@Component
@Profile("dev")
class DemoData implements ApplicationRunner {

    private static final String[] GROCERIES = { "Weekly groceries", "Vegetables and fruit", "Milk and bread", "Rice, dal and oil" };
    private static final String[] MEALS = { "Lunch with colleagues", "Dinner with friends", "Coffee and snacks", "Family dinner" };
    private static final String[] RIDES = { "Petrol", "Metro card top-up", "Auto to the station", "Cab to the airport" };
    private static final String[] FUN = { "Movie tickets", "Streaming subscription", "Concert tickets", "Board game" };
    private static final String[] SHOPS = { "New shoes", "Kitchen shelf", "Winter jacket", "Headphones" };
    private static final String[] QUARTERLY_INTEREST = { "412.35", "468.90", "505.15", "537.60" };

    private final UserService users;
    private final UserAccountRepository accounts;
    private final ExpenseRepository expenses;
    private final IncomeRepository income;
    private final Clock clock;
    private final String email;
    private final String password;
    private final Random random = new Random(2026); // fixed seed: everyone gets the same sample data

    DemoData(UserService users, UserAccountRepository accounts, ExpenseRepository expenses, IncomeRepository income,
            Clock clock, @Value("${app.demo.email}") String email, @Value("${app.demo.password}") String password) {
        this.users = users;
        this.accounts = accounts;
        this.expenses = expenses;
        this.income = income;
        this.clock = clock;
        this.email = email;
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        LocalDate today = LocalDate.now(clock);
        Long userId = accounts.findByEmail(email).map(UserAccount::getId).orElse(null);
        if (userId == null) {
            userId = users.register("Demo User", email, password).getId();
            expenses.saveAll(sampleExpenses(userId, today));
        }
        // Checked separately: older demo accounts have expenses, but may not have these yet.
        if (!income.existsByUserId(userId)) {
            income.saveAll(sampleIncome(userId, today));
        }
        if (!expenses.existsByUserIdAndCategory(userId, Category.SAVINGS)) {
            expenses.saveAll(sampleSavings(userId, today));
        }
    }

    private static List<Income> sampleIncome(Long userId, LocalDate today) {
        List<Income> sample = new ArrayList<>();
        for (int year = today.getYear() - 2; year <= today.getYear(); year++) {
            int yearsAgo = today.getYear() - year;
            for (int month = 1; month <= 12; month++) {
                sample.add(new Income(userId, "Salary", BigDecimal.valueOf(54000 - 4000 * yearsAgo), LocalDate.of(year, month, 1)));
            }
            for (int quarter = 1; quarter <= 4; quarter++) {
                sample.add(new Income(userId, "Savings account interest", new BigDecimal(QUARTERLY_INTEREST[quarter - 1]),
                    YearMonth.of(year, quarter * 3).atEndOfMonth()));
            }
            sample.add(new Income(userId, "Diwali bonus", BigDecimal.valueOf(20000 - 2500 * yearsAgo), LocalDate.of(year, 10, 15)));
        }
        sample.removeIf(entry -> entry.getReceivedOn().isAfter(today));
        return sample;
    }

    private List<Expense> sampleExpenses(Long userId, LocalDate today) {
        List<Expense> sample = new ArrayList<>();
        for (int year = today.getYear() - 2; year <= today.getYear(); year++) {
            int yearsAgo = today.getYear() - year;
            for (int month = 1; month <= 12; month++) {
                addMonth(sample, userId, year, month, yearsAgo);
            }
            addYearlyItems(sample, userId, year);
        }
        sample.removeIf(expense -> expense.getSpentOn().isAfter(today));
        return sample;
    }

    private static List<Expense> sampleSavings(Long userId, LocalDate today) {
        List<Expense> sample = new ArrayList<>();
        for (int year = today.getYear() - 2; year <= today.getYear(); year++) {
            for (int month = 1; month <= 12; month++) {
                add(sample, userId, year, month, 7, Category.SAVINGS, "Index fund SIP", 4000 - 500 * (today.getYear() - year));
            }
        }
        sample.removeIf(expense -> expense.getSpentOn().isAfter(today));
        return sample;
    }

    private void addMonth(List<Expense> sample, Long userId, int year, int month, int yearsAgo) {
        boolean summer = month >= 4 && month <= 6; // fans and air conditioning
        add(sample, userId, year, month, 1, Category.HOUSING, "House rent", 18500 - 1000 * yearsAgo);
        add(sample, userId, year, month, 5, Category.BILLS, "Broadband", 799);
        add(sample, userId, year, month, 8, Category.BILLS, "Electricity bill", between(summer ? 1900 : 850, summer ? 3100 : 1500));
        add(sample, userId, year, month, 12, Category.BILLS, "Mobile recharge", 349);
        for (int week = 0; week < 4; week++) {
            add(sample, userId, year, month, 2 + week * 7, Category.GROCERIES, pick(GROCERIES), between(700, 2300));
        }
        for (int i = 0; i < 3; i++) {
            add(sample, userId, year, month, 1 + random.nextInt(28), Category.EATING_OUT, pick(MEALS), between(250, 2100));
        }
        for (int i = 0; i < 2; i++) {
            add(sample, userId, year, month, 1 + random.nextInt(28), Category.TRANSPORT, pick(RIDES), between(300, 1600));
        }
        add(sample, userId, year, month, 1 + random.nextInt(28), Category.ENTERTAINMENT, pick(FUN), between(250, 1200));
        if (random.nextInt(3) == 0) {
            add(sample, userId, year, month, 1 + random.nextInt(28), Category.HEALTH, "Pharmacy", between(150, 1400));
        }
        if (random.nextInt(3) == 0) {
            add(sample, userId, year, month, 1 + random.nextInt(28), Category.SHOPPING, pick(SHOPS), between(900, 5200));
        }
    }

    private void addYearlyItems(List<Expense> sample, Long userId, int year) {
        add(sample, userId, year, 3, 14, Category.HEALTH, "Health insurance premium", between(13500, 16500));
        add(sample, userId, year, 5, 18, Category.TRAVEL, "Train tickets home", between(3200, 5200));
        add(sample, userId, year, 7, 6, Category.EDUCATION, "Online course", between(2900, 6900));
        add(sample, userId, year, 10, 19, Category.SHOPPING, "Diwali gifts and sweets", between(7500, 12500));
        add(sample, userId, year, 12, 20, Category.TRAVEL, "Year-end trip to Goa", between(16500, 24500));
    }

    private static void add(List<Expense> sample, Long userId, int year, int month, int day, Category category,
            String description, int rupees) {
        sample.add(new Expense(userId, description, category, BigDecimal.valueOf(rupees), LocalDate.of(year, month, day)));
    }

    private int between(int low, int high) {
        return low + random.nextInt(high - low + 1);
    }

    private String pick(String[] options) {
        return options[random.nextInt(options.length)];
    }
}
