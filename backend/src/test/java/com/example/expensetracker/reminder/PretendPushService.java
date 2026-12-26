package com.example.expensetracker.reminder;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.Signature;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.security.crypto.keygen.KeyGenerators;

/**
 * Plays the push service of a browser, on this PC, so that no test talks to a real one. It is as strict as they are: whatever is
 * not signed or not sealed as it should be is refused.
 */
public class PretendPushService {

    private static final Pattern VAPID = Pattern.compile("vapid t=(([\\w-]+)\\.([\\w-]+))\\.([\\w-]+), k=([\\w-]+)");
    private static final Base64.Encoder TO_BASE64 = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder FROM_BASE64 = Base64.getUrlDecoder();
    private static final JsonMapper JSON = new JsonMapper();

    private final Map<String, Phone> phones = new ConcurrentHashMap<>();
    private final Supplier<Instant> now;
    private final HttpServer server;

    /** A phone with a browser that has signed up here, and that opens what comes for it. */
    public class Phone {

        /** What it got so far. */
        public final List<JsonNode> messages = new CopyOnWriteArrayList<>();
        /** What the push service answers to a message for it. */
        public volatile int status = 201;

        private final String path = "/push/" + UUID.randomUUID();
        private final KeyPair keys = P256.newKeys();
        private final byte[] secret = KeyGenerators.secureRandom(16).generateKey();

        public String address() {
            return PretendPushService.this.address() + path;
        }

        public String publicKey() {
            return TO_BASE64.encodeToString(P256.pointOf(keys.getPublic()));
        }

        public String secret() {
            return TO_BASE64.encodeToString(secret);
        }

        private JsonNode open(byte[] body) throws GeneralSecurityException {
            ByteBuffer parts = ByteBuffer.wrap(body);
            byte[] salt = next(parts, 16);
            check(parts.getInt() == 4096 && body.length <= 4096);
            byte[] sender = next(parts, parts.get());
            KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
            agreement.init(keys.getPrivate());
            agreement.doPhase(P256.publicKey(sender), true);
            byte[] shared = SealedMessage.derive(secret, agreement.generateSecret(),
                SealedMessage.join(SealedMessage.ascii("WebPush: info\0"), P256.pointOf(keys.getPublic()), sender), 32);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE,
                new SecretKeySpec(SealedMessage.derive(salt, shared, SealedMessage.ascii("Content-Encoding: aes128gcm\0"), 16), "AES"),
                new GCMParameterSpec(128, SealedMessage.derive(salt, shared, SealedMessage.ascii("Content-Encoding: nonce\0"), 12)));
            byte[] record = cipher.doFinal(next(parts, parts.remaining()));
            check(record[record.length - 1] == 2);
            return JSON.readTree(Arrays.copyOf(record, record.length - 1));
        }
    }

    public PretendPushService(Supplier<Instant> now) {
        this.now = now;
        try {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        }
        catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        server.createContext("/", this::answer);
        server.start();
    }

    public String address() {
        return "http://localhost:" + server.getAddress().getPort();
    }

    public Phone newPhone() {
        Phone phone = new Phone();
        phones.put(phone.path, phone);
        return phone;
    }

    public void stop() {
        server.stop(0);
    }

    private void answer(HttpExchange exchange) throws IOException {
        try (exchange) {
            byte[] body = exchange.getRequestBody().readAllBytes();
            Phone phone = phones.get(exchange.getRequestURI().getPath());
            int status;
            if (phone == null) {
                status = 404;
            }
            else if (phone.status != 201) {
                status = phone.status;
            }
            else {
                try {
                    checkSender(exchange.getRequestHeaders());
                    phone.messages.add(phone.open(body));
                    status = 201;
                }
                catch (GeneralSecurityException | IllegalArgumentException e) {
                    status = 400;
                }
            }
            exchange.sendResponseHeaders(status, -1);
        }
    }

    private void checkSender(Headers headers) throws GeneralSecurityException {
        check("aes128gcm".equals(headers.getFirst("Content-Encoding")));
        check("86400".equals(headers.getFirst("TTL")));
        check("high".equals(headers.getFirst("Urgency")));
        check(headers.getFirst("Topic").matches("[A-Za-z0-9_-]{1,32}"));
        Matcher vapid = VAPID.matcher(headers.getFirst("Authorization"));
        check(vapid.matches());
        Signature signature = Signature.getInstance("SHA256withECDSAinP1363Format");
        signature.initVerify(P256.publicKey(FROM_BASE64.decode(vapid.group(5))));
        signature.update(vapid.group(1).getBytes(StandardCharsets.US_ASCII));
        check(signature.verify(FROM_BASE64.decode(vapid.group(4))));
        JsonNode head = JSON.readTree(FROM_BASE64.decode(vapid.group(2)));
        check(head.get("typ").asString().equals("JWT") && head.get("alg").asString().equals("ES256"));
        JsonNode claims = JSON.readTree(FROM_BASE64.decode(vapid.group(3)));
        check(claims.get("aud").asString().equals(address()));
        check(claims.get("sub").asString().startsWith("mailto:"));
        Instant until = Instant.ofEpochSecond(claims.get("exp").asLong());
        check(until.isAfter(now.get()) && !until.isAfter(now.get().plus(Duration.ofDays(1))));
    }

    private static void check(boolean isRight) {
        if (!isRight) {
            throw new IllegalArgumentException();
        }
    }

    private static byte[] next(ByteBuffer parts, int length) {
        byte[] part = new byte[length];
        parts.get(part);
        return part;
    }
}
