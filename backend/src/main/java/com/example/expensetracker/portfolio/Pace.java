package com.example.expensetracker.portfolio;

import java.math.BigDecimal;

/**
 * What is usually put by in a month, for an estimate of when a target is reached.
 *
 * @param invested what went into savings and investments, less what was taken out again
 * @param kept what came in, less what was spent. It is kept whether it was invested or not.
 * @param soFar what was invested in the current month already
 */
record Pace(Average invested, Average kept, BigDecimal soFar) {

    /**
     * An average that nobody has rounded yet.
     *
     * @param total of all the months that count
     * @param months how many full ones these are. With 0 there was none yet, and the total is that of the current month so far.
     */
    record Average(BigDecimal total, int months) {
    }
}
