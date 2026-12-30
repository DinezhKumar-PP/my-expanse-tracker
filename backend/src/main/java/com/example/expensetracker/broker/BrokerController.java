package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import com.example.expensetracker.ApiErrors;
import com.example.expensetracker.broker.BrokerMonths.MonthEnd;
import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;
import com.example.expensetracker.user.LoggedInUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The money someone has at their brokers. It is neither income nor spending, so no year counts it. */
@RestController
@RequestMapping("/api/brokers")
class BrokerController {

    private static final Logger log = LoggerFactory.getLogger(BrokerController.class);

    record TokenRequest(
        @NotBlank(message = "Paste the token here")
        @Size(max = 4000, message = "That is too long to be a token")
        String token) {
    }

    record KeyRequest(
        @NotBlank(message = "Paste the API key")
        @Size(max = 4000, message = "That is too long to be an API key")
        String key,

        @NotBlank(message = "Paste its secret too")
        @Size(max = 1000, message = "That is too long to be a secret")
        String secret) {
    }

    /**
     * Says whether there is a token or an API key, but never what they are. The amounts are the last known ones: null until a
     * token has worked, and as they were at readAt while the broker is silent or no longer accepts the token.
     *
     * @param months what was there at the end of each month in which it was read, the oldest first
     */
    record BrokerResponse(Broker code, String label, boolean connected, boolean hasKey, boolean silent, BigDecimal shares,
            BigDecimal cash, Instant readAt, List<MonthEnd> months) {
    }

    /** What is there, and the token that showed it. */
    private record Reading(String lockedToken, Money money) {
    }

    private final BrokerAccountRepository accounts;
    private final BrokerKeyRepository keys;
    private final BrokerMonths months;
    private final ContributionRepository contributions;
    private final ProfileService profiles;
    private final Map<Broker, BrokerReader> readers = new EnumMap<>(Broker.class);
    private final GrowwTokens growwTokens;
    private final TokenVault vault;
    private final Clock clock;

    BrokerController(BrokerAccountRepository accounts, BrokerKeyRepository keys, BrokerMonths months,
            ContributionRepository contributions, ProfileService profiles, List<BrokerReader> readers, GrowwTokens growwTokens,
            TokenVault vault, Clock clock) {
        this.accounts = accounts;
        this.keys = keys;
        this.months = months;
        this.contributions = contributions;
        this.profiles = profiles;
        readers.forEach(reader -> this.readers.put(reader.broker(), reader));
        this.growwTokens = growwTokens;
        this.vault = vault;
        this.clock = clock;
    }

    /** Every broker, as it was when it was last read. */
    @GetMapping
    List<BrokerResponse> list(@AuthenticationPrincipal LoggedInUser user) {
        return Arrays.stream(Broker.values()).map(broker -> response(accountAt(broker, user), user)).toList();
    }

