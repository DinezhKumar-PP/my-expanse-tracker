package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import com.example.expensetracker.portfolio.TargetChange.Status;
import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A profile can have two targets: one for the current year and one for a later year. The later one becomes the current
 * one by itself when its year begins. All changes go through here, so that each leaves a line in the audit history.
 */
@Service
public class PortfolioTargetService {

    private final PortfolioTargetRepository targets;
    private final TargetChangeRepository history;
    private final ProfileService profiles;
    private final Clock clock;

    PortfolioTargetService(PortfolioTargetRepository targets, TargetChangeRepository history, ProfileService profiles,
            Clock clock) {
        this.targets = targets;
        this.history = history;
        this.profiles = profiles;
        this.clock = clock;
    }

    /** The nearest first. Those of years that are over do not count any more. */
    public List<PortfolioTarget> targetsOf(OpenProfile profile) {
        return targets.findByProfileIdAndTargetYearGreaterThanEqualOrderByTargetYear(profile.id(), thisYear());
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
        targetsOf(profile).stream().filter(target -> target.getTargetYear() == year).forEach(target -> {
            targets.delete(target);
            write(profile, when, Status.REMOVED, year, target.getAmount(), null, null);
        });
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
