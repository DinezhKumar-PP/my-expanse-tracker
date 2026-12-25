package com.example.expensetracker.broker;

import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

/**
 * The only way this app talks to a broker. It can send GET requests and nothing else, because the brokers' tokens
 * could also place orders: no code here may be able to buy, sell or move money.
 */
@Component
class ReadOnlyHttp {

    record Answer(int status, JsonNode body) {

        /** The body of an answer that went well. */
        JsonNode content() throws TokenRefusedException, BrokerSilentException {
            if (status == 401 || status == 403) {
                throw new TokenRefusedException();
            }
            if (status != 200) {
                throw new BrokerSilentException("status " + status);
            }
            return body;
        }
    }

    private final RestClient client;
    private final JsonMapper json;

    ReadOnlyHttp(JsonMapper json) {
        this.json = json;
        var requests = new JdkClientHttpRequestFactory(
            HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        requests.setReadTimeout(Duration.ofSeconds(10));
        this.client = RestClient.builder().requestFactory(requests).build();
    }

    Answer get(URI address, Map<String, String> headers) throws BrokerSilentException {
        try {
            return client.get().uri(address)
                .accept(MediaType.APPLICATION_JSON)
                .headers(all -> headers.forEach(all::set))
                .exchange((request, response) -> new Answer(response.getStatusCode().value(),
                    json.readTree(new String(response.getBody().readAllBytes(), StandardCharsets.UTF_8))));
        }
        catch (ResourceAccessException | JacksonException e) {
            throw new BrokerSilentException(e.getClass().getSimpleName() + " from " + address.getHost());
        }
    }
}
