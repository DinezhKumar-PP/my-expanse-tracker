package com.example.expensetracker.broker;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.Map;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.stereotype.Component;

/** Swaps an API key of Groww and its secret for the token of the day. Described at https://groww.in/trade-api/docs/curl */
@Component
class GrowwTokens {

    private static final Logger log = LoggerFactory.getLogger(GrowwTokens.class);

    /** Groww allows an account 150, and whoever owns it may have other programs that need some. */
    private static final int REQUESTS_A_DAY = 40;

    private final ReadOnlyHttp http;
    private final Clock clock;
    private LocalDate day;
    private int requests;

    GrowwTokens(ReadOnlyHttp http, Clock clock) {
        this.http = http;
        this.clock = clock;
    }

    /** Refuses until the owner of the key has approved the day's access on Groww. */
    String today(String key, String secret) throws TokenRefusedException, BrokerSilentException {
        countRequest();
        String timestamp = String.valueOf(clock.instant().getEpochSecond());
        ReadOnlyHttp.Answer answer = http.askGrowwForToken(
            Map.of("Authorization", "Bearer " + key, "X-API-VERSION", "1.0"),
            Map.of("key_type", "approval", "checksum", sha256(secret + timestamp), "timestamp", timestamp));
        if (answer.status() == 429 || answer.status() >= 500) {
            throw new BrokerSilentException("status " + answer.status());
        }
        String token = answer.body().path("token").asString(answer.body().path("payload").path("token").asString(""));
        if (answer.status() >= 300 || token.isEmpty()) {
            log.info("Groww has no token for today: status {}, {}", answer.status(),
                Stream.of("error", "errorMessage").map(name -> answer.body().path(name).path("message").asString(""))
                    .filter(reason -> !reason.isEmpty()).findFirst().orElse("no reason given"));
            throw new TokenRefusedException();
        }
        return token;
    }

    private synchronized void countRequest() throws BrokerSilentException {
        LocalDate today = LocalDate.now(clock);
        if (!today.equals(day)) {
            day = today;
            requests = 0;
        }
        if (requests == REQUESTS_A_DAY) {
            throw new BrokerSilentException("no more than " + REQUESTS_A_DAY + " requests for a token a day");
        }
        requests++;
    }

    private static String sha256(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        }
        catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // every Java has it
        }
    }
}
