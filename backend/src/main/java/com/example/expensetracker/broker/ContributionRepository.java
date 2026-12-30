package com.example.expensetracker.broker;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface ContributionRepository extends JpaRepository<Contribution, Long> {

    /** Someone who added theirs. */
    record Person(Long userId, String username, Instant addedAt) {
    }

    Optional<Contribution> findByProfileIdAndUserId(Long profileId, Long userId);

    /** The joint profiles to which someone added theirs. */
    @Query("select c.profileId from Contribution c where c.userId = :userId")
    List<Long> profilesOf(Long userId);

    /** Only of these people do the others in a profile get to see what is at their brokers. */
    @Query("""
        select u.id, u.username, c.createdAt
        from Contribution c join UserAccount u on u.id = c.userId
        where c.profileId = :profileId
        order by c.id""")
    List<Person> peopleIn(Long profileId);
}
