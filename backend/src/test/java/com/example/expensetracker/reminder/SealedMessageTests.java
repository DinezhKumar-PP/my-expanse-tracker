package com.example.expensetracker.reminder;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.util.Base64;

import org.junit.jupiter.api.Test;

class SealedMessageTests {

    /** The example that RFC 8291 works out step by step. */
    @Test
    void sealsTheExampleOfTheStandard() throws GeneralSecurityException {
        byte[] message = "When I grow up, I want to be a watermelon".getBytes(StandardCharsets.UTF_8);
        byte[] browserKey = bytes("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4");
        byte[] secret = bytes("BTBZMqHH6r4Tts7J_aSIgg");
        KeyPair keys = new KeyPair(
            P256.publicKey(bytes("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8")),
            P256.privateKey(bytes("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw")));
        byte[] salt = bytes("DGv6ra1nlYgDCS1FRnbzlw");

        assertThat(SealedMessage.seal(message, browserKey, secret, keys, salt)).isEqualTo(bytes(
            "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_"
                + "yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"));
    }

    /** Many, because only one number in 256 begins with a zero, which Java leaves out. */
    @Test
    void keysAreTheSameAfterTheyWereInAFile() throws GeneralSecurityException {
        for (int i = 0; i < 1000; i++) {
            KeyPair keys = P256.newKeys();
            KeyPair again = P256.unpack(P256.pack(keys));
            assertThat(again.getPrivate()).isEqualTo(keys.getPrivate());
            assertThat(again.getPublic()).isEqualTo(keys.getPublic());
        }
    }

    private static byte[] bytes(String base64) {
        return Base64.getUrlDecoder().decode(base64);
    }
}
