package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Shares of one company. The id is what the broker calls it when it is asked for a price. */
record Share(String id, BigDecimal quantity, BigDecimal pricePaid) {

    /** Asks for the prices of codes like NSE_RELIANCE, and leaves out those that have none. */
    interface Prices {

        Map<String, BigDecimal> of(List<String> codes) throws TokenRefusedException, BrokerSilentException;
    }

    /** What they are all worth. A share without a price counts at what was paid for it. */
    static BigDecimal worth(List<Share> shares, int codesAtOnce, Prices prices)
            throws TokenRefusedException, BrokerSilentException {
        Map<String, BigDecimal> known = new HashMap<>();
        for (String exchange : List.of("NSE_", "BSE_")) { // nearly every share trades on the first
            List<String> codes = shares.stream().map(Share::id).distinct()
                .filter(id -> !known.containsKey(id)).map(exchange::concat).toList();
            for (int from = 0; from < codes.size(); from += codesAtOnce) {
                prices.of(codes.subList(from, Math.min(from + codesAtOnce, codes.size())))
                    .forEach((code, price) -> known.put(code.substring(exchange.length()), price));
            }
        }
        return shares.stream()
            .map(share -> share.quantity().multiply(known.getOrDefault(share.id(), share.pricePaid())))
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
