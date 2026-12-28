package com.example.expensetracker.user;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** POST /api/auth/login and /api/auth/logout are handled by Spring Security (see SecurityConfig). */
@RestController
@RequestMapping("/api/auth")
class AuthController {

    record RegisterRequest(
        @NotBlank(message = "Enter your name")
        @Size(max = 80, message = "Use 80 characters or fewer")
        String name,

        @NotNull(message = "Choose a username")
        @Size(min = 3, message = "Use at least 3 characters")
        @Size(max = 30, message = "Use 30 characters or fewer")
        @Pattern(regexp = "[A-Za-z0-9._-]*", message = "Use only letters, numbers, dots, dashes and underscores")
        String username,
        @NotBlank(message = "Enter your email")
        @Email(message = "Enter a valid email address")
        @Size(max = 254, message = "Use 254 characters or fewer")
        String email,

        @NotNull(message = "Enter a password")
        @Size(min = 8, message = "Use at least 8 characters")
        String password) {

        RegisterRequest {
            username = username == null ? null : username.strip(); // the keyboards of phones like to add a space
        }
    }

    /** @param device see {@link PasswordChanged} */
    record PasswordRequest(
        @NotEmpty(message = "Enter your current password")
        String currentPassword,

        @NotNull(message = "Enter a new password")
        @Size(min = 8, message = "Use at least 8 characters")
        String newPassword,

        String device) {
    }

    record Profile(String name, String username, String email, boolean lookOnly) {

        Profile(UserAccount account, boolean lookOnly) {
            this(account.getName(), account.getUsername(), account.getEmail(), lookOnly);
        }
    }

    private final UserService users;
    private final FindByIndexNameSessionRepository<?> sessions;
    private final RememberedLogins logins;
    private final Visitors visitors;
    private final ApplicationEventPublisher events;

    AuthController(UserService users, FindByIndexNameSessionRepository<?> sessions, RememberedLogins logins,
            Visitors visitors, ApplicationEventPublisher events) {
        this.users = users;
        this.sessions = sessions;
        this.logins = logins;
        this.visitors = visitors;
        this.events = events;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    Profile register(@Valid @RequestBody RegisterRequest request) {
        return new Profile(users.register(request.name(), request.username(), request.email(), request.password()), false);
    }

    /** Who is logged in. Visitors get an empty answer. */
    @GetMapping("/me")
    Profile me(@AuthenticationPrincipal LoggedInUser user, HttpServletRequest request) {
        if (user == null) {
            return null;
        }
        return users.find(user.getId()).map(account -> new Profile(account, visitors.mayOnlyLook(request))).orElse(null);
    }

    /** Changes the password and logs out every other browser, in case someone else was using the account. */
    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@Valid @RequestBody PasswordRequest request, @AuthenticationPrincipal LoggedInUser user,
            HttpServletRequest http) {
        users.changePassword(user.getId(), request.currentPassword(), request.newPassword());
        events.publishEvent(new PasswordChanged(user.getId(), request.device()));
        String thisSession = http.getSession().getId();
        sessions.findByPrincipalName(user.getUsername()).keySet().stream()
            .filter(id -> !id.equals(thisSession))
            .forEach(sessions::deleteById);
        http.changeSessionId();
        logins.remember(http, user.getUsername());
    }
}
