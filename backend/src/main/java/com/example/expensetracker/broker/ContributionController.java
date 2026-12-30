package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.stream.Collectors;

import com.example.expensetracker.broker.ContributionRepository.Line;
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

    record AtBroker(Broker code, String label, BigDecimal shares, BigDecimal cash, Instant readAt) {
    }

    record Added(String username, List<AtBroker> brokers) {
    }

    /**
     * @param added those who added the money at their brokers
     * @param ledger what each person put into savings and investments according to the ledger, year by year
     */
    record Contributions(List<Added> added, List<YearInvested> ledger) {
    }

    private final ContributionRepository contributions;
    private final ExpenseRepository expenses;
    private final ProfileService profiles;

    ContributionController(ContributionRepository contributions, ExpenseRepository expenses, ProfileService profiles) {
        this.contributions = contributions;
        this.expenses = expenses;
        this.profiles = profiles;
    }

    @GetMapping
    Contributions list(OpenProfile profile) {
        requireJoint(profile);
        List<Added> added = contributions.linesOf(profile.id()).stream()
            .collect(Collectors.groupingBy(Line::username, LinkedHashMap::new,
                Collectors.filtering(line -> line.broker() != null,
                    Collectors.mapping(ContributionController::atBroker, Collectors.toList()))))
            .entrySet().stream()
            .map(person -> new Added(person.getKey(), person.getValue()))
            .toList();
        return new Contributions(added, expenses.investedByYear(profile.id()));
    }

    @PutMapping("/mine")
    Contributions add(OpenProfile profile) {
        requireJoint(profile);
        if (contributions.findByProfileIdAndUserId(profile.id(), profile.userId()).isEmpty()) {
            try {
                contributions.save(new Contribution(profile.id(), profile.userId()));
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

    private static AtBroker atBroker(Line line) {
        return new AtBroker(line.broker(), line.broker().getLabel(), line.shares(), line.cash(), line.readAt());
    }

    /** In one's own ledger there is nobody else to show anything to. */
    private void requireJoint(OpenProfile profile) {
        if (!profiles.isJoint(profile)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }
}
