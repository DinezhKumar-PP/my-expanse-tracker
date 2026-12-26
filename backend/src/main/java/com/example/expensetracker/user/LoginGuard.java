package com.example.expensetracker.user;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Checks the password at every login, and slows down guessing, for an app that has a public address (npm run share).
 * It goes by the account that was found, not by what was typed, which can be its email or its username.
 */
@Component
class LoginGuard extends DaoAuthenticationProvider {


    private static final int MAX_TRIES = 10;
    private static final Duration PAUSE = Duration.ofMinutes(15);

    private record Tries(int count, Instant until) {
    }

    private final Map<String, Tries> tries = new ConcurrentHashMap<>();
    private final HttpServletRequest request; // always the one being answered
    private final Visitors visitors;
    private final Clock clock;

    LoginGuard(UserService users, PasswordEncoder passwordEncoder, HttpServletRequest request, Visitors visitors,
            Clock clock) {
        super(users::findForLogin);
        setPasswordEncoder(passwordEncoder);
        this.request = request;
        this.visitors = visitors;
        this.clock = clock;
    }

    @Override
    protected void additionalAuthenticationChecks(UserDetails account, UsernamePasswordAuthenticationToken login) {
        // Counted apart, so that nobody outside can lock the owner out at home.
        String door = (visitors.isOutside(request) ? "outside " : "here ") + account.getUsername();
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
