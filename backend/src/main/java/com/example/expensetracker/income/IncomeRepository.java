package com.example.expensetracker.income;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Every query takes the user's id, so nobody can reach another person's income. */
public interface IncomeRepository extends JpaRepository<Income, Long> {

    record YearIncome(int year, BigDecimal total) {
    }

    Optional<Income> findByIdAndUserId(Long id, Long userId);

    /** The date of the latest income, leaving out what is dated later than the given day. */
    @Query("select max(i.receivedOn) from Income i where i.userId = :userId and i.receivedOn <= :until")
    Optional<LocalDate> latestDay(Long userId, LocalDate until);

    List<Income> findByUserIdAndReceivedOnBetweenOrderByReceivedOnAscIdAsc(Long userId, LocalDate from, LocalDate to);

    @Query("""
        select coalesce(sum(i.amount), 0)
        from Income i
        where i.userId = :userId and i.receivedOn between :from and :to""")
    BigDecimal total(Long userId, LocalDate from, LocalDate to);

    @Query("select year(i.receivedOn), sum(i.amount) from Income i where i.userId = :userId group by year(i.receivedOn)")
    List<YearIncome> totalsByYear(Long userId);
}
