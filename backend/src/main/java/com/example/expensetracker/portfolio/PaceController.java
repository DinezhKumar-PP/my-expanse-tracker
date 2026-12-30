package com.example.expensetracker.portfolio;

import java.time.Clock;
import java.util.List;

import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * How much is invested and kept in an average month. In a joint profile, everyone can add what it is in their own ledger, but only
 * for themselves, and take it out again at any time. Every call answers with how it is afterwards.
 */
@RestController
@RequestMapping("/api/pace")
class PaceController {

    record Added(String username, Pace pace) {
    }

    /**
     * @param ledger according to this ledger
     * @param added those who added what it is in their own ledger
     * @param mine what one could add oneself, or has added. Null in one's own ledger, where it is all there is.
     */
    record Paces(Pace ledger, List<Added> added, Pace mine) {
    }

    private final PaceService paces;
    private final SharedPaceRepository shared;
    private final ProfileService profiles;
    private final Clock clock;

    PaceController(PaceService paces, SharedPaceRepository shared, ProfileService profiles, Clock clock) {
        this.paces = paces;
        this.shared = shared;
        this.profiles = profiles;
        this.clock = clock;
    }

    @GetMapping
    Paces all(OpenProfile profile) {
        List<Added> added = shared.peopleIn(profile.id()).stream()
            .map(person -> new Added(person.username(), paces.of(profiles.ownOf(person.userId()))))
            .toList();
        Pace mine = profiles.isJoint(profile) ? paces.of(profiles.ownOf(profile.userId())) : null;
        return new Paces(paces.of(profile), added, mine);
    }

    @PutMapping("/mine")
    Paces add(OpenProfile profile) {
        if (!profiles.isJoint(profile)) { // in one's own ledger there is nobody else to show anything to
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        if (shared.findByProfileIdAndUserId(profile.id(), profile.userId()).isEmpty()) {
            try {
                shared.save(new SharedPace(profile.id(), profile.userId(), clock.instant()));
                profiles.changed(profile);
            }
            catch (DataIntegrityViolationException e) {
                // from another browser, a moment earlier
            }
        }
        return all(profile);
    }

    @DeleteMapping("/mine")
    Paces takeOut(OpenProfile profile) {
        shared.findByProfileIdAndUserId(profile.id(), profile.userId()).ifPresent(mine -> {
            shared.delete(mine);
            profiles.changed(profile);
        });
        return all(profile);
    }
}
