package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

import com.example.expensetracker.ApiErrors;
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
import org.springframework.web.server.ResponseStatusException;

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

    /**
     * Says whether there is a token, but never what it is. The amounts are null until one has worked, and stay as they
     * were when it stopped working.
     */
    record BrokerResponse(Broker code, String label, boolean connected, BigDecimal shares, BigDecimal cash, Instant readAt) {

        static BrokerResponse of(BrokerAccount account) {
            return new BrokerResponse(account.getBroker(), account.getBroker().getLabel(), account.getLockedToken() != null,
                account.getShares(), account.getCash(), account.getReadAt());
        }
    }

    private final BrokerAccountRepository accounts;
    private final Map<Broker, BrokerReader> readers = new EnumMap<>(Broker.class);
    private final TokenVault vault;
    private final Clock clock;

    BrokerController(BrokerAccountRepository accounts, List<BrokerReader> readers, TokenVault vault, Clock clock) {
        this.accounts = accounts;
        readers.forEach(reader -> this.readers.put(reader.broker(), reader));
        this.vault = vault;
        this.clock = clock;
    }

    /** Every broker, as it was when it was last read. */
    @GetMapping
    List<BrokerResponse> list(@AuthenticationPrincipal LoggedInUser user) {
        return Arrays.stream(Broker.values()).map(broker -> BrokerResponse.of(accountAt(broker, user))).toList();
    }

    /** Keeps a token, once it has shown that it works. */
    @PutMapping("/{broker}/token")
    BrokerResponse connect(@PathVariable Broker broker, @Valid @RequestBody TokenRequest request,
            @AuthenticationPrincipal LoggedInUser user) {
        String token = request.token().strip().replaceFirst("(?i)^bearer\\s+", "");
        if (!token.matches("[!-~]+")) { // spaces or other scripts cannot be part of one
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "token", "That doesn’t look like a token. Copy it again");
        }
        BrokerAccount account = accountAt(broker, user);
        try {
            account.setMoney(readers.get(broker).read(token), clock.instant());
        }
        catch (TokenRefusedException e) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "token",
                broker.getLabel() + " didn’t accept this token. Make a new one there");
        }
        catch (BrokerSilentException e) {
            log.warn("{} could not be read: {}", broker.getLabel(), e.getMessage());
            throw ApiErrors.forField(HttpStatus.BAD_GATEWAY, "token",
                broker.getLabel() + " isn’t answering. Try again in a moment");
        }
        account.setLockedToken(vault.lock(token));
        return BrokerResponse.of(accounts.save(account));
    }

    /** Reads what is there now. A token that has stopped working is forgotten. */
    @PostMapping("/{broker}/read")
    BrokerResponse readAgain(@PathVariable Broker broker, @AuthenticationPrincipal LoggedInUser user) {
        BrokerAccount account = accountAt(broker, user);
        String lockedToken = account.getLockedToken();
        if (lockedToken == null) {
            return BrokerResponse.of(account);
        }
        Money money = null; // stays null if the token is refused
        try {
            money = readers.get(broker).read(vault.unlock(lockedToken));
        }
        catch (TokenRefusedException e) {
            log.info("{} no longer accepts a token", broker.getLabel());
        }
        catch (BrokerSilentException e) {
            log.warn("{} could not be read: {}", broker.getLabel(), e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);
        }
        account = accountAt(broker, user); // again, because that took a while and there may be a new token by now
        if (!lockedToken.equals(account.getLockedToken())) {
            return BrokerResponse.of(account);
        }
        if (money == null) {
            account.setLockedToken(null);
        }
        else {
            account.setMoney(money, clock.instant());
        }
        return BrokerResponse.of(accounts.save(account));
    }

    /** Forgets the token and the amounts. */
    @DeleteMapping("/{broker}")
    BrokerResponse remove(@PathVariable Broker broker, @AuthenticationPrincipal LoggedInUser user) {
        accounts.findByUserIdAndBroker(user.getId(), broker).ifPresent(accounts::delete);
        return BrokerResponse.of(accountAt(broker, user));
    }

    /** An empty one if there is none yet. */
    private BrokerAccount accountAt(Broker broker, LoggedInUser user) {
        return accounts.findByUserIdAndBroker(user.getId(), broker)
            .orElseGet(() -> new BrokerAccount(user.getId(), broker));
    }
}
