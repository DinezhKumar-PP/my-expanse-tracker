package com.example.expensetracker.expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Every query takes the id of a profile, so nobody can reach the expenses of another one. */
public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    /** An expense as the ledger shows it, with the username of the one it belongs to. */
    record Line(Long id, String description, Category category, BigDecimal amount, LocalDate spentOn, String by) {
    }

    /** What went to one category. */
    interface PartTotal {

        Category category();

        BigDecimal total();
    }

    /** @param month from 1 to 12 */
    record MonthTotal(int year, int month, Category category, BigDecimal total) implements PartTotal {
    }

    record CategoryTotal(Category category, BigDecimal total, long count) implements PartTotal {
    }

    /** What the person with this username put into savings and investments in a year, less what they took out again. */
    record YearInvested(String by, int year, BigDecimal invested) {
    }

    Optional<Expense> findByIdAndProfileId(Long id, Long profileId);

    Optional<Expense> findFirstByProfileIdAndDescriptionOrderBySpentOnDesc(Long profileId, String description);

    /** The date of the latest expense, leaving out what is dated later than the given day. */
    @Query("select max(e.spentOn) from Expense e where e.profileId = :profileId and e.spentOn <= :until")
    Optional<LocalDate> latestDay(Long profileId, LocalDate until);

    @Query("select distinct e.category from Expense e where e.profileId = :profileId")
    Set<Category> categoriesOf(Long profileId);

    /** Oldest first, the order of a ledger. */
    @Query("""
        select e.id, e.description, e.category, e.amount, e.spentOn, u.username
        from Expense e join UserAccount u on u.id = e.userId
        where e.profileId = :profileId and e.spentOn between :from and :to
        order by e.spentOn, e.id""")
    List<Line> lines(Long profileId, LocalDate from, LocalDate to);

    @Query("""
        select year(e.spentOn), month(e.spentOn), e.category, sum(e.amount)
        from Expense e
        where e.profileId = :profileId and e.spentOn between :from and :to
        group by year(e.spentOn), month(e.spentOn), e.category""")
    List<MonthTotal> totalsByMonth(Long profileId, LocalDate from, LocalDate to);

    @Query("""
        select e.category, sum(e.amount), count(e)
        from Expense e
        where e.profileId = :profileId and e.spentOn between :from and :to
        group by e.category
        order by sum(e.amount) desc""")
    List<CategoryTotal> totalsByCategory(Long profileId, LocalDate from, LocalDate to);

    @Query("""
        select u.username, year(e.spentOn), sum(case when e.category = SAVINGS then e.amount else -e.amount end)
        from Expense e join UserAccount u on u.id = e.userId
        where e.profileId = :profileId and e.category in (SAVINGS, SAVINGS_OUT)
        group by u.username, year(e.spentOn)
        order by year(e.spentOn), u.username""")
    List<YearInvested> investedByYear(Long profileId);
}
