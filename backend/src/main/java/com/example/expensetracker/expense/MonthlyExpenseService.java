package com.example.expensetracker.expense;

import static java.util.stream.Collectors.groupingBy;
import static java.util.stream.Collectors.mapping;
import static java.util.stream.Collectors.toList;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import com.example.expensetracker.ApiErrors;
import com.example.expensetracker.Years;
import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Expenses that come back every month. A month is a reminder with an estimated amount until someone marks it as paid. Only that
 * makes it an expense in the ledger, which stays as it is for as long as the month is marked.
 *
 * Whatever changes something here calls {@link ProfileService#changed} first of all. That keeps the profile to itself until it is
 * done, so that two people who press the same button at the same moment can't pay a month twice.
 */
@Service
public class MonthlyExpenseService {

    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.ENGLISH);

    /**
     * @param amount what to expect in every month that is not in the list
     * @param lastMonth null if there is no end
     */
    public record MonthlyView(Long id, String description, Category category, BigDecimal amount, int dueDay, YearMonth firstMonth,
            YearMonth lastMonth, String by, List<MonthView> months) {
    }

    /**
     * A month with an amount of its own.
     *
     * @param expenseId the entry in the ledger, or null as long as it is not paid
     */
    public record MonthView(YearMonth month, BigDecimal amount, Long expenseId, LocalDate paidOn) {
    }

    /**
     * @param id of the monthly expense
     * @param title its description or, without one, its category
     */
    public record OpenPayment(Long id, String title, BigDecimal amount, LocalDate dueOn) {
    }

    private final MonthlyExpenseRepository monthlyExpenses;
    private final MonthlyPaymentRepository payments;
    private final ExpenseRepository expenses;
    private final ProfileService profiles;
    private final Clock clock;

    MonthlyExpenseService(MonthlyExpenseRepository monthlyExpenses, MonthlyPaymentRepository payments, ExpenseRepository expenses,
            ProfileService profiles, Clock clock) {
        this.monthlyExpenses = monthlyExpenses;
        this.payments = payments;
        this.expenses = expenses;
        this.profiles = profiles;
        this.clock = clock;
    }

    public List<MonthlyView> listFor(OpenProfile profile) {
        Map<Long, List<MonthView>> months = payments.lines(profile.id()).stream()
            .collect(groupingBy(MonthlyPaymentRepository.Line::monthlyExpenseId, mapping(
                line -> new MonthView(YearMonth.from(line.dueMonth()), line.amount(), line.expenseId(), line.paidOn()), toList())));
        return monthlyExpenses.lines(profile.id()).stream()
            .map(line -> new MonthlyView(line.id(), line.description(), line.category(), line.amount(), line.dueDay(),
                YearMonth.from(line.firstMonth()), Optional.ofNullable(line.lastMonth()).map(YearMonth::from).orElse(null), line.by(),
                months.getOrDefault(line.id(), List.of())))
            .toList();
    }

    /** All that is due from one day to another, both included, and not paid yet. What is due first comes first. */
    public List<OpenPayment> openPayments(OpenProfile profile, LocalDate from, LocalDate until) {
        List<OpenPayment> open = new ArrayList<>();
        for (MonthlyExpense monthly : monthlyExpenses.findByProfileId(profile.id())) {
            for (YearMonth month = YearMonth.from(from); !month.isAfter(YearMonth.from(until)); month = month.plusMonths(1)) {
                LocalDate dueOn = monthly.dueIn(month);
                if (!monthly.includes(month) || dueOn.isBefore(from) || dueOn.isAfter(until)) {
                    continue;
                }
                Optional<MonthlyPayment> own = paymentFor(monthly.getId(), month);
                BigDecimal amount = own.map(MonthlyPayment::getAmount).orElse(monthly.getAmount());
                if (amount.signum() > 0 && own.filter(MonthlyPayment::isPaid).isEmpty()) {
                    String title = monthly.getDescription().isEmpty() ? monthly.getCategory().getLabel() : monthly.getDescription();
                    open.add(new OpenPayment(monthly.getId(), title, amount, dueOn));
                }
            }
        }
        open.sort(Comparator.comparing(OpenPayment::dueOn));
        return open;
    }

    /** Whether an expense is what was paid for a month. */
    boolean hasPaidWith(Long expenseId) {
        return payments.existsByExpenseId(expenseId);
    }

    /**
     * Makes an expense come back in every month after its own. As someone enters an expense once the money is spent, all that is
     * due by today counts as paid. After that, it waits to be marked as paid, month by month.
     *
     * @param first may be in the ledger already
     * @param until the last month, or null if there is no end
     */
    @Transactional
    public void start(OpenProfile profile, Expense first, YearMonth until) {
        YearMonth month = YearMonth.from(first.getSpentOn());
        if (until != null) {
            Years.check("until", until.atDay(1));
            if (until.isBefore(month)) {
                throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "until", "Choose " + month.format(MONTH) + " or later");
            }
        }
        profiles.changed(profile);
        MonthlyExpense monthly = monthlyExpenses.save(new MonthlyExpense(profile.id(), first, until));
        LocalDate today = LocalDate.now(clock);
        if (first.getSpentOn().isAfter(today)) {
            if (first.getId() != null) {
                expenses.delete(first); // it was in the ledger before its day
            }
            return;
        }
        enter(monthly, month, first);
        for (month = month.plusMonths(1); monthly.includes(month) && !monthly.dueIn(month).isAfter(today); month = month.plusMonths(1)) {
            enter(monthly, month, expenseOf(monthly, profile, monthly.getAmount(), monthly.dueIn(month)));
        }
    }

    /**
     * Changes what to expect in a month, where 0 means that there is nothing to pay.
     *
     * @param andLater whether that goes for all the months after it as well. The ones before it keep what they had.
     */
    @Transactional
    public void adjust(OpenProfile profile, Long id, YearMonth month, BigDecimal amount, boolean andLater) {
        profiles.changed(profile);
        MonthlyExpense monthly = find(profile, id, month);
        List<MonthlyPayment> fromThen = payments.findByMonthlyExpenseIdAndDueMonthGreaterThanEqual(id, month.atDay(1));
        Optional<MonthlyPayment> own = fromThen.stream().filter(payment -> payment.isFor(month)).findFirst();
        if (own.filter(MonthlyPayment::isPaid).isPresent()) {
            throw isPaid();
        }
        if (!andLater) {
            MonthlyPayment payment = own.orElseGet(() -> new MonthlyPayment(id, month, amount));
            payment.setAmount(amount);
            payments.save(payment);
            return;
        }
        List<LocalDate> before = payments.monthsBefore(id, month.atDay(1));
        for (YearMonth earlier = monthly.getFirstMonth(); earlier.isBefore(month); earlier = earlier.plusMonths(1)) {
            if (!before.contains(earlier.atDay(1))) {
                payments.save(new MonthlyPayment(id, earlier, monthly.getAmount()));
            }
        }
        payments.deleteAll(fromThen.stream().filter(payment -> !payment.isPaid()).toList());
        monthly.setAmount(amount);
    }

    /** Enters a month as an expense of the day it was due, or of today if that day is still to come in this month. */
    @Transactional
    public void pay(OpenProfile profile, Long id, YearMonth month, BigDecimal amount) {
        profiles.changed(profile);
        MonthlyExpense monthly = find(profile, id, month);
        if (paymentFor(id, month).filter(MonthlyPayment::isPaid).isPresent()) {
            return;
        }
        LocalDate today = LocalDate.now(clock);
        LocalDate due = monthly.dueIn(month);
        boolean isEarly = due.isAfter(today) && YearMonth.from(today).equals(month);
        enter(monthly, month, expenseOf(monthly, profile, amount, isEarly ? today : due));
    }

    /** Makes a month that was paid a reminder again, and takes it out of the ledger. */
    @Transactional
    void takeBack(OpenProfile profile, Long id, YearMonth month) {
        profiles.changed(profile);
        find(profile, id, month);
        paymentFor(id, month).filter(MonthlyPayment::isPaid).ifPresent(payment -> {
            Long expenseId = payment.getExpenseId();
            payment.takeBack();
            expenses.deleteById(expenseId);
        });
    }

    /** Ends it before a month. What was paid stays in the ledger. If that was for a later month, it is an ordinary expense now. */
    @Transactional
    void stop(OpenProfile profile, Long id, YearMonth from) {
        profiles.changed(profile);
        MonthlyExpense monthly = find(profile, id, from);
        payments.deleteAll(payments.findByMonthlyExpenseIdAndDueMonthGreaterThanEqual(id, from.atDay(1)));
        if (from.equals(monthly.getFirstMonth())) {
            monthlyExpenses.delete(monthly);
        }
        else {
            monthly.endWith(from.minusMonths(1));
        }
    }

    static RuntimeException isPaid() {
        return ApiErrors.forField(HttpStatus.CONFLICT, "form", "This month is paid. Mark it as not paid to change it.");
    }

    private void enter(MonthlyExpense monthly, YearMonth month, Expense expense) {
        expenses.save(expense);
        MonthlyPayment payment = paymentFor(monthly.getId(), month)
            .orElseGet(() -> new MonthlyPayment(monthly.getId(), month, expense.getAmount()));
        payment.payWith(expense);
        payments.save(payment);
    }

    /** Someone who has left the profile gets no new expenses. Then it belongs to whoever marks it as paid. */
    private Expense expenseOf(MonthlyExpense monthly, OpenProfile profile, BigDecimal amount, LocalDate day) {
        Long person = profiles.isMember(profile, monthly.getUserId()) ? monthly.getUserId() : profile.userId();
        return new Expense(profile.id(), person, monthly.getDescription(), monthly.getCategory(), amount, day);
    }

    private Optional<MonthlyPayment> paymentFor(Long id, YearMonth month) {
        return payments.findByMonthlyExpenseIdAndDueMonth(id, month.atDay(1));
    }

    private MonthlyExpense find(OpenProfile profile, Long id, YearMonth month) {
        return monthlyExpenses.findByIdAndProfileId(id, profile.id())
            .filter(monthly -> monthly.includes(month))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
