package com.example.expensetracker.broker;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

/** The queries take the user's id, so nobody can use another person's keys. */
interface BrokerKeyRepository extends JpaRepository<BrokerKey, Long> {

    Optional<BrokerKey> findByUserIdAndBroker(Long userId, Broker broker);

    boolean existsByUserIdAndBroker(Long userId, Broker broker);
}
