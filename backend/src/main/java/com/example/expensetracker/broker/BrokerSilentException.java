package com.example.expensetracker.broker;

/** The broker could not be reached, or its answer made no sense. Trying again later may help. */
class BrokerSilentException extends Exception {

    BrokerSilentException(String reason) {
        super(reason);
    }
}
