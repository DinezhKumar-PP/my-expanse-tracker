package com.example.expensetracker.broker;

/** Knows how to ask one broker what is in the account that a token belongs to. */
interface BrokerReader {

    Broker broker();

    Money read(String token) throws TokenRefusedException, BrokerSilentException;
}
