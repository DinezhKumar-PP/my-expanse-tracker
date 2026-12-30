package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.time.Instant;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Someone's account at a broker: the token that opens it, and what was in it when it was last read. */
@Entity
@Table(name = "broker_accounts")
class BrokerAccount {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR) // plain text column, not a MySQL ENUM
    private Broker broker;
    private String lockedToken;
    private BigDecimal shares;
    private BigDecimal cash;
    private Instant readAt;

    protected BrokerAccount() {
        // for JPA
    }

    BrokerAccount(Long userId, Broker broker) {
        this.userId = userId;
        this.broker = broker;
    }

    void setLockedToken(String lockedToken) {
        this.lockedToken = lockedToken;
    }

    void setMoney(Money money, Instant readAt) {
        this.shares = money.shares();
        this.cash = money.cash();
        this.readAt = readAt;
    }

    Long getUserId() {
        return userId;
    }

    Broker getBroker() {
        return broker;
    }

    /** Null once the broker has stopped accepting it. The amounts stay, as they were then. */
    String getLockedToken() {
        return lockedToken;
    }

    BigDecimal getShares() {
        return shares;
    }

    BigDecimal getCash() {
        return cash;
    }

    Instant getReadAt() {
        return readAt;
    }
}
