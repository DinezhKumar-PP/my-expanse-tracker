package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Every query takes the user's id, so nobody can reach another person's expenses. */
public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    /** @param period a year, or a month from 1 to 12 */
    record PeriodTotal(int period, Category category, BigDecimal total) {
    }

    record CategoryTotal(Category category, BigDecimal total, long count) {
    }

    Optional<Expense> findByIdAndUserId(Long id, Long userId);

    /** The date of the latest expense, leaving out what is dated later than the given day. */
    @Query("select max(e.spentOn) from Expense e where e.userId = :userId and e.spentOn <= :until")
    Optional<LocalDate> latestDay(Long userId, LocalDate until);

    List<Expense> findByUserIdAndSpentOnBetweenOrderBySpentOnAscIdAsc(Long userId, LocalDate from, LocalDate to);

    @Query("""
        select year(e.spentOn), e.category, sum(e.amount)
        from Expense e
        where e.userId = :userId
        group by year(e.spentOn), e.category""")
    List<PeriodTotal> totalsByYear(Long userId);

    @Query("""
        select month(e.spentOn), e.category, sum(e.amount)
        from Expense e
        where e.userId = :userId and e.spentOn between :from and :to
        group by month(e.spentOn), e.category""")
    List<PeriodTotal> totalsByMonth(Long userId, LocalDate from, LocalDate to);

    @Query("""
        select e.category, sum(e.amount), count(e)
        from Expense e
        where e.userId = :userId and e.spentOn between :from and :to
        group by e.category
        order by sum(e.amount) desc""")
    List<CategoryTotal> totalsByCategory(Long userId, LocalDate from, LocalDate to);
}
