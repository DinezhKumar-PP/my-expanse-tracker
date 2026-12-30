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
import org.springframework.web.util.UriComponentsBuilder;

/** Described at https://groww.in/trade-api/docs/curl */
@Component
class GrowwReader implements BrokerReader {

    private static final int PRICES_AT_ONCE = 50;

    private final ReadOnlyHttp http;
    private final String address;

    GrowwReader(ReadOnlyHttp http, @Value("${app.brokers.groww}") String address) {
        this.http = http;
        this.address = address;
    }

    @Override
    public Broker broker() {
        return Broker.GROWW;
    }

    @Override
    public Money read(String token) throws TokenRefusedException, BrokerSilentException {
        Map<String, String> headers = Map.of("Authorization", "Bearer " + token, "X-API-VERSION", "1.0");
        JsonNode holdings = payload(http.get(URI.create(address + "/v1/holdings/user"), headers));
        List<Share> shares = new ArrayList<>();
        for (JsonNode share : holdings.path("holdings")) {
            shares.add(new Share(share.path("trading_symbol").asString(""),
                share.path("quantity").asDecimal(BigDecimal.ZERO), share.path("average_price").asDecimal(BigDecimal.ZERO)));
        }
        // What is left for buying shares. The clear_cash next to it still has in it what was used for trades today
        JsonNode cash = payload(http.get(URI.create(address + "/v1/margins/detail/user"), headers))
            .path("equity_margin_details").path("cnc_balance_available");
        if (!cash.isNumber()) {
            throw new BrokerSilentException("no cash in the answer");
        }
        return new Money(Share.worth(shares, PRICES_AT_ONCE, codes -> prices(codes, headers)), cash.decimalValue());
    }

    private Map<String, BigDecimal> prices(List<String> codes, Map<String, String> headers)
            throws TokenRefusedException, BrokerSilentException {
        URI prices = UriComponentsBuilder.fromUriString(address + "/v1/live-data/ltp")
            .queryParam("segment", "CASH").queryParam("exchange_symbols", "{codes}")
            .encode().buildAndExpand(String.join(",", codes)).toUri();
        ReadOnlyHttp.Answer answer = http.get(prices, headers);
        if (answer.status() == 403) { // live prices are not part of every plan there, but the token itself works
            return Map.of();
        }
        Map<String, BigDecimal> known = new HashMap<>();
        if (answer.status() == 400 || answer.status() == 404) { // it does not know one of them: look for it in halves
            int half = codes.size() / 2;
            if (half > 0) {
                known.putAll(prices(codes.subList(0, half), headers));
                known.putAll(prices(codes.subList(half, codes.size()), headers));
            }
            return known;
        }
        for (Map.Entry<String, JsonNode> price : payload(answer).properties()) {
            if (price.getValue().isNumber() && price.getValue().decimalValue().signum() > 0) {
                known.put(price.getKey(), price.getValue().decimalValue());
            }
        }
        return known;
    }

    private static JsonNode payload(ReadOnlyHttp.Answer answer) throws TokenRefusedException, BrokerSilentException {
        JsonNode body = answer.content();
        if (!body.path("status").asString("").equals("SUCCESS")) {
            throw new BrokerSilentException("no success in the answer");
        }
        return body.path("payload");
    }
}
