package com.example.expensetracker.user;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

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

        @NotBlank(message = "Enter your email")
        @Email(message = "Enter a valid email address")
        @Size(max = 254, message = "Use 254 characters or fewer")
        String email,

        @NotNull(message = "Enter a password")
        @Size(min = 8, message = "Use at least 8 characters")
        String password) {
    }

    record PasswordRequest(
        @NotEmpty(message = "Enter your current password")
        String currentPassword,

        @NotNull(message = "Enter a new password")
        @Size(min = 8, message = "Use at least 8 characters")
        String newPassword) {
    }

    record Profile(String name, String email, boolean lookOnly) {
    }

    private final UserService users;
    private final FindByIndexNameSessionRepository<?> sessions;
    private final Visitors visitors;

    AuthController(UserService users, FindByIndexNameSessionRepository<?> sessions, Visitors visitors) {
        this.users = users;
        this.sessions = sessions;
        this.visitors = visitors;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    Profile register(@Valid @RequestBody RegisterRequest request) {
        UserAccount account = users.register(request.name(), request.email(), request.password());
        return new Profile(account.getName(), account.getEmail(), false);
    }

    /** Who is logged in. Visitors get an empty answer. */
    @GetMapping("/me")
    Profile me(@AuthenticationPrincipal LoggedInUser user, HttpServletRequest request) {
        return user == null ? null : new Profile(user.getName(), user.getEmail(), visitors.mayOnlyLook(request));
    }

    /** Changes the password and logs out every other browser, in case someone else was using the account. */
    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@Valid @RequestBody PasswordRequest request, @AuthenticationPrincipal LoggedInUser user,
            HttpServletRequest http) {
        users.changePassword(user.getId(), request.currentPassword(), request.newPassword());
        String thisSession = http.getSession().getId();
        sessions.findByPrincipalName(user.getUsername()).keySet().stream()
            .filter(id -> !id.equals(thisSession))
            .forEach(sessions::deleteById);
        http.changeSessionId();
    }
}
