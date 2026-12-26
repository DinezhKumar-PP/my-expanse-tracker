package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Every query takes the id of a profile, so nobody can reach the monthly expenses of another one. */
interface MonthlyExpenseRepository extends JpaRepository<MonthlyExpense, Long> {

    record Line(Long id, String description, Category category, BigDecimal amount, int dueDay, LocalDate firstMonth, LocalDate lastMonth,
            String by) {
    }

    Optional<MonthlyExpense> findByIdAndProfileId(Long id, Long profileId);

    List<MonthlyExpense> findByProfileId(Long profileId);

    /** In the order in which they are due in a month. */
    @Query("""
        select m.id, m.description, m.category, m.amount, m.dueDay, m.firstMonth, m.lastMonth, u.username
        from MonthlyExpense m join UserAccount u on u.id = m.userId
        where m.profileId = :profileId
        order by m.dueDay, m.id""")
    List<Line> lines(Long profileId);
}
