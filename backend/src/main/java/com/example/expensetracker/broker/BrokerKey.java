package com.example.expensetracker.broker;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Someone's API key at a broker, and the secret that belongs to it. Unlike tokens they last. */
@Entity
@Table(name = "broker_keys")
class BrokerKey {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long userId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR) // plain text column, not a MySQL ENUM
    private Broker broker;

    private String lockedKey;
    private String lockedSecret;

    protected BrokerKey() {
        // for JPA
    }

    BrokerKey(Long userId, Broker broker) {
        this.userId = userId;
        this.broker = broker;
    }

    void setLocked(String key, String secret) {
        this.lockedKey = key;
        this.lockedSecret = secret;
    }

    String getLockedKey() {
        return lockedKey;
    }

    String getLockedSecret() {
        return lockedSecret;
    }
}
