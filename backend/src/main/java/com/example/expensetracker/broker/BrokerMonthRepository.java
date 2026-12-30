package com.example.expensetracker.broker;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

/** Every query takes the user's id, so nobody can reach what another person had. */
interface BrokerMonthRepository extends JpaRepository<BrokerMonth, Long> {

    boolean existsByUserIdAndBrokerAndReadMonth(Long userId, Broker broker, LocalDate readMonth);

    /** The oldest first. */
    List<BrokerMonth> findByUserIdAndBrokerOrderByReadMonth(Long userId, Broker broker);

    @Transactional
    void deleteByUserIdAndBroker(Long userId, Broker broker);
}
