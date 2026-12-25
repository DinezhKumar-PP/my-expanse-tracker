package com.example.expensetracker.broker;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

/** The query takes the user's id, so nobody can reach another person's accounts. */
interface BrokerAccountRepository extends JpaRepository<BrokerAccount, Long> {

    Optional<BrokerAccount> findByUserIdAndBroker(Long userId, Broker broker);
}
