package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

/** The query takes the user's id, so nobody can reach another person's history. */
interface TargetChangeRepository extends JpaRepository<TargetChange, Long> {

    /** A line as its owner gets to see it. */
    record Line(Long id, Instant changedAt, TargetChange.Status status, Integer oldYear, BigDecimal oldAmount,
            Integer newYear, BigDecimal newAmount) {
    }

    /** The latest first. */
    List<Line> findByUserIdOrderByIdDesc(Long userId);
}
