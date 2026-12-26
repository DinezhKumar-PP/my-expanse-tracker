package com.example.expensetracker.user;

/**
 * Tells the rest of the app that whoever knew the old password has to be locked out.
 *
 * @param device the public key of the browser it was changed in, if that shows reminders. It may go on with it.
 */
public record PasswordChanged(Long userId, String device) {
}
