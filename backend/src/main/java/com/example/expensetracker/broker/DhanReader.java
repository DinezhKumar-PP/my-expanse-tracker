package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.net.URI;
import java.util.Map;
import java.util.stream.Stream;

import tools.jackson.databind.JsonNode;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Described at https://docs.dhanhq.co/api/v2 */
@Component
class DhanReader implements BrokerReader {

    private static final String NO_HOLDINGS = "DH-1111"; // an account without shares gets this error, not an empty list

    private final ReadOnlyHttp http;
    private final String address;

    DhanReader(ReadOnlyHttp http, @Value("${app.brokers.dhan}") String address) {
        this.http = http;
        this.address = address;
    }

    @Override
    public Broker broker() {
        return Broker.DHAN;
    }

    @Override
    public Money read(String token) throws TokenRefusedException, BrokerSilentException {
        Map<String, String> headers = Map.of("access-token", token);
        ReadOnlyHttp.Answer holdings = http.get(URI.create(address + "/holdings"), headers);
        JsonNode funds = http.get(URI.create(address + "/fundlimit"), headers).content();
        if (!funds.path("withdrawableBalance").isNumber()) {
            throw new BrokerSilentException("no cash in the answer");
        }
        return new Money(worth(holdings), funds.path("withdrawableBalance").decimalValue());
    }

    private static BigDecimal worth(ReadOnlyHttp.Answer holdings) throws TokenRefusedException, BrokerSilentException {
        if (Stream.of("errorCode", "internalErrorCode")
                .anyMatch(name -> holdings.body().path(name).asString("").equals(NO_HOLDINGS))) {
            return BigDecimal.ZERO;
        }
        BigDecimal worth = BigDecimal.ZERO;
        for (JsonNode share : holdings.content()) {
            BigDecimal price = share.path("lastTradedPrice").asDecimal(BigDecimal.ZERO);
            if (price.signum() == 0) {
                price = share.path("avgCostPrice").asDecimal(BigDecimal.ZERO);
            }
            worth = worth.add(price.multiply(share.path("totalQty").asDecimal(BigDecimal.ZERO)));
        }
        return worth;
    }
}
