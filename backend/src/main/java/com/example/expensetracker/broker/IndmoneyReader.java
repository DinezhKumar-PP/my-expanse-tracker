package com.example.expensetracker.broker;

import java.math.BigDecimal;
import java.net.URI;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import tools.jackson.databind.JsonNode;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** INDmoney calls its broker, and the API, INDstocks. Described at https://api-docs.indstocks.com */
@Component
class IndmoneyReader implements BrokerReader {

    private static final int PRICES_AT_ONCE = 500;

    private final ReadOnlyHttp http;
    private final String address;

    IndmoneyReader(ReadOnlyHttp http, @Value("${app.brokers.indmoney}") String address) {
        this.http = http;
        this.address = address;
    }

    @Override
    public Broker broker() {
        return Broker.INDMONEY;
    }

    @Override
    public Money read(String token) throws TokenRefusedException, BrokerSilentException {
        Map<String, String> headers = Map.of("Authorization", token); // without "Bearer"
        List<Share> shares = new ArrayList<>();
        for (JsonNode share : data("/portfolio/holdings", headers)) {
            shares.add(new Share(share.path("security_id").asString(""),
                share.path("total_qty").asDecimal(BigDecimal.ZERO), share.path("avg_price").asDecimal(BigDecimal.ZERO)));
        }
        BigDecimal cash = data("/funds", headers).path("withdrawal_balance").asDecimal(BigDecimal.ZERO); // may leave out zeros
        return new Money(Share.worth(shares, PRICES_AT_ONCE, codes -> prices(codes, headers)), cash);
    }

    private Map<String, BigDecimal> prices(List<String> codes, Map<String, String> headers)
            throws TokenRefusedException, BrokerSilentException {
        Map<String, BigDecimal> known = new HashMap<>();
        for (Map.Entry<String, JsonNode> quote
                : data("/market/quotes/ltp?scrip-codes=" + String.join(",", codes), headers).properties()) {
            JsonNode price = quote.getValue().path("live_price");
            if (price.isNumber() && price.decimalValue().signum() > 0) {
                known.put(quote.getKey(), price.decimalValue());
            }
        }
        return known;
    }

    private JsonNode data(String path, Map<String, String> headers) throws TokenRefusedException, BrokerSilentException {
        JsonNode body = http.get(URI.create(address + path), headers).content();
        if (!body.path("status").asString("").equals("success")) {
            throw new BrokerSilentException("no success in the answer");
        }
        return body.path("data");
    }
}
