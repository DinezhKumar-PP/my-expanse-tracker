package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** What an account holds, in rupees: shares at their latest price, and the cash that is not used for trades. */
record Money(BigDecimal shares, BigDecimal cash) {

    Money {
        shares = shares.setScale(2, RoundingMode.HALF_UP);
        cash = cash.setScale(2, RoundingMode.HALF_UP);
    }
}
