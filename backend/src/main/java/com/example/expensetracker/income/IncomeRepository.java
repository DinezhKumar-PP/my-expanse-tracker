package com.example.expensetracker.income;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Every query takes the id of a profile, so nobody can reach the income of another one. */
public interface IncomeRepository extends JpaRepository<Income, Long> {

    /** Income as the ledger shows it, with the username of who received it. */
    record Line(Long id, String description, BigDecimal amount, LocalDate receivedOn, String by) {
    }

    record YearIncome(int year, BigDecimal total) {
    }

    /** @param month from 1 to 12 */
    record MonthIncome(int year, int month, BigDecimal total) {
    }

    Optional<Income> findByIdAndProfileId(Long id, Long profileId);

    /** The date of the latest income, leaving out what is dated later than the given day. */
    @Query("select max(i.receivedOn) from Income i where i.profileId = :profileId and i.receivedOn <= :until")
    Optional<LocalDate> latestDay(Long profileId, LocalDate until);

    /** Oldest first, the order of a ledger. */
    @Query("""
        select i.id, i.description, i.amount, i.receivedOn, u.username
        from Income i join UserAccount u on u.id = i.userId
        where i.profileId = :profileId and i.receivedOn between :from and :to
        order by i.receivedOn, i.id""")
    List<Line> lines(Long profileId, LocalDate from, LocalDate to);

    @Query("""
        select coalesce(sum(i.amount), 0)
        from Income i
        where i.profileId = :profileId and i.receivedOn between :from and :to""")
    BigDecimal total(Long profileId, LocalDate from, LocalDate to);

    @Query("""
        select year(i.receivedOn), month(i.receivedOn), sum(i.amount)
        from Income i
        where i.profileId = :profileId and i.receivedOn between :from and :to
        group by year(i.receivedOn), month(i.receivedOn)""")
    List<MonthIncome> totalsByMonth(Long profileId, LocalDate from, LocalDate to);

    @Query("select year(i.receivedOn), sum(i.amount) from Income i where i.profileId = :profileId group by year(i.receivedOn)")
    List<YearIncome> totalsByYear(Long profileId);
}
