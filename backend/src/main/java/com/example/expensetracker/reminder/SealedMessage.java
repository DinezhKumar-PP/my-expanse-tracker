package com.example.expensetracker.reminder;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.security.crypto.keygen.KeyGenerators;

/** Encrypts a message so that only the browser it is for can read it, and not the push service on the way there (RFC 8291). */
final class SealedMessage {

    static final int SALT_BYTES = 16;

    private static final int RECORD_BYTES = 4096; // the most that push services take
    private static final int TAG_BITS = 128;
    private static final byte LAST_RECORD = 2;

    private SealedMessage() {
    }

    /**
     * @param browserKey the public key of the browser
     * @param secret what else only the browser and this app know
     */
    static byte[] seal(byte[] message, byte[] browserKey, byte[] secret) throws GeneralSecurityException {
        return seal(message, browserKey, secret, P256.newKeys(), KeyGenerators.secureRandom(SALT_BYTES).generateKey());
    }

    /** With keys and a salt that must never be used again. */
    static byte[] seal(byte[] message, byte[] browserKey, byte[] secret, KeyPair keys, byte[] salt) throws GeneralSecurityException {
        byte[] sender = P256.pointOf(keys.getPublic());
        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(keys.getPrivate());
        agreement.doPhase(P256.publicKey(browserKey), true);
        byte[] shared = derive(secret, agreement.generateSecret(), join(ascii("WebPush: info\0"), browserKey, sender), 32);
        byte[] key = derive(salt, shared, ascii("Content-Encoding: aes128gcm\0"), 16);
        byte[] nonce = derive(salt, shared, ascii("Content-Encoding: nonce\0"), 12);

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_BITS, nonce));
        byte[] record = cipher.doFinal(join(message, new byte[] { LAST_RECORD }));
        byte[] head = ByteBuffer.allocate(SALT_BYTES + Integer.BYTES + 1)
            .put(salt).putInt(RECORD_BYTES).put((byte) sender.length).array();
        return join(head, sender, record);
    }

    /** Makes a key out of a secret (HKDF, RFC 5869). One round of it is enough for up to 32 bytes. */
    static byte[] derive(byte[] salt, byte[] secret, byte[] purpose, int length) throws GeneralSecurityException {
        return Arrays.copyOf(hash(hash(salt, secret), join(purpose, new byte[] { 1 })), length);
    }

    private static byte[] hash(byte[] key, byte[] data) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data);
    }

    static byte[] ascii(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }

    static byte[] join(byte[]... parts) {
        ByteBuffer all = ByteBuffer.allocate(Arrays.stream(parts).mapToInt(part -> part.length).sum());
        for (byte[] part : parts) {
            all.put(part);
        }
        return all.array();
    }
}
