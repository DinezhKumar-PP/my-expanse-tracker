package com.example.expensetracker.reminder;

import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.security.spec.InvalidKeySpecException;
import java.util.Arrays;

/**
 * The elliptic curve of web push, and its keys the way they travel. A private key is a number of 32 bytes. A public key is a
 * point: a 4, which says that both coordinates follow, and then those.
 */
final class P256 {

    static final int POINT_BYTES = 65;

    private static final int NUMBER_BYTES = 32;
    private static final ECParameterSpec CURVE;

    static {
        try {
            AlgorithmParameters curve = AlgorithmParameters.getInstance("EC");
            curve.init(new ECGenParameterSpec("secp256r1"));
            CURVE = curve.getParameterSpec(ECParameterSpec.class);
        }
        catch (GeneralSecurityException e) {
            throw new IllegalStateException(e); // every Java has it
        }
    }

    private P256() {
    }

    static KeyPair newKeys() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
            generator.initialize(CURVE);
            return generator.generateKeyPair();
        }
        catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    static byte[] pointOf(PublicKey key) {
        ECPoint point = ((ECPublicKey) key).getW();
        return ByteBuffer.allocate(POINT_BYTES).put((byte) 4).put(bytesOf(point.getAffineX())).put(bytesOf(point.getAffineY())).array();
    }

    static PublicKey publicKey(byte[] point) throws GeneralSecurityException {
        if (point.length != POINT_BYTES || point[0] != 4) {
            throw new InvalidKeySpecException("Not a point with both coordinates");
        }
        BigInteger x = new BigInteger(1, point, 1, NUMBER_BYTES);
        BigInteger y = new BigInteger(1, point, 1 + NUMBER_BYTES, NUMBER_BYTES);
        return KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), CURVE));
    }

    static PrivateKey privateKey(byte[] number) throws GeneralSecurityException {
        return KeyFactory.getInstance("EC").generatePrivate(new ECPrivateKeySpec(new BigInteger(1, number), CURVE));
    }

    /** Both keys in one, for a file. */
    static byte[] pack(KeyPair keys) {
        return ByteBuffer.allocate(NUMBER_BYTES + POINT_BYTES)
            .put(bytesOf(((ECPrivateKey) keys.getPrivate()).getS())).put(pointOf(keys.getPublic())).array();
    }

    static KeyPair unpack(byte[] keys) throws GeneralSecurityException {
        return new KeyPair(publicKey(Arrays.copyOfRange(keys, NUMBER_BYTES, keys.length)), privateKey(Arrays.copyOf(keys, NUMBER_BYTES)));
    }

    /** Always 32 of them. Java leaves out zeros at the start, or adds one for the sign. */
    private static byte[] bytesOf(BigInteger number) {
        byte[] bytes = number.toByteArray();
        byte[] all = new byte[NUMBER_BYTES];
        int length = Math.min(bytes.length, NUMBER_BYTES);
        System.arraycopy(bytes, bytes.length - length, all, NUMBER_BYTES - length, length);
        return all;
    }
}
