package com.example.expensetracker.ledger;

import java.math.BigDecimal;

import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** What each profile started with. */
@Service
public class OpeningBalances {

    private final OpeningBalanceRepository balances;
    private final ProfileService profiles;

    OpeningBalances(OpeningBalanceRepository balances, ProfileService profiles) {
        this.balances = balances;
        this.profiles = profiles;
    }

    public BigDecimal of(OpenProfile profile) {
        return balances.findById(profile.id()).map(OpeningBalance::getAmount).orElse(BigDecimal.ZERO);
    }

    @Transactional
    public void set(OpenProfile profile, BigDecimal amount) {
        balances.save(new OpeningBalance(profile.id(), amount));
        profiles.changed(profile);
    }
}
