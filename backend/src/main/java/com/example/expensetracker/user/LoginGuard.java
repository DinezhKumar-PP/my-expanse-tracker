package com.example.expensetracker.user;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Checks the password at every login, with two rules for an app that has a public address (npm run share). Guessing
 * is slowed down, and the demo account, whose password anyone can look up, opens on this PC only. Both go by the
 * account that was found, not by how its email was typed.
 */
@Component
class LoginGuard extends DaoAuthenticationProvider {

    /** On every request that comes in through the public address. frontend/vite.config.js adds it. */
    private static final String FROM_OUTSIDE = "X-From-Outside";

    private static final int MAX_TRIES = 10;
    private static final Duration PAUSE = Duration.ofMinutes(15);

    private record Tries(int count, Instant until) {
    }

    private final Map<String, Tries> tries = new ConcurrentHashMap<>();
    private final HttpServletRequest request; // always the one being answered
    private final Clock clock;
    private final String demoEmail;

    LoginGuard(UserService users, PasswordEncoder passwordEncoder, HttpServletRequest request, Clock clock,
            @Value("${app.demo.email:}") String demoEmail) {
        super(users::findForLogin);
        setPasswordEncoder(passwordEncoder);
        this.request = request;
        this.clock = clock;
        this.demoEmail = demoEmail;
    }

    @Override
    protected void additionalAuthenticationChecks(UserDetails account, UsernamePasswordAuthenticationToken login) {
        boolean fromOutside = request.getHeader(FROM_OUTSIDE) != null;
        if (fromOutside && account.getUsername().equals(demoEmail)) {
            throw new DisabledException("The demo account only opens on the PC that runs this app");
        }
        // Counted apart, so that nobody outside can lock the owner out at home.
        String door = (fromOutside ? "outside " : "here ") + account.getUsername();
        // Counted before the password is checked, so that many guesses at the same moment do not slip through.
        if (countTry(door) > MAX_TRIES) {
            throw new LockedException("Too many wrong passwords. Wait 15 minutes, then try again");
        }
        super.additionalAuthenticationChecks(account, login);
        tries.remove(door);
    }

    private int countTry(String door) {
        Instant now = clock.instant();
        return tries.compute(door, (key, before) -> before == null || !now.isBefore(before.until())
            ? new Tries(1, now.plus(PAUSE))
            : new Tries(before.count() + 1, before.until())).count();
    }
}
