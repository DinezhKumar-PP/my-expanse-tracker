package com.example.expensetracker.broker;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.HexFormat;

import javax.crypto.spec.SecretKeySpec;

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
        encryptor = new AesBytesEncryptor(new SecretKeySpec(keyFrom(keyFile), "AES"),
            KeyGenerators.secureRandom(16), CipherAlgorithm.GCM);
    }

    private static byte[] keyFrom(Path file) throws IOException {
        if (Files.notExists(file)) {
            Files.createDirectories(file.toAbsolutePath().getParent());
            Files.write(file, KeyGenerators.secureRandom(KEY_BYTES).generateKey());
            if (file.getFileSystem().supportedFileAttributeViews().contains("posix")) { // Windows keeps home folders private
                Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------"));
            }
        }
        return Files.readAllBytes(file);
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
