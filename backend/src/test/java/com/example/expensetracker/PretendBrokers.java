package com.example.expensetracker;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Plays the brokers' servers, on this PC, so that no test talks to the real ones. Everyone has the same shares there. */
class PretendBrokers {

    /** An API key at Groww, and its secret. */
    static final String KEY = "an.api.key";
    static final String SECRET = "the-secret-of-the-key";

    /** Everything that was asked of it, except for reading. */
    final Set<String> notReading = ConcurrentHashMap.newKeySet();
    /** How often it was asked for the token of the day, which it only hands out after access was approved. */
    final AtomicInteger tokenRequests = new AtomicInteger();
    volatile boolean accessApproved;
    volatile String tokenOfTheDay;
    volatile boolean down;
    /** The one address that fails while the others work, such as "/groww/v1/holdings/user". */
    volatile String broken;
    volatile boolean noSharesAtDhan;
    volatile boolean noLivePricesAtGroww;
    volatile String priceOfReliance;

    private final Set<String> tokens = ConcurrentHashMap.newKeySet();
    private final HttpServer server;

    PretendBrokers() {
        try {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        }
        catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        server.createContext("/", this::answer);
        server.start();
    }

    String address() {
        return "http://localhost:" + server.getAddress().getPort();
    }

    void stop() {
        server.stop(0);
    }

    /** A token that works until it is revoked. */
    String newToken() {
        String token = "token." + UUID.randomUUID();
        tokens.add(token);
        return token;
    }

    void revoke(String token) {
        tokens.remove(token);
    }

    private void answer(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (!exchange.getRequestMethod().equals("GET")) {
            notReading.add(exchange.getRequestMethod() + " " + path);
        }
        int status = 200;
        String body;
        if (down || path.equals(broken)) {
            status = 503;
            body = "<html>Down for maintenance</html>";
        }
        else if (path.equals("/groww/v1/token/api/access")) {
            tokenRequests.incrementAndGet();
            if (accessApproved && isSigned(exchange)) {
                tokenOfTheDay = newToken();
                body = """
                    {"token": "%s", "tokenRefId": "1", "sessionName": "one", "expiry": "2026-03-11T06:00:00", "isActive": true}"""
                    .formatted(tokenOfTheDay);
            }
            else {
                status = 401;
                body = """
                    {"status": "FAILURE", "error": {"code": "GA005", "message": "User not authorised."}}""";
            }
        }
        else if (!tokens.contains(tokenIn(exchange, path))) {
            status = 401;
            body = "{}";
        }
        else {
            List<String> codes = codesIn(exchange.getRequestURI().getQuery());
            body = switch (path) {
                case "/groww/v1/holdings/user" -> """
                    {"status": "SUCCESS", "payload": {"holdings": [
                      {"trading_symbol": "RELIANCE", "quantity": 10, "average_price": 1200, "pledge_quantity": 4},
                      {"trading_symbol": "ONLYBSE", "quantity": 5, "average_price": 90},
                      {"trading_symbol": "UNPRICED", "quantity": 2, "average_price": 50}]}}""";
                case "/groww/v1/margins/detail/user" -> """
                    {"status": "SUCCESS", "payload": {
                      "clear_cash": 1850.75, "net_margin_used": 350.5, "brokerage_and_charges": 0, "collateral_available": 5000,
                      "fno_margin_details": {"net_fno_margin_used": -300, "option_buy_balance_available": 1500.25,
                        "option_sell_balance_available": 6500.25, "future_balance_available": 6500.25},
                      "equity_margin_details": {"cnc_balance_available": 1500.25, "mis_balance_available": 6500.25}}}""";
                case "/groww/v1/live-data/ltp" -> {
                    if (noLivePricesAtGroww) {
                        status = 403;
                        yield """
                            {"status": "FAILURE", "error": {"code": "GA005", "message": "Not part of your plan."}}""";
                    }
                    if (!prices().keySet().containsAll(codes)) { // one it does not know spoils the whole answer
                        status = 400;
                        yield """
                            {"status": "FAILURE", "error": {"code": "GA001", "message": "Invalid trading symbol."}}""";
                    }
                    yield "{\"status\": \"SUCCESS\", \"payload\": {" + prices(codes, "%s") + "}}";
                }
                case "/indmoney/portfolio/holdings" -> """
                    {"status": "success", "data": [
                      {"security_id": "2885", "symbol": "RELIANCE", "total_qty": 3, "avg_price": 1200},
                      {"security_id": "540000", "symbol": "ONLYBSE", "total_qty": 100, "avg_price": 90},
                      {"security_id": "9", "symbol": "UNPRICED", "total_qty": 1, "avg_price": 11.5}]}""";
                case "/indmoney/funds" -> """
                    {"status": "success", "data": {"sod_balance": 4996.47, "withdrawal_balance": 2983.47}}""";
                case "/indmoney/market/quotes/ltp" -> // it leaves out the ones it does not know
                    "{\"status\": \"success\", \"data\": {" + prices(codes, "{\"live_price\": %s}") + "}}";
                case "/dhan/holdings" -> {
                    if (noSharesAtDhan) {
                        status = 500;
                        yield """
                            {"errorCode": "DHOLDING_ERROR", "internalErrorCode": "DH-1111"}""";
                    }
                    yield """
                        [{"tradingSymbol": "RELIANCE", "totalQty": 2, "collateralQty": 1, "avgCostPrice": 1200, "lastTradedPrice": %s},
                         {"tradingSymbol": "UNPRICED", "totalQty": 5, "avgCostPrice": 20.1, "lastTradedPrice": 0.0}]"""
                        .formatted(priceOfReliance);
                }
                case "/dhan/fundlimit" -> """
                    {"availabelBalance": 25000.0, "collateralAmount": 700.0, "withdrawableBalance": 24287.03}""";
                default -> {
                    status = 404;
                    yield "{}";
                }
            };
        }
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        try (exchange) {
            exchange.getResponseBody().write(bytes);
        }
    }

