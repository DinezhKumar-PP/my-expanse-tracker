package com.example.expensetracker.profile;

/**
 * The profile that a request is about: one's own or, with ?profile=12 in the address, a joint one. A controller that takes
 * this as an argument only ever gets one that the user is in, because OpenProfileResolver turns everyone else away.
 *
 * @param userId who is logged in
 */
public record OpenProfile(Long id, Long userId) {
}
