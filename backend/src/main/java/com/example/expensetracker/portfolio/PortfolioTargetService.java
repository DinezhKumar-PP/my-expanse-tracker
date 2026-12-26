package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import com.example.expensetracker.portfolio.TargetChange.Status;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Everyone can have two targets: one for the current year and one for a later year. The later one becomes the current
 * one by itself when its year begins. All changes go through here, so that each leaves a line in the audit history.
 */
@Service
public class PortfolioTargetService {

    private final PortfolioTargetRepository targets;
    private final TargetChangeRepository history;
    private final Clock clock;

    PortfolioTargetService(PortfolioTargetRepository targets, TargetChangeRepository history, Clock clock) {
        this.targets = targets;
        this.history = history;
        this.clock = clock;
    }

    /** The nearest first. Those of years that are over do not count any more. */
    public List<PortfolioTarget> targetsOf(Long userId) {
        return targets.findByUserIdAndTargetYearGreaterThanEqualOrderByTargetYear(userId, thisYear());
    }

    List<TargetChangeRepository.Line> historyOf(Long userId) {
        return history.findByUserIdOrderByIdDesc(userId);
    }

    public boolean hasHistory(Long userId) {
        return !historyOf(userId).isEmpty();
    }

    /** Sets the target for the current year or, for any other year, the later one. That may move it to another year. */
    @Transactional
    public void set(Long userId, int year, BigDecimal amount, Instant when) {
        Optional<PortfolioTarget> existing = targetsOf(userId).stream()
            .filter(target -> (target.getTargetYear() == thisYear()) == (year == thisYear()))
            .findFirst();
        if (existing.isEmpty()) {
            targets.save(new PortfolioTarget(userId, year, amount));
            history.save(new TargetChange(userId, when, Status.ADDED, null, null, year, amount));
            return;
        }
        PortfolioTarget target = existing.get();
        if (target.getTargetYear() == year && target.getAmount().compareTo(amount) == 0) {
            return; // saved without a change
        }
        history.save(new TargetChange(userId, when, Status.CHANGED, target.getTargetYear(), target.getAmount(), year, amount));
        target.update(year, amount);
        targets.save(target);
    }

    @Transactional
    public void remove(Long userId, int year, Instant when) {
        targetsOf(userId).stream().filter(target -> target.getTargetYear() == year).forEach(target -> {
            targets.delete(target);
            history.save(new TargetChange(userId, when, Status.REMOVED, year, target.getAmount(), null, null));
        });
    }

    private int thisYear() {
        return LocalDate.now(clock).getYear();
    }
}
