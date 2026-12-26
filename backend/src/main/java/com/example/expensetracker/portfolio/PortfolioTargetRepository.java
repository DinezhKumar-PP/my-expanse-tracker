package com.example.expensetracker.portfolio;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

/** Every query takes the id of a profile, so nobody can reach the targets of another one. */
interface PortfolioTargetRepository extends JpaRepository<PortfolioTarget, Long> {

    Optional<PortfolioTarget> findByProfileIdAndTargetYear(Long profileId, int year);

    List<PortfolioTarget> findByProfileIdAndTargetYearLessThan(Long profileId, int year);

    /** The targets from a year on, the nearest first. */
    List<PortfolioTarget> findByProfileIdAndTargetYearGreaterThanEqualOrderByTargetYear(Long profileId, int year);
}
