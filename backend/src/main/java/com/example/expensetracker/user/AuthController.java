package com.example.expensetracker.user;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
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

    record Profile(String name, String email) {
    }

    private final UserService users;

    AuthController(UserService users) {
        this.users = users;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    Profile register(@Valid @RequestBody RegisterRequest request) {
        UserAccount account = users.register(request.name(), request.email(), request.password());
        return new Profile(account.getName(), account.getEmail());
    }

    /** Who is logged in. Visitors get an empty answer. */
    @GetMapping("/me")
    Profile me(@AuthenticationPrincipal LoggedInUser user) {
        return user == null ? null : new Profile(user.getName(), user.getEmail());
    }
}
