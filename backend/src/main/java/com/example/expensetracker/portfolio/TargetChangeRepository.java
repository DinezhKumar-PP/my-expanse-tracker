package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Every query takes the id of a profile, so nobody can reach the history of another one. */
interface TargetChangeRepository extends JpaRepository<TargetChange, Long> {

    /** A line as people get to see it, with the username of who made the change. */
    record Line(Long id, Instant changedAt, TargetChange.Status status, Integer oldYear, BigDecimal oldAmount,
            Integer newYear, BigDecimal newAmount, String by) {
    }

    boolean existsByProfileId(Long profileId);

    /** The latest first. */
    @Query("""
        select c.id, c.changedAt, c.status, c.oldYear, c.oldAmount, c.newYear, c.newAmount, u.username
        from TargetChange c join UserAccount u on u.id = c.userId
        where c.profileId = :profileId
        order by c.changedAt desc, c.id desc""")
    List<Line> lines(Long profileId);
}
