package com.example.expensetracker.user;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

import com.example.expensetracker.ApiErrors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.ErrorResponseException;

@Service
public class UserService implements UserDetailsService {

    /** BCrypt cannot hash more than this. */
    private static final int MAX_PASSWORD_BYTES = 72;

    private final UserAccountRepository accounts;
    private final PasswordEncoder passwordEncoder;

    UserService(UserAccountRepository accounts, PasswordEncoder passwordEncoder) {
        this.accounts = accounts;
        this.passwordEncoder = passwordEncoder;
    }

    public UserAccount register(String name, String email, String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, "password", "Use a shorter password (72 characters at most)");
        }
        String normalizedEmail = normalize(email);
        if (accounts.existsByEmail(normalizedEmail)) {
            throw emailTaken();
        }
        try {
            return accounts.save(new UserAccount(name.strip(), normalizedEmail, passwordEncoder.encode(password)));
        }
        catch (DataIntegrityViolationException e) {
            throw emailTaken(); // someone registered the same email a moment earlier
        }
    }

    /** Called by Spring Security when someone logs in. */
    @Override
    public UserDetails loadUserByUsername(String email) {
        return accounts.findByEmail(normalize(email))
            .map(LoggedInUser::new)
            .orElseThrow(() -> new UsernameNotFoundException("No account with this email"));
    }

    private static String normalize(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private static ErrorResponseException emailTaken() {
        return ApiErrors.forField(HttpStatus.CONFLICT, "email", "This email already has an account");
    }
}
