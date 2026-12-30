package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** What was at a broker when a month ended. The latest reading of all is in the {@link BrokerAccount}. */
@Entity
@Table(name = "broker_months")
class BrokerMonth {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR) // plain text column, not a MySQL ENUM
    private Broker broker;
    private LocalDate readMonth;
    private BigDecimal shares;
    private BigDecimal cash;

    protected BrokerMonth() {
        // for JPA
    }

    BrokerMonth(BrokerAccount account, YearMonth month) {
        this.userId = account.getUserId();
        this.broker = account.getBroker();
        this.readMonth = month.atDay(1);
        this.shares = account.getShares();
        this.cash = account.getCash();
    }

    YearMonth getMonth() {
        return YearMonth.from(readMonth);
    }

    BigDecimal getShares() {
        return shares;
    }

    BigDecimal getCash() {
        return cash;
    }
}
