package com.example.expensetracker.user;

import java.time.Duration;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.session.security.web.authentication.SpringSessionRememberMeServices;
import org.springframework.stereotype.Component;

/** Keeps people logged in after they have closed the browser or the app, until they log out. */
@Component
public class RememberedLogins {

    /** Somebody who stays away for longer is asked for the password again. Every visit starts it anew. */
    private static final Duration LONGEST_ABSENCE = Duration.ofDays(90);

    private final Visitors visitors;

    RememberedLogins(Visitors visitors) {
        this.visitors = visitors;
    }

    /**
     * Belongs to every answer that brings a new session cookie, because this is what makes the cookie last. The demo is left
     * out: it ends with the browser, so that the next visit begins with the website.
     */
    public void remember(HttpServletRequest request, String email) {
        if (visitors.isDemo(email)) {
            return;
        }
        request.getSession().setMaxInactiveInterval((int) LONGEST_ABSENCE.toSeconds());
        request.setAttribute(SpringSessionRememberMeServices.REMEMBER_ME_LOGIN_ATTR, true);
    }
}
