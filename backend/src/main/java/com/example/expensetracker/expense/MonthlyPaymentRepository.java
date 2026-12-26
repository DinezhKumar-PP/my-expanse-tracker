package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface MonthlyPaymentRepository extends JpaRepository<MonthlyPayment, Long> {

    record Line(Long monthlyExpenseId, LocalDate dueMonth, BigDecimal amount, Long expenseId, LocalDate paidOn) {
    }

    @Query("""
        select p.monthlyExpenseId, p.dueMonth, p.amount, p.expenseId, e.spentOn
        from MonthlyPayment p
            join MonthlyExpense m on m.id = p.monthlyExpenseId
            left join Expense e on e.id = p.expenseId
        where m.profileId = :profileId
        order by p.dueMonth""")
    List<Line> lines(Long profileId);

    /** A month is given by its first day. */
    Optional<MonthlyPayment> findByMonthlyExpenseIdAndDueMonth(Long monthlyExpenseId, LocalDate month);

    List<MonthlyPayment> findByMonthlyExpenseIdAndDueMonthGreaterThanEqual(Long monthlyExpenseId, LocalDate month);

    /** The months before one that have an amount of their own. */
    @Query("select p.dueMonth from MonthlyPayment p where p.monthlyExpenseId = :monthlyExpenseId and p.dueMonth < :month")
    List<LocalDate> monthsBefore(Long monthlyExpenseId, LocalDate month);

    boolean existsByExpenseId(Long expenseId);
}
