package com.example.expensetracker.reminder;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.Signature;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;

import com.example.expensetracker.KeyFile;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The keys that push services know this app by (VAPID, RFC 8292). A browser is given the public one when it signs up, and from
 * then on only gets messages that are signed with the private one. They are in a file of their own, made on the first start.
 */
@Component
class PushKey {

    private static final Base64.Encoder BASE64 = Base64.getUrlEncoder().withoutPadding();

    private final KeyPair keys;
    private final String contact;
    private final JsonMapper json;

    PushKey(@Value("${app.push.key-file}") Path file, @Value("${app.push.contact}") String contact, JsonMapper json)
            throws IOException, GeneralSecurityException {
        this.keys = P256.unpack(KeyFile.readOrMake(file, () -> P256.pack(P256.newKeys())));
        this.contact = contact;
        this.json = json;
    }

    /** The public one, as browsers take it. */
    String forBrowsers() {
        return BASE64.encodeToString(P256.pointOf(keys.getPublic()));
    }

    /**
     * What goes with a message, to show who it is from.
     *
     * @param service the push service it is for, such as "https://fcm.googleapis.com"
     * @param until at most a day from now
     */
    String authorizationFor(String service, Instant until) throws GeneralSecurityException {
        String claims = encoded(Map.of("typ", "JWT", "alg", "ES256"))
            + "." + encoded(Map.of("aud", service, "exp", until.getEpochSecond(), "sub", contact));
        Signature signature = Signature.getInstance("SHA256withECDSAinP1363Format");
        signature.initSign(keys.getPrivate());
        signature.update(claims.getBytes(StandardCharsets.US_ASCII));
        return "vapid t=" + claims + "." + BASE64.encodeToString(signature.sign()) + ", k=" + forBrowsers();
    }

    private String encoded(Map<String, ?> part) {
        return BASE64.encodeToString(json.writeValueAsBytes(part));
    }
}
