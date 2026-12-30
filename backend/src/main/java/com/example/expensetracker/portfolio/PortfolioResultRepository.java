package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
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

    /** The same for joint profiles, of those people who have added it there. */
    @Query("""
        select c.profileId, sum(a.shares + a.cash)
        from Contribution c join BrokerAccount a on a.userId = c.userId
        where a.readAt < :time
        group by c.profileId""")
    List<Worth> addedTogether(Instant time);

    /** What everyone else in these profiles put into savings and investments until a day, less what they took out again. */
    @Query("""
        select e.profileId, sum(case when e.category = SAVINGS then e.amount else -e.amount end)
        from Expense e
        where e.profileId in :profileIds and e.category in (SAVINGS, SAVINGS_OUT) and e.spentOn <= :until
            and not exists (
                select 1
                from Contribution c join BrokerAccount a on a.userId = c.userId
                where c.profileId = e.profileId and c.userId = e.userId and a.readAt < :time)
        group by e.profileId""")
    List<Worth> inTheLedger(Collection<Long> profileIds, LocalDate until, Instant time);
}
