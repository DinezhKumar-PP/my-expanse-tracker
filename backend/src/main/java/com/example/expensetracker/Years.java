package com.example.expensetracker;

import java.time.LocalDate;

import org.springframework.http.HttpStatus;

/** The years the app keeps a ledger for. */
public final class Years {

    public static final int FIRST = 2000;
    public static final int LAST = 2100;

    private Years() {
    }

    /** Catches typos such as the year 0206, which would otherwise be saved where nobody looks. */
    public static void check(String field, LocalDate date) {
        if (date.getYear() < FIRST || date.getYear() > LAST) {
            throw ApiErrors.forField(HttpStatus.BAD_REQUEST, field, "Use a date between " + FIRST + " and " + LAST);
        }
    }
}
