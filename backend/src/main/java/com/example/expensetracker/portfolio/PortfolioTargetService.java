package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Collectors;

import com.example.expensetracker.portfolio.PortfolioResultRepository.Worth;
import com.example.expensetracker.portfolio.TargetChange.Status;
import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A profile can have two targets: one for the current year and one for a later year. The later one becomes the current
 * one by itself when its year begins. Those of the years that are over stay, together with what became of them. All
 * changes go through here, so that each leaves a line in the audit history.
 */
@Service
public class PortfolioTargetService {

    /**
     * A year that is over: its target, or null if it had none, and what the investments were worth at its end, or null if
     * only the ledger can tell.
     */
    public record PastTarget(int year, BigDecimal amount, BigDecimal worth) {
    }

    private final PortfolioTargetRepository targets;
    private final PortfolioResultRepository results;
    private final TargetChangeRepository history;
    private final ProfileService profiles;
    private final Clock clock;
    private int keptUntil; // the year whose results were kept the last time

    PortfolioTargetService(PortfolioTargetRepository targets, PortfolioResultRepository results, TargetChangeRepository history,
            ProfileService profiles, Clock clock) {
        this.targets = targets;
        this.results = results;
        this.history = history;
        this.profiles = profiles;
        this.clock = clock;
    }

    /** Those that still count, the nearest first. */
    public List<PortfolioTarget> targetsOf(OpenProfile profile) {
        return targets.findByProfileIdAndTargetYearGreaterThanEqualOrderByTargetYear(profile.id(), thisYear());
    }

    /** The latest first. */
    public List<PastTarget> pastTargetsOf(OpenProfile profile) {
        Map<Integer, PastTarget> years = new TreeMap<>(Comparator.reverseOrder());
        for (PortfolioResult result : results.findByProfileId(profile.id())) {
            years.put(result.getResultYear(), new PastTarget(result.getResultYear(), null, result.getWorth()));
        }
        for (PortfolioTarget target : targets.findByProfileIdAndTargetYearLessThan(profile.id(), thisYear())) {
            PastTarget result = years.get(target.getTargetYear());
            years.put(target.getTargetYear(),
                new PastTarget(target.getTargetYear(), target.getAmount(), result == null ? null : result.worth()));
        }
        return new ArrayList<>(years.values());
    }

    List<TargetChangeRepository.Line> historyOf(OpenProfile profile) {
        return history.lines(profile.id());
    }

    public boolean hasHistory(OpenProfile profile) {
        return history.existsByProfileId(profile.id());
    }

    /** Sets the target for the current year or, for any other year, the later one. That may move it to another year. */
    @Transactional
    public void set(OpenProfile profile, int year, BigDecimal amount, Instant when) {
        Optional<PortfolioTarget> existing = targetsOf(profile).stream()
            .filter(target -> (target.getTargetYear() == thisYear()) == (year == thisYear()))
            .findFirst();
        save(profile, existing, year, amount, when);
    }

    /**
     * Writes down what the target of a year that is over was, and what the investments were worth at its end, or null if
     * the ledger can tell.
     */
    @Transactional
    public void setPast(OpenProfile profile, int year, BigDecimal amount, BigDecimal worth, Instant when) {
        save(profile, targets.findByProfileIdAndTargetYear(profile.id(), year), year, amount, when);
        if (worth == null) {
            return;
        }
        PortfolioResult result = results.findByProfileIdAndResultYear(profile.id(), year)
            .orElseGet(() -> new PortfolioResult(profile.id(), year, worth));
        result.setWorth(worth);
        results.save(result);
        profiles.changed(profile);
    }

    private void save(OpenProfile profile, Optional<PortfolioTarget> existing, int year, BigDecimal amount, Instant when) {
        if (existing.isEmpty()) {
            targets.save(new PortfolioTarget(profile.id(), year, amount));
            write(profile, when, Status.ADDED, null, null, year, amount);
            return;
        }
        PortfolioTarget target = existing.get();
        if (target.getTargetYear() == year && target.getAmount().compareTo(amount) == 0) {
            return; // saved without a change
        }
        write(profile, when, Status.CHANGED, target.getTargetYear(), target.getAmount(), year, amount);
        target.update(year, amount);
        targets.save(target);
    }

    @Transactional
    void remove(OpenProfile profile, int year, Instant when) {
        targets.findByProfileIdAndTargetYear(profile.id(), year).ifPresent(target -> {
            targets.delete(target);
            write(profile, when, Status.REMOVED, year, target.getAmount(), null, null);
        });
        results.findByProfileIdAndResultYear(profile.id(), year).ifPresent(results::delete);
    }

    /**
     * Keeps what the money at everybody's brokers came to when a year ended, because later on only the amounts of that day
     * are known. What was read on New Year's Day still counts. Looks every minute, because the computer may be asleep at
     * midnight.
     */
    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(cron = "1 * * * * *")
    @Transactional
    public synchronized void keepResults() {
        int year = thisYear() - 1;
        if (year == keptUntil) {
            return;
        }
        Instant nextDay = LocalDate.of(year + 1, 1, 2).atStartOfDay(clock.getZone()).toInstant();
        for (Worth worth : results.atTheBrokers(nextDay)) {
            keep(worth, year);
        }
        // In a joint profile, those who did not add the money at their brokers count with what they put in according to the ledger
        List<Worth> together = results.addedTogether(nextDay);
        Map<Long, BigDecimal> inTheLedger = results
            .inTheLedger(together.stream().map(Worth::profileId).toList(), LocalDate.of(year, 12, 31), nextDay).stream()
            .collect(Collectors.toMap(Worth::profileId, Worth::amount));
        for (Worth worth : together) {
            BigDecimal others = inTheLedger.getOrDefault(worth.profileId(), BigDecimal.ZERO);
            keep(new Worth(worth.profileId(), worth.amount().add(others)), year);
        }
        keptUntil = year;
    }

    /** Someone may have entered it already. */
    private void keep(Worth worth, int year) {
        if (results.findByProfileIdAndResultYear(worth.profileId(), year).isEmpty()) {
            results.save(new PortfolioResult(worth.profileId(), year, worth.amount().max(BigDecimal.ZERO)));
        }
    }

    private void write(OpenProfile profile, Instant when, Status status, Integer oldYear, BigDecimal oldAmount, Integer newYear,
            BigDecimal newAmount) {
        history.save(new TargetChange(profile.id(), profile.userId(), when, status, oldYear, oldAmount, newYear, newAmount));
        profiles.changed(profile);
    }

    private int thisYear() {
        return LocalDate.now(clock).getYear();
    }
}
