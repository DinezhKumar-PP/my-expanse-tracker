package com.example.expensetracker.user;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Knows who comes in through the public address (npm run share). */
@Component
public class Visitors {

    /** On every request from outside. frontend/vite.config.js adds it. */
    private static final String FROM_OUTSIDE = "X-From-Outside";

    private final String demoEmail;

    Visitors(@Value("${app.demo.email:}") String demoEmail) {
        this.demoEmail = demoEmail;
    }

    public boolean isDemo(String email) {
        return demoEmail.equals(email);
    }

    boolean isOutside(HttpServletRequest request) {
        return request.getHeader(FROM_OUTSIDE) != null;
    }

    /**
     * Whether this comes from outside, out of the demo account. Anyone can look up the password of that one, so out
     * there it is only to look at. SecurityConfig says what that includes.
     */
    public boolean mayOnlyLook(HttpServletRequest request) {
        return isOutside(request) && isDemo(request.getRemoteUser());
    }
}
