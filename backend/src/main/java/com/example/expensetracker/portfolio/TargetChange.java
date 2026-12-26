package com.example.expensetracker.portfolio;

import java.math.BigDecimal;
import java.time.Instant;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A line of the audit history: who did what to a target, and when. Lines are only ever added. */
@Entity
@Immutable
@Table(name = "portfolio_target_audit")
class TargetChange {

    /** The names are stored in the database: do not rename them. */
    enum Status { ADDED, CHANGED, REMOVED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long profileId;
    private Long userId; // who did it
    private Instant changedAt;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR) // plain text column, not a MySQL ENUM
    private Status status;
    private Integer oldYear; // null for a target that was added, like the old amount
    private BigDecimal oldAmount;
    private Integer newYear; // null for one that was removed, like the new amount
    private BigDecimal newAmount;

    protected TargetChange() {
        // for JPA
    }

    TargetChange(Long profileId, Long userId, Instant changedAt, Status status, Integer oldYear, BigDecimal oldAmount,
            Integer newYear, BigDecimal newAmount) {
        this.profileId = profileId;
        this.userId = userId;
        this.changedAt = changedAt;
        this.status = status;
        this.oldYear = oldYear;
        this.oldAmount = oldAmount;
        this.newYear = newYear;
        this.newAmount = newAmount;
    }
}
