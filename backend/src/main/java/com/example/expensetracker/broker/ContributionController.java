package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.YearMonth;
import java.util.List;

import com.example.expensetracker.broker.BrokerMonths.MonthEnd;
import com.example.expensetracker.broker.ContributionRepository.Person;
import com.example.expensetracker.expense.ExpenseRepository;
import com.example.expensetracker.expense.ExpenseRepository.YearInvested;
import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * What each of the people in a joint profile has invested. The money at their brokers is among it once they have added it, which
 * everyone can only do for themselves, and take out again at any time. Every call answers with how it is afterwards.
 */
@RestController
@RequestMapping("/api/contributions")
class ContributionController {

    /** @param months what was there at the end of each month in which it was read, from the month on in which it was added */
    record AtBroker(Broker code, String label, BigDecimal shares, BigDecimal cash, Instant readAt, List<MonthEnd> months) {
    }

    /** @param since the month in which they added it. What they had before is nobody else's business. */
    record Added(String username, YearMonth since, List<AtBroker> brokers) {
    }

    /**
     * @param added those who added the money at their brokers
     * @param ledger what each person put into savings and investments according to the ledger, year by year
     */
    record Contributions(List<Added> added, List<YearInvested> ledger) {
    }

    private final ContributionRepository contributions;
    private final BrokerAccountRepository accounts;
    private final BrokerMonths months;
    private final ExpenseRepository expenses;
    private final ProfileService profiles;
    private final Clock clock;

    ContributionController(ContributionRepository contributions, BrokerAccountRepository accounts, BrokerMonths months,
            ExpenseRepository expenses, ProfileService profiles, Clock clock) {
        this.contributions = contributions;
        this.accounts = accounts;
        this.months = months;
        this.expenses = expenses;
        this.profiles = profiles;
        this.clock = clock;
    }

    @GetMapping
    Contributions list(OpenProfile profile) {
        requireJoint(profile);
        List<Added> added = contributions.peopleIn(profile.id()).stream().map(this::addedBy).toList();
        return new Contributions(added, expenses.investedByYear(profile.id()));
    }

    @PutMapping("/mine")
    Contributions add(OpenProfile profile) {
        requireJoint(profile);
        if (contributions.findByProfileIdAndUserId(profile.id(), profile.userId()).isEmpty()) {
            try {
                contributions.save(new Contribution(profile.id(), profile.userId(), clock.instant()));
                profiles.changed(profile);
            }
            catch (DataIntegrityViolationException e) {
                // from another browser, a moment earlier
            }
        }
        return list(profile);
    }

    @DeleteMapping("/mine")
    Contributions takeOut(OpenProfile profile) {
        contributions.findByProfileIdAndUserId(profile.id(), profile.userId()).ifPresent(mine -> {
            contributions.delete(mine);
            profiles.changed(profile);
        });
        return list(profile);
    }

    private Added addedBy(Person person) {
        YearMonth since = months.monthOf(person.addedAt());
        List<AtBroker> brokers = accounts.findByUserIdOrderById(person.userId()).stream()
            .map(account -> new AtBroker(account.getBroker(), account.getBroker().getLabel(), account.getShares(), account.getCash(),
                account.getReadAt(), months.of(account, since)))
            .toList();
        return new Added(person.username(), since, brokers);
    }

    /** In one's own ledger there is nobody else to show anything to. */
    private void requireJoint(OpenProfile profile) {
        if (!profiles.isJoint(profile)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }
}
