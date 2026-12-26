package com.example.expensetracker.ledger;

import org.springframework.data.jpa.repository.JpaRepository;

interface OpeningBalanceRepository extends JpaRepository<OpeningBalance, Long> {
}
