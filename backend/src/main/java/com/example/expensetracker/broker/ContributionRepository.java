package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface ContributionRepository extends JpaRepository<Contribution, Long> {

    /** What someone who added theirs has at a broker, as it was last read. The broker is null if they have none left. */
    record Line(String username, Broker broker, BigDecimal shares, BigDecimal cash, Instant readAt) {
    }

    Optional<Contribution> findByProfileIdAndUserId(Long profileId, Long userId);

    /** The joint profiles to which someone added theirs. */
    @Query("select c.profileId from Contribution c where c.userId = :userId")
    List<Long> profilesOf(Long userId);

    /** This is all that anyone gets to see of other people's brokers: amounts, and only of those who added them. */
    @Query("""
        select u.username, a.broker, a.shares, a.cash, a.readAt
        from Contribution c join UserAccount u on u.id = c.userId left join BrokerAccount a on a.userId = c.userId
        where c.profileId = :profileId
        order by c.id, a.id""")
    List<Line> linesOf(Long profileId);
}
