package com.example.expensetracker.broker;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

/** Every query takes the user's id. Other people's only come from the ContributionRepository, which has those who allowed it. */
interface BrokerAccountRepository extends JpaRepository<BrokerAccount, Long> {

    Optional<BrokerAccount> findByUserIdAndBroker(Long userId, Broker broker);

    List<BrokerAccount> findByUserIdOrderById(Long userId);
}
