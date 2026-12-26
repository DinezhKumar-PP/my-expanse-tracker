package com.example.expensetracker.broker;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.HexFormat;

import javax.crypto.spec.SecretKeySpec;

import com.example.expensetracker.KeyFile;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.encrypt.AesBytesEncryptor;
import org.springframework.security.crypto.encrypt.AesBytesEncryptor.CipherAlgorithm;
import org.springframework.security.crypto.keygen.KeyGenerators;
import org.springframework.stereotype.Component;

/**
 * Locks tokens before they go into the database, so that looking into it does not give anyone access to a broker.
 * The key is in a file of its own, made on the first start. Without that file, tokens have to be pasted again.
 */
@Component
class TokenVault {

    private static final int KEY_BYTES = 32;

    private final AesBytesEncryptor encryptor;

    TokenVault(@Value("${app.token-key-file}") Path keyFile) throws IOException {
        byte[] key = KeyFile.readOrMake(keyFile, () -> KeyGenerators.secureRandom(KEY_BYTES).generateKey());
        encryptor = new AesBytesEncryptor(new SecretKeySpec(key, "AES"), KeyGenerators.secureRandom(16), CipherAlgorithm.GCM);
    }

    String lock(String token) {
        return HexFormat.of().formatHex(encryptor.encrypt(token.getBytes(StandardCharsets.UTF_8)));
    }

    String unlock(String locked) throws TokenRefusedException {
        try {
            return new String(encryptor.decrypt(HexFormat.of().parseHex(locked)), StandardCharsets.UTF_8);
        }
        catch (IllegalStateException | IllegalArgumentException e) { // locked with another key
            throw new TokenRefusedException();
        }
    }
}