    /** Keeps a token, once it has shown that it works. */
    @PutMapping("/{broker}/token")
    BrokerResponse connect(@PathVariable Broker broker, @Valid @RequestBody TokenRequest request,
            @AuthenticationPrincipal LoggedInUser user) {
        String token = cleaned(request.token(), "token", "a token");
        BrokerAccount account = accountAt(broker, user);
        try {
            takeOver(account, readers.get(broker).read(token));
        }
        catch (TokenRefusedException e) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "token", broker == Broker.GROWW
                ? "Groww didn’t accept this as a token. An API key needs its secret too"
                : broker.getLabel() + " didn’t accept this token. Make a new one there");
        }
        catch (BrokerSilentException e) {
            log.warn("{} could not be read: {}", broker.getLabel(), e.getMessage());
            throw ApiErrors.forField(HttpStatus.BAD_GATEWAY, "token",
                broker.getLabel() + " isn’t answering. Try again in a moment");
        }
        account.setLockedToken(vault.lock(token));
        account = accounts.save(account);
        tellTheOthers(user);
        return response(account, user);
    }

    /**
     * Keeps an API key of Groww and its secret, and reads what is there. That only works once the day's access has been
     * approved at Groww, and until then a wrong key looks the same as a right one.
     */
    @PutMapping("/GROWW/key")
    BrokerResponse connectWithKey(@Valid @RequestBody KeyRequest request, @AuthenticationPrincipal LoggedInUser user) {
        String lockedKey = vault.lock(cleaned(request.key(), "key", "an API key"));
        String lockedSecret = vault.lock(cleaned(request.secret(), "secret", "a secret"));
        BrokerKey key = keys.findByUserIdAndBroker(user.getId(), Broker.GROWW)
            .orElseGet(() -> new BrokerKey(user.getId(), Broker.GROWW));
        key.setLocked(lockedKey, lockedSecret);
        keys.save(key);
        return readAgain(Broker.GROWW, user);
    }

    /** Without what is often copied along with it. */
    private static String cleaned(String pasted, String field, String what) {
        String text = pasted.strip().replaceFirst("(?i)^bearer\\s+", "");
        if (!text.matches("[!-~]+")) { // spaces or other scripts cannot be part of it
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, field, "That doesn’t look like " + what + ". Copy it again");
        }
        return text;
    }

    /**
     * Reads what is there now, or answers with the last known amounts if the broker is silent. A token that has stopped
     * working is forgotten. If there is an API key, today's token takes its place, as soon as the day's access has been
     * approved at the broker.
     */
    @PostMapping("/{broker}/read")
    BrokerResponse readAgain(@PathVariable Broker broker, @AuthenticationPrincipal LoggedInUser user) {
        String lockedToken = accountAt(broker, user).getLockedToken();
        Reading reading;
        try {
            reading = read(broker, lockedToken);
            if (reading == null) {
                reading = read(broker, todaysToken(broker, user));
            }
        }
        catch (BrokerSilentException e) {
            log.warn("{} could not be read: {}", broker.getLabel(), e.getMessage());
            BrokerAccount known = accountAt(broker, user);
            return response(known, user, known.getLockedToken() != null, true);
        }
        BrokerAccount account = accountAt(broker, user); // again, because that took a while and there may be a new token by now
        if (!Objects.equals(account.getLockedToken(), lockedToken)) {
            return response(account, user);
        }
        if (reading != null) {
            account.setLockedToken(reading.lockedToken());
            takeOver(account, reading.money());
            account = accounts.save(account);
            tellTheOthers(user);
        }
        else if (lockedToken != null) {
            account.setLockedToken(null);
            account = accounts.save(account);
        }
        return response(account, user, reading != null, false);
    }

    private void takeOver(BrokerAccount account, Money money) {
        months.keepEnded(account);
        account.setMoney(money, clock.instant());
    }

    /** Null without a token, or if the broker refuses it. */
    private Reading read(Broker broker, String lockedToken) throws BrokerSilentException {
        if (lockedToken == null) {
            return null;
        }
        try {
            return new Reading(lockedToken, readers.get(broker).read(vault.unlock(lockedToken)));
        }
        catch (TokenRefusedException e) {
            log.info("{} no longer accepts a token", broker.getLabel());
            return null;
        }
    }

    /** Null without an API key, or as long as the day's access is not approved. Only Groww has such keys. */
    private String todaysToken(Broker broker, LoggedInUser user) throws BrokerSilentException {
        BrokerKey key = keys.findByUserIdAndBroker(user.getId(), broker).orElse(null);
        if (key == null) {
            return null;
        }
        try {
            return vault.lock(growwTokens.today(user.getId(), vault.unlock(key.getLockedKey()),
                vault.unlock(key.getLockedSecret())));
        }
        catch (TokenRefusedException e) {
            return null;
        }
    }

    /** Forgets the token, the API key and the amounts, those of earlier months too. */
    @DeleteMapping("/{broker}")
    BrokerResponse remove(@PathVariable Broker broker, @AuthenticationPrincipal LoggedInUser user) {
        accounts.findByUserIdAndBroker(user.getId(), broker).ifPresent(accounts::delete);
        keys.findByUserIdAndBroker(user.getId(), broker).ifPresent(keys::delete);
        months.forget(user.getId(), broker);
        tellTheOthers(user);
        return response(accountAt(broker, user), user);
    }

    /** The amounts are part of the joint profiles to which someone added them, so there it counts as a change. */
    private void tellTheOthers(LoggedInUser user) {
        contributions.profilesOf(user.getId()).forEach(id -> profiles.changed(new OpenProfile(id, user.getId())));
    }

    /** With an API key it counts as connected until reading has shown otherwise. */
    private BrokerResponse response(BrokerAccount account, LoggedInUser user) {
        return response(account, user, account.getLockedToken() != null || hasKey(account.getBroker(), user), false);
    }

    private BrokerResponse response(BrokerAccount account, LoggedInUser user, boolean connected, boolean silent) {
        Broker broker = account.getBroker();
        return new BrokerResponse(broker, broker.getLabel(), connected, hasKey(broker, user), silent, account.getShares(),
            account.getCash(), account.getReadAt(), months.of(account));
    }

    private boolean hasKey(Broker broker, LoggedInUser user) {
        return keys.existsByUserIdAndBroker(user.getId(), broker);
    }

    /** An empty one if there is none yet. */
    private BrokerAccount accountAt(Broker broker, LoggedInUser user) {
        return accounts.findByUserIdAndBroker(user.getId(), broker)
            .orElseGet(() -> new BrokerAccount(user.getId(), broker));
    }
}
