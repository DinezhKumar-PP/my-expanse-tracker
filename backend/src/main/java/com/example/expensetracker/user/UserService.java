package com.example.expensetracker.user;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Optional;

import com.example.expensetracker.ApiErrors;
import com.example.expensetracker.profile.ProfileService;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class UserService {

    /** BCrypt cannot hash more than this. */
    private static final int MAX_PASSWORD_BYTES = 72;

    private final UserAccountRepository accounts;
    private final ProfileService profiles;
    private final PasswordEncoder passwordEncoder;
    private final TransactionTemplate transaction;

    UserService(UserAccountRepository accounts, ProfileService profiles, PasswordEncoder passwordEncoder,
            TransactionTemplate transaction) {
        this.accounts = accounts;
        this.profiles = profiles;
        this.passwordEncoder = passwordEncoder;
        this.transaction = transaction;
    }

    /** Creates an account and the ledger that comes with it. */
    public UserAccount register(String name, String username, String email, String password) {
        checkLength("password", password);
        UserAccount account = new UserAccount(name.strip(), normalize(username), normalize(email), passwordEncoder.encode(password));
        checkIsFree(account);
        try {
            return transaction.execute(status -> {
                accounts.save(account);
                profiles.createOwn(account.getId());
                return account;
            });
        }
        catch (DataIntegrityViolationException e) {
            checkIsFree(account); // someone took the username or the email a moment earlier
            throw e;
        }
    }

    Optional<UserAccount> find(Long userId) {
        return accounts.findById(userId);
    }

    /** Asks for the current password, because a browser that was left open is not proof of who is using it. */
    void changePassword(Long userId, String currentPassword, String newPassword) {
        checkLength("newPassword", newPassword);
        UserAccount account = accounts.findById(userId).orElseThrow();
        if (!passwordEncoder.matches(currentPassword, account.getPasswordHash())) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "currentPassword", "That isn’t your current password");
        }
        if (newPassword.equals(currentPassword)) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "newPassword", "That is the password you have now");
        }
        account.setPasswordHash(passwordEncoder.encode(newPassword));
        accounts.save(account);
    }

    /**
     * The account someone is trying to log in to, with its email or its username. Only an email has an @. LoginGuard checks
     * the password.
     */
    UserDetails findForLogin(String emailOrUsername) {
        String wanted = normalize(emailOrUsername);
        return (wanted.contains("@") ? accounts.findByEmail(wanted) : accounts.findByUsername(wanted))
            .map(LoggedInUser::new)
            .orElseThrow(() -> new UsernameNotFoundException("No account with this email or username"));
    }

    private void checkIsFree(UserAccount account) {
        if (accounts.existsByUsername(account.getUsername())) {
            throw ApiErrors.forField(HttpStatus.CONFLICT, "username", "This username is taken");
        }
        if (accounts.existsByEmail(account.getEmail())) {
            throw ApiErrors.forField(HttpStatus.CONFLICT, "email", "This email already has an account");
        }
    }

    private static void checkLength(String field, String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, field, "Use a shorter password (72 characters at most)");
        }
    }

    private static String normalize(String emailOrUsername) {
        return emailOrUsername.strip().toLowerCase(Locale.ROOT);
    }
}