    /** With the key, and with a checksum that only someone who has the secret can make. */
    private static boolean isSigned(HttpExchange exchange) throws IOException {
        JsonNode question = new JsonMapper().readTree(exchange.getRequestBody().readAllBytes());
        String timestamp = question.get("timestamp").asString();
        return ("Bearer " + KEY).equals(exchange.getRequestHeaders().getFirst("Authorization"))
            && question.get("key_type").asString().equals("approval") && timestamp.matches("[0-9]{10}")
            && question.get("checksum").asString().equals(sha256(SECRET + timestamp));
    }

    private static String sha256(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        }
        catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Each broker wants the token in a header of its own. */
    private static String tokenIn(HttpExchange exchange, String path) {
        var headers = exchange.getRequestHeaders();
        String authorization = headers.getOrDefault("Authorization", List.of("")).getFirst();
        if (path.startsWith("/groww/")) {
            boolean complete = authorization.startsWith("Bearer ") && "1.0".equals(headers.getFirst("X-API-VERSION"));
            return complete ? authorization.substring("Bearer ".length()) : "";
        }
        return path.startsWith("/dhan/") ? headers.getOrDefault("access-token", List.of("")).getFirst() : authorization;
    }

    private Map<String, String> prices() {
        return Map.of("NSE_RELIANCE", priceOfReliance, "BSE_ONLYBSE", "100", "NSE_2885", priceOfReliance, "BSE_540000", "10.1");
    }

    private String prices(List<String> codes, String shape) {
        return codes.stream().filter(prices()::containsKey)
            .map(code -> "\"" + code + "\": " + shape.formatted(prices().get(code)))
            .collect(Collectors.joining(", "));
    }

    private static List<String> codesIn(String query) {
        return query == null ? List.of() : Arrays.asList(query.substring(query.lastIndexOf('=') + 1).split(","));
    }
}
