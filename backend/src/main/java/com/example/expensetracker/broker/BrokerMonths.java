package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

/** What was at someone's brokers at the end of each month, because the brokers themselves only tell what is there now. */
@Service
class BrokerMonths {

    /** @param month one in which the broker was read. In those between them, what was known last still counts. */
    record MonthEnd(YearMonth month, BigDecimal shares, BigDecimal cash) {
    }

    private final BrokerMonthRepository months;
    private final Clock clock;

    BrokerMonths(BrokerMonthRepository months, Clock clock) {
        this.months = months;
        this.clock = clock;
    }

    /** Belongs before new amounts take the place of old ones: those from an earlier month are what it ended with. */
    void keepEnded(BrokerAccount account) {
        if (account.getReadAt() == null) {
            return;
        }
        YearMonth month = monthOf(account.getReadAt());
        if (!month.isBefore(YearMonth.now(clock))
                || months.existsByUserIdAndBrokerAndReadMonth(account.getUserId(), account.getBroker(), month.atDay(1))) {
            return;
        }
        try {
            months.save(new BrokerMonth(account, month));
        }
        catch (DataIntegrityViolationException e) {
            // from another browser, a moment earlier
        }
    }

    /** The oldest first, and at the end the month of the latest reading. */
    List<MonthEnd> of(BrokerAccount account) {
        List<MonthEnd> ends = new ArrayList<>();
        if (account.getReadAt() != null) {
            months.findByUserIdAndBrokerOrderByReadMonth(account.getUserId(), account.getBroker())
                .forEach(kept -> ends.add(new MonthEnd(kept.getMonth(), kept.getShares(), kept.getCash())));
            ends.add(new MonthEnd(monthOf(account.getReadAt()), account.getShares(), account.getCash()));
        }
        return ends;
    }

    /** The same from a month on, which has what was known by then. */
    List<MonthEnd> of(BrokerAccount account, YearMonth from) {
        List<MonthEnd> ends = new ArrayList<>();
        for (MonthEnd end : of(account)) {
            if (end.month().isAfter(from)) {
                ends.add(end);
            }
            else {
                ends.clear();
                ends.add(new MonthEnd(from, end.shares(), end.cash()));
            }
        }
        return ends;
    }

    void forget(Long userId, Broker broker) {
        months.deleteByUserIdAndBroker(userId, broker);
    }

    YearMonth monthOf(Instant time) {
        return YearMonth.from(time.atZone(clock.getZone()));
    }
}
