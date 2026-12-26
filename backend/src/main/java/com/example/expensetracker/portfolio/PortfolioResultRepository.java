package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface PortfolioResultRepository extends JpaRepository<PortfolioResult, Long> {

    record Worth(Long profileId, BigDecimal amount) {
    }

    List<PortfolioResult> findByProfileId(Long profileId);

    Optional<PortfolioResult> findByProfileIdAndResultYear(Long profileId, int year);

    /** The money at everybody's brokers, as it was read for the last time, if that was before this time. */
    @Query("""
        select p.id, sum(a.shares + a.cash)
        from BrokerAccount a join Profile p on p.ownerId = a.userId and p.name = ''
        where a.readAt < :time
        group by p.id""")
    List<Worth> atTheBrokers(Instant time);
}
