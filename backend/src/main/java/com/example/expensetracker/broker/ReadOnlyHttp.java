package com.example.expensetracker.broker;

import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

/**
 * The only way this app talks to a broker. It can send GET requests and ask for a token, and nothing else, because the
 * brokers' tokens could also place orders: no code here may be able to buy, sell or move money.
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
    private final URI growwTokens;

    ReadOnlyHttp(JsonMapper json, @Value("${app.brokers.groww}") String groww) {
        this.json = json;
        this.growwTokens = URI.create(groww + "/v1/token/api/access");
        var requests = new JdkClientHttpRequestFactory(
            HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        requests.setReadTimeout(Duration.ofSeconds(10));
        this.client = RestClient.builder().requestFactory(requests).build();
    }

    Answer get(URI address, Map<String, String> headers) throws BrokerSilentException {
        return answerTo(client.get().uri(address), address, headers);
    }

    /** The only request that is not a GET. It cannot go anywhere else. */
    Answer askGrowwForToken(Map<String, String> headers, Map<String, String> question) throws BrokerSilentException {
        return answerTo(client.post().uri(growwTokens).contentType(MediaType.APPLICATION_JSON).body(question), growwTokens, headers);
    }

    private Answer answerTo(RestClient.RequestHeadersSpec<?> request, URI address, Map<String, String> headers)
            throws BrokerSilentException {
        try {
            return request.accept(MediaType.APPLICATION_JSON)
                .headers(all -> headers.forEach(all::set))
                .exchange((sent, response) -> new Answer(response.getStatusCode().value(),
                    json.readTree(new String(response.getBody().readAllBytes(), StandardCharsets.UTF_8))));
        }
        catch (ResourceAccessException | JacksonException e) {
            throw new BrokerSilentException(e.getClass().getSimpleName() + " from " + address.getHost());
        }
    }
}
