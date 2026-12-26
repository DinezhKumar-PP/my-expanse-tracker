package com.example.expensetracker.profile;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

interface ProfileRepository extends JpaRepository<Profile, Long> {

    /** @param from the username of its owner */
    record Invitation(Long id, String name, String from) {
    }

    Optional<Profile> findByOwnerIdAndName(Long ownerId, String name);

    Optional<Profile> findByIdAndOwnerId(Long id, Long ownerId);

    long countByOwnerId(Long ownerId);

    /** Everything that someone can open. */
    @Query("""
        select p
        from Profile p join Member m on m.profileId = p.id
        where m.userId = :userId and m.joinedAt is not null
        order by p.id""")
    List<Profile> joinedBy(Long userId);

    /** The ones that someone has not answered yet. */
    @Query("""
        select p.id, p.name, u.username
        from Profile p join Member m on m.profileId = p.id join UserAccount u on u.id = p.ownerId
        where m.userId = :userId and m.joinedAt is null
        order by m.id""")
    List<Invitation> invitationsFor(Long userId);

    @Transactional
    @Modifying
    @Query("update Profile p set p.revision = p.revision + 1 where p.id = :id")
    void raiseRevision(Long id);

    /** Leaves the revision alone, which someone else may be raising at the same time. */
    @Transactional
    @Modifying
    @Query("update Profile p set p.name = :name where p.id = :id")
    void rename(Long id, String name);
}
