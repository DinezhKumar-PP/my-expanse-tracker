package com.example.expensetracker.profile;

import java.time.Clock;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import com.example.expensetracker.ApiErrors;
import com.example.expensetracker.profile.MemberRepository.Person;
import com.example.expensetracker.profile.ProfileRepository.Invitation;
import com.example.expensetracker.user.UserAccount;
import com.example.expensetracker.user.UserAccountRepository;
import com.example.expensetracker.user.Visitors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

/**
 * Who can open which ledger. A joint profile belongs to whoever created it: only they invite people, remove them, and rename
 * or delete it. An invitation has to be accepted. Everyone who did can change everything in the ledger, and leave at any time.
 */
@Service
public class ProfileService {

    private static final int MOST_PEOPLE = 10; // in a joint profile
    private static final int MOST_JOINT_PROFILES = 10; // that belong to the same person

    /** @param joined false for as long as the invitation is open */
    record MemberView(String username, boolean joined) {
    }

    /**
     * @param name empty for one's own
     * @param owner a username
     * @param revision goes up with every change of the ledger
     */
    record ProfileView(Long id, String name, String owner, long revision, List<MemberView> members) {
    }

    /** What someone can open, their own first, and the invitations that wait for their answer. */
    record MyProfiles(List<ProfileView> profiles, List<Invitation> invitations) {
    }

    private final ProfileRepository profiles;
    private final MemberRepository members;
    private final UserAccountRepository accounts;
    private final Visitors visitors;
    private final TransactionTemplate transaction;
    private final Clock clock;

    ProfileService(ProfileRepository profiles, MemberRepository members, UserAccountRepository accounts, Visitors visitors,
            TransactionTemplate transaction, Clock clock) {
        this.profiles = profiles;
        this.members = members;
        this.accounts = accounts;
        this.visitors = visitors;
        this.transaction = transaction;
        this.clock = clock;
    }

    /** Gives a new account its own ledger. */
    @Transactional
    public void createOwn(Long userId) {
        add(new Profile(userId, Profile.OWN));
    }

    /** One's own ledger. */
    public OpenProfile ownOf(Long userId) {
        return find(userId, Profile.OWN).orElseThrow();
    }

    /** A joint profile by the name its owner gave it. */
    public Optional<OpenProfile> find(Long ownerId, String name) {
        return profiles.findByOwnerIdAndName(ownerId, name).map(profile -> new OpenProfile(profile.getId(), ownerId));
    }

    /** Everything that someone can open, with its name, which is empty for their own. */
    public Map<OpenProfile, String> openTo(Long userId) {
        Map<OpenProfile, String> names = new LinkedHashMap<>();
        profiles.joinedBy(userId).forEach(profile -> names.put(new OpenProfile(profile.getId(), userId), profile.getName()));
        return names;
    }

    /**
     * Whose entry it is: the member with this username or, without one, whoever it belonged to before. Someone who has left
     * keeps their entries, but gets no new ones.
     */
    public UserAccount personFor(OpenProfile profile, String username, Long before) {
        if (username == null) {
            return accounts.findById(before).orElseThrow();
        }
        return accounts.findByUsername(normalize(username))
            .filter(person -> person.getId().equals(before) || isMember(profile, person.getId()))
            .orElseThrow(() -> ApiErrors.forField(HttpStatus.BAD_REQUEST, "by", "Choose someone in this profile"));
    }

    /** Whether someone is in the profile. An invitation that is still open does not count. */
    public boolean isMember(OpenProfile profile, Long userId) {
        return members.existsByProfileIdAndUserIdAndJoinedAtIsNotNull(profile.id(), userId);
    }

    /** False for one's own, which nobody else can open. */
    public boolean isJoint(OpenProfile profile) {
        return profiles.findById(profile.id()).orElseThrow(ProfileService::notFound).isJoint();
    }

    /** Belongs to every change of the ledger, so that the others find out about it. */
    public void changed(OpenProfile profile) {
        profiles.raiseRevision(profile.id());
    }

    MyProfiles listFor(Long userId) {
        List<Profile> mine = profiles.joinedBy(userId);
        Map<Long, List<Person>> people = members.peopleIn(mine.stream().map(Profile::getId).toList()).stream()
            .collect(Collectors.groupingBy(Person::profileId));
        List<ProfileView> views = mine.stream()
            .sorted(Comparator.comparing(Profile::isJoint))
            .map(profile -> view(profile, people.get(profile.getId())))
            .toList();
        return new MyProfiles(views, profiles.invitationsFor(userId));
    }

