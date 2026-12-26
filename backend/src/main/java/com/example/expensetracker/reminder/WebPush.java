package com.example.expensetracker.reminder;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Hands messages to the push services, which bring them to the browsers (RFC 8030). */
@Component
class WebPush {

    enum Answer {
        ACCEPTED,
        /** The browser does not want any more messages, or is no longer there. */
        GONE,
        /** Another try would not help. */
        REFUSED,
        /** Another try later may help. */
        SILENT
    }

    private static final Logger log = LoggerFactory.getLogger(WebPush.class);
    private static final Duration KEPT_FOR = Duration.ofDays(1); // for a phone that is off
    private static final Duration SIGNED_FOR = Duration.ofHours(12);

    private final PushKey key;
    private final List<Pattern> services;
    private final Clock clock;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    /** @param services such as "https://fcm.googleapis.com", where a * stands for any part of a name */
    WebPush(PushKey key, @Value("${app.push.services}") List<String> services, Clock clock) {
        this.key = key;
        this.services = services.stream()
            .map(service -> Pattern.compile(Pattern.quote(service).replace("*", "\\E[a-z0-9.-]+\\Q") + "(?=/)"))
            .toList();
        this.clock = clock;
    }

    /** @param topic a message that still waits for the browser gives way to a newer one about the same topic */
    Answer send(byte[] message, String topic, Device device) {
        Optional<String> service = serviceAt(device.getAddress());
        if (service.isEmpty()) {
            return Answer.REFUSED;
        }
        HttpRequest request;
        try {
            Base64.Decoder base64 = Base64.getUrlDecoder();
            byte[] sealed = SealedMessage.seal(message, base64.decode(device.getPublicKey()), base64.decode(device.getSecret()));
            request = HttpRequest.newBuilder(URI.create(device.getAddress()))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", key.authorizationFor(service.get(), clock.instant().plus(SIGNED_FOR)))
                .header("Content-Encoding", "aes128gcm")
                .header("Content-Type", "application/octet-stream")
                .header("TTL", String.valueOf(KEPT_FOR.toSeconds()))
                .header("Topic", topic)
                .header("Urgency", "high") // or a phone that lies still may show it hours later
                .POST(BodyPublishers.ofByteArray(sealed))
                .build();
        }
        catch (GeneralSecurityException | IllegalArgumentException e) { // no browser signs up like that
            return Answer.REFUSED;
        }
        return send(request, service.get());
    }

    private Answer send(HttpRequest request, String service) {
        try {
            int status = http.send(request, BodyHandlers.discarding()).statusCode();
            if (status >= 200 && status < 300) {
                return Answer.ACCEPTED;
            }
            log.info("{} answered a notification with status {}", service, status);
            return switch (status) {
                case 404, 410 -> Answer.GONE;
                case 429 -> Answer.SILENT;
                default -> status >= 500 ? Answer.SILENT : Answer.REFUSED;
            };
        }
        catch (IOException e) {
            log.info("{} did not take a notification: {}", service, e.getClass().getSimpleName());
            return Answer.SILENT;
        }
        catch (InterruptedException e) { // the app is being stopped
            Thread.currentThread().interrupt();
            return Answer.SILENT;
        }
    }

    /** Without this check, anyone could sign up a made-up browser and have the app call any address for them. */
    private Optional<String> serviceAt(String address) {
        return services.stream().map(service -> service.matcher(address)).filter(Matcher::lookingAt).map(Matcher::group).findFirst();
    }
}
