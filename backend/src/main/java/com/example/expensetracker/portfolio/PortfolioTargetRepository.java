package com.example.expensetracker.portfolio;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

/** The query takes the user's id, so nobody can reach another person's targets. */
public interface PortfolioTargetRepository extends JpaRepository<PortfolioTarget, Long> {

    /** The targets from a year on, the nearest first. */
    List<PortfolioTarget> findByUserIdAndTargetYearGreaterThanEqualOrderByTargetYear(Long userId, int year);
}
