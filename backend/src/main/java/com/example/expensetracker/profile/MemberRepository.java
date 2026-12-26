package com.example.expensetracker.profile;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface MemberRepository extends JpaRepository<Member, Long> {

    /** @param joinedAt null for as long as the invitation is open */
    record Person(Long profileId, Long userId, String username, Instant joinedAt) {
    }

    Optional<Member> findByProfileIdAndUserId(Long profileId, Long userId);

    boolean existsByProfileIdAndUserIdAndJoinedAtIsNotNull(Long profileId, Long userId);

    long countByProfileId(Long profileId);

    /** Everyone in these profiles, in the order in which they were invited. The owner is always the first. */
    @Query("""
        select m.profileId, m.userId, u.username, m.joinedAt
        from Member m join UserAccount u on u.id = m.userId
        where m.profileId in :profileIds
        order by m.id""")
    List<Person> peopleIn(Collection<Long> profileIds);
}
