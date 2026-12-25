package com.example.expensetracker.user;

import java.util.List;

import org.springframework.security.core.userdetails.User;

/**
 * The logged-in user as stored in the session. Spring clears the password hash before saving it.
 * Sessions are kept in the database, so keep serialVersionUID the same when adding fields.
 */
public class LoggedInUser extends User {

    private static final long serialVersionUID = 1L;

    private final Long id;
    private final String name;

    LoggedInUser(UserAccount account) {
        super(account.getEmail(), account.getPasswordHash(), List.of());
        this.id = account.getId();
        this.name = account.getName();
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getEmail() {
        return getUsername();
    }
}