    private static ProfileView view(Profile profile, List<Person> people) {
        String owner = people.stream().filter(person -> person.userId().equals(profile.getOwnerId())).findFirst().orElseThrow()
            .username();
        List<MemberView> members = people.stream()
            .map(person -> new MemberView(person.username(), person.joinedAt() != null))
            .toList();
        return new ProfileView(profile.getId(), profile.getName(), owner, profile.getRevision(), members);
    }

    public OpenProfile create(Long ownerId, String name) {
        if (profiles.countByOwnerId(ownerId) > MOST_JOINT_PROFILES) { // one's own is not a joint one
            throw ApiErrors.forField(HttpStatus.CONFLICT, "name", "You have " + MOST_JOINT_PROFILES + " joint profiles, which is the most");
        }
        try {
            Profile profile = transaction.execute(status -> add(new Profile(ownerId, name.strip())));
            return new OpenProfile(profile.getId(), ownerId);
        }
        catch (DataIntegrityViolationException e) {
            throw nameIsTaken();
        }
    }

    void rename(Long ownerId, Long id, String name) {
        try {
            profiles.rename(ownedBy(ownerId, id).getId(), name.strip());
        }
        catch (DataIntegrityViolationException e) {
            throw nameIsTaken();
        }
    }

    /** With everything in it. */
    void delete(Long ownerId, Long id) {
        profiles.delete(ownedBy(ownerId, id));
    }

    public void invite(Long ownerId, Long id, String username) {
        ownedBy(ownerId, id);
        UserAccount person = accounts.findByUsername(normalize(username))
            .orElseThrow(() -> refused("Nobody has this username"));
        if (person.getId().equals(ownerId)) {
            throw refused("That is your own username");
        }
        if (visitors.isDemo(person.getEmail())) {
            throw refused("The demo account can’t join anyone"); // strangers could show each other anything in it
        }
        members.findByProfileIdAndUserId(id, person.getId()).ifPresent(member -> {
            throw refused(person.getUsername() + (member.hasJoined() ? " is in this profile already" : " is invited already"));
        });
        if (members.countByProfileId(id) >= MOST_PEOPLE) {
            throw refused("There is room for " + MOST_PEOPLE + " people in a joint profile");
        }
        try {
            members.save(new Member(id, person.getId()));
        }
        catch (DataIntegrityViolationException e) {
            throw refused(person.getUsername() + " is invited already"); // from another browser, a moment earlier
        }
    }

    /** Accepts an invitation. */
    public void join(Long userId, Long id) {
        Member member = members.findByProfileIdAndUserId(id, userId).orElseThrow(ProfileService::notFound);
        if (!member.hasJoined()) {
            member.join(clock.instant());
            members.save(member);
        }
    }

    /**
     * Takes someone out of a joint profile, or an invitation back. Everyone can do that for themselves, and the owner for the
     * others. The entries stay, and keep the username of whom they belong to. The money at their brokers goes with them, if they
     * had added it.
     */
    void remove(Long userId, Long id, String username) {
        UserAccount person = accounts.findByUsername(normalize(username)).orElseThrow(ProfileService::notFound);
        Profile profile = profiles.findById(id).orElseThrow(ProfileService::notFound);
        boolean isOwner = profile.getOwnerId().equals(userId);
        boolean isSelf = person.getId().equals(userId);
        if (isOwner == isSelf) { // an owner can't leave, and nobody else can remove others
            throw notFound();
        }
        members.delete(members.findByProfileIdAndUserId(id, person.getId()).orElseThrow(ProfileService::notFound));
        profiles.raiseRevision(id);
    }

    /** Its owner is in it from the start. */
    private Profile add(Profile profile) {
        profiles.save(profile);
        Member owner = new Member(profile.getId(), profile.getOwnerId());
        owner.join(clock.instant());
        members.save(owner);
        return profile;
    }

    private Profile ownedBy(Long userId, Long id) {
        return profiles.findByIdAndOwnerId(id, userId).filter(Profile::isJoint).orElseThrow(ProfileService::notFound);
    }

    private static RuntimeException refused(String reason) {
        return ApiErrors.forField(HttpStatus.BAD_REQUEST, "username", reason);
    }

    private static RuntimeException nameIsTaken() {
        return ApiErrors.forField(HttpStatus.CONFLICT, "name", "You already have a joint profile with this name");
    }

    private static RuntimeException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    private static String normalize(String username) {
        return username.strip().toLowerCase(Locale.ROOT);
    }
}
