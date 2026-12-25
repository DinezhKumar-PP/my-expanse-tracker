package com.example.expensetracker.broker;

/** The broker does not accept the token, most likely because it is more than a day old. */
class TokenRefusedException extends Exception {
}
