package com.example.expensetracker.portfolio;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

/** The query takes the id of a profile, so nobody can reach the targets of another one. */
interface PortfolioTargetRepository extends JpaRepository<PortfolioTarget, Long> {

    /** The targets from a year on, the nearest first. */
    List<PortfolioTarget> findByProfileIdAndTargetYearGreaterThanEqualOrderByTargetYear(Long profileId, int year);
}
