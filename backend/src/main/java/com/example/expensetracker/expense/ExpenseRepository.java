package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Every query takes the user's id, so nobody can reach another person's expenses. */
public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    record YearTotal(int year, BigDecimal total) {
    }

    record MonthTotal(int month, BigDecimal total) {
    }

    record CategoryTotal(Category category, BigDecimal total, long count) {
    }

    Optional<Expense> findByIdAndUserId(Long id, Long userId);

    boolean existsByUserIdAndCategory(Long userId, Category category);

    List<Expense> findByUserIdAndSpentOnBetweenOrderBySpentOnAscIdAsc(Long userId, LocalDate from, LocalDate to);

    @Query("""
        select coalesce(sum(e.amount), 0)
        from Expense e
        where e.userId = :userId and e.spentOn between :from and :to""")
    BigDecimal total(Long userId, LocalDate from, LocalDate to);

    @Query("""
        select year(e.spentOn), sum(e.amount)
        from Expense e
        where e.userId = :userId
        group by year(e.spentOn)
        order by year(e.spentOn)""")
    List<YearTotal> totalsByYear(Long userId);

    @Query("""
        select month(e.spentOn), sum(e.amount)
        from Expense e
        where e.userId = :userId and e.spentOn between :from and :to
        group by month(e.spentOn)""")
    List<MonthTotal> totalsByMonth(Long userId, LocalDate from, LocalDate to);

    @Query("""
        select e.category, sum(e.amount), count(e)
        from Expense e
        where e.userId = :userId and e.spentOn between :from and :to
        group by e.category
        order by sum(e.amount) desc""")
    List<CategoryTotal> totalsByCategory(Long userId, LocalDate from, LocalDate to);
}
