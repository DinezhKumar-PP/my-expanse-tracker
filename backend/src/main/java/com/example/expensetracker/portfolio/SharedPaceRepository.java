package com.example.expensetracker.portfolio;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface SharedPaceRepository extends JpaRepository<SharedPace, Long> {

    /** Someone who shares theirs. */
    record Person(Long userId, String username) {
    }

    Optional<SharedPace> findByProfileIdAndUserId(Long profileId, Long userId);

    /** Only of these people do the others in a profile get to see what they invest and keep in an average month. */
    @Query("""
        select u.id, u.username
        from SharedPace s join UserAccount u on u.id = s.userId
        where s.profileId = :profileId
        order by s.id""")
    List<Person> peopleIn(Long profileId);
}
