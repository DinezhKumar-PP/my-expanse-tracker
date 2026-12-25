package com.example.expensetracker;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.convention.TestBean;

/** Runs the whole API over real HTTP, with cookies, the way the frontend uses it. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class ExpenseTrackerApiTests {

    private static final String PASSWORD = "correct-horse";

    @LocalServerPort
    int port;

    @Autowired
    JsonMapper json;

    /** "Today" is 10 March 2026 in every test. */
    @TestBean
    Clock clock;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-03-10T06:00:00Z"), ZoneOffset.UTC);
    }

    @Test
    void everythingExceptSigningUpNeedsALogin() {
        Browser visitor = new Browser();

        assertThat(visitor.get("/api/auth/me").body().isNull()).isTrue();
        assertThat(visitor.get("/api/expenses?year=2025").status()).isEqualTo(401);
        assertThat(visitor.get("/api/years/2025").status()).isEqualTo(401);
        assertThat(visitor.get("/api/categories").status()).isEqualTo(401);
        assertThat(visitor.get("/api/years").status()).isEqualTo(401);
        assertThat(visitor.addExpense("Tea", "GROCERIES", "20", "2025-01-01").status()).isEqualTo(401);
        assertThat(visitor.get("/api/income?year=2025").status()).isEqualTo(401);
        assertThat(visitor.addIncome("Salary", "50000", "2025-01-01").status()).isEqualTo(401);
    }

    @Test
    void signUpLogInAndLogOut() {
        Browser browser = new Browser();
        String email = newEmail();

        assertThat(browser.register("Asha", email, PASSWORD).status()).isEqualTo(201);
        assertThat(browser.login(email, "wrong-password").status()).isEqualTo(401);
        assertThat(browser.login("nobody@example.com", PASSWORD).status()).isEqualTo(401);

        assertThat(browser.login(email.toUpperCase(), PASSWORD).status()).isEqualTo(204);
        Response me = browser.get("/api/auth/me");
        assertThat(me.status()).isEqualTo(200);
        assertThat(me.body().get("name").asString()).isEqualTo("Asha");
        assertThat(me.body().has("passwordHash")).isFalse();

        assertThat(browser.send("POST", "/api/auth/logout", null).status()).isEqualTo(204);
        assertThat(browser.get("/api/auth/me").body().isNull()).isTrue();
        assertThat(browser.get("/api/years").status()).isEqualTo(401);
        assertThat(browser.login(email, PASSWORD).status()).isEqualTo(204); // and back in again
    }

    @Test
    void sessionCookieIsHiddenFromScriptsAndChangesAtLogin() {
        Browser browser = loggedInBrowser();

        HttpCookie session = browser.cookie("EXPENSE_SESSION");
        assertThat(session.isHttpOnly()).isTrue();

        browser.login(browser.email, PASSWORD);
        assertThat(browser.cookie("EXPENSE_SESSION").getValue()).isNotEqualTo(session.getValue());
    }

    @Test
    void signUpRejectsBadDetails() {
        Browser browser = new Browser();
        String email = newEmail();
        browser.register("Asha", email, PASSWORD);

        Response duplicate = browser.register("Someone else", " " + email.toUpperCase(), PASSWORD);
        assertThat(duplicate.status()).isIn(400, 409);
        assertThat(duplicate.fieldError("email")).isNotBlank();

        Response duplicateOtherCase = browser.register("Someone else", email.toUpperCase(), PASSWORD);
        assertThat(duplicateOtherCase.status()).isEqualTo(409);
        assertThat(duplicateOtherCase.fieldError("email")).isEqualTo("This email already has an account");

        Response blank = browser.register(" ", "not-an-email", "short");
        assertThat(blank.status()).isEqualTo(400);
        assertThat(blank.fieldError("name")).isEqualTo("Enter your name");
        assertThat(blank.fieldError("email")).isEqualTo("Enter a valid email address");
        assertThat(blank.fieldError("password")).isEqualTo("Use at least 8 characters");

        // 30 characters, but 90 bytes: more than BCrypt can hash
        Response tooLong = browser.register("Asha", newEmail(), "₹".repeat(30));
        assertThat(tooLong.status()).isEqualTo(400);
        assertThat(tooLong.fieldError("password")).isNotBlank();
    }

    @Test
    void changesWithoutTheCsrfHeaderAreRefused() {
        Browser browser = loggedInBrowser();
        browser.sendCsrfHeader = false;

        assertThat(browser.addExpense("Tea", "GROCERIES", "20", "2025-01-01").status()).isEqualTo(403);
        assertThat(browser.get("/api/expenses?year=2025").body()).isEmpty();
    }

    @Test
    void addEditAndDeleteAnExpense() {
        Browser browser = loggedInBrowser();

        Response created = browser.addExpense("  Weekly groceries ", "GROCERIES", "1240.50", "2025-06-14");
        assertThat(created.status()).isEqualTo(201);
        assertThat(created.body().get("description").asString()).isEqualTo("Weekly groceries");
        String path = "/api/expenses/" + created.body().get("id").asLong();

        Response updated = browser.send("PUT", path, expense("Party supplies", "OTHER", "1300", "2024-12-31"));
        assertThat(updated.status()).isEqualTo(200);
        assertThat(browser.get("/api/expenses?year=2025").body()).isEmpty();
        JsonNode moved = browser.get("/api/expenses?year=2024").body().get(0);
        assertThat(moved.get("description").asString()).isEqualTo("Party supplies");
        assertThat(moved.get("category").asString()).isEqualTo("OTHER");
        assertThat(moved.get("amount").decimalValue()).isEqualByComparingTo("1300");
        assertThat(moved.get("spentOn").asString()).isEqualTo("2024-12-31");

        assertThat(browser.send("DELETE", path, null).status()).isEqualTo(204);
        assertThat(browser.get("/api/expenses?year=2024").body()).isEmpty();
        assertThat(browser.send("DELETE", path, null).status()).isEqualTo(404);
    }

    @Test
    void rejectsInvalidExpenses() {
        Browser browser = loggedInBrowser();

        Response empty = browser.send("POST", "/api/expenses", Map.of());
        assertThat(empty.status()).isEqualTo(400);
        assertThat(empty.fieldError("description")).isEqualTo("Enter a description");
        assertThat(empty.fieldError("category")).isEqualTo("Choose a category");
        assertThat(empty.fieldError("amount")).isEqualTo("Enter an amount");
        assertThat(empty.fieldError("spentOn")).isEqualTo("Choose a date");

        assertThat(browser.addExpense("Tea", "GROCERIES", "0", "2025-01-01").fieldError("amount")).isNotBlank();
        assertThat(browser.addExpense("Tea", "GROCERIES", "-5", "2025-01-01").fieldError("amount")).isNotBlank();
        assertThat(browser.addExpense("Tea", "GROCERIES", "1.005", "2025-01-01").fieldError("amount")).isNotBlank();
        assertThat(browser.addExpense("Tea", "GROCERIES", "20", "0206-01-01").fieldError("spentOn")).isNotBlank();
        assertThat(browser.addExpense("Tea", "NOT_A_CATEGORY", "20", "2025-01-01").status()).isEqualTo(400);
        assertThat(browser.get("/api/years/99999").status()).isEqualTo(400);
        assertThat(browser.get("/api/years").body()).isEmpty();
    }

    @Test
    void peopleCannotSeeOrChangeEachOthersExpenses() {
        Browser asha = loggedInBrowser();
        Browser ravi = loggedInBrowser();
        long id = asha.addExpense("House rent", "HOUSING", "18000", "2025-04-01").body().get("id").asLong();

        assertThat(ravi.get("/api/expenses?year=2025").body()).isEmpty();
        assertThat(ravi.get("/api/years").body()).isEmpty();
        assertThat(ravi.get("/api/years/2025").body().get("total").decimalValue()).isEqualByComparingTo("0");
        assertThat(ravi.send("PUT", "/api/expenses/" + id, expense("Mine now", "OTHER", "1", "2025-04-01")).status()).isEqualTo(404);
        assertThat(ravi.send("DELETE", "/api/expenses/" + id, null).status()).isEqualTo(404);

        assertThat(asha.get("/api/expenses?year=2025").body().get(0).get("description").asString()).isEqualTo("House rent");
    }

    @Test
    void addEditAndDeleteIncome() {
        Browser browser = loggedInBrowser();

        Response created = browser.addIncome("  Salary ", "54000.50", "2025-06-01");
        assertThat(created.status()).isEqualTo(201);
        assertThat(created.body().get("description").asString()).isEqualTo("Salary");
        String path = "/api/income/" + created.body().get("id").asLong();

        Response updated = browser.send("PUT", path, income("Bonus", "60000", "2024-12-31"));
        assertThat(updated.status()).isEqualTo(200);
        assertThat(browser.get("/api/income?year=2025").body()).isEmpty();
        JsonNode moved = browser.get("/api/income?year=2024").body().get(0);
        assertThat(moved.get("description").asString()).isEqualTo("Bonus");
        assertThat(moved.get("amount").decimalValue()).isEqualByComparingTo("60000");
        assertThat(moved.get("receivedOn").asString()).isEqualTo("2024-12-31");

        assertThat(browser.send("DELETE", path, null).status()).isEqualTo(204);
        assertThat(browser.get("/api/income?year=2024").body()).isEmpty();
        assertThat(browser.send("DELETE", path, null).status()).isEqualTo(404);
    }

    @Test
    void rejectsInvalidIncome() {
        Browser browser = loggedInBrowser();

        Response empty = browser.send("POST", "/api/income", Map.of());
        assertThat(empty.status()).isEqualTo(400);
        assertThat(empty.fieldError("description")).isEqualTo("Enter a description");
        assertThat(empty.fieldError("amount")).isEqualTo("Enter an amount");
        assertThat(empty.fieldError("receivedOn")).isEqualTo("Choose a date");

        assertThat(browser.addIncome("Salary", "0", "2025-01-01").fieldError("amount")).isNotBlank();
        assertThat(browser.addIncome("Salary", "1.005", "2025-01-01").fieldError("amount")).isNotBlank();
        assertThat(browser.addIncome("Salary", "20", "0206-01-01").fieldError("receivedOn")).isNotBlank();
        assertThat(browser.get("/api/years").body()).isEmpty();
    }

    @Test
    void peopleCannotSeeOrChangeEachOthersIncome() {
        Browser asha = loggedInBrowser();
        Browser ravi = loggedInBrowser();
        long id = asha.addIncome("Salary", "54000", "2025-04-01").body().get("id").asLong();

        assertThat(ravi.get("/api/income?year=2025").body()).isEmpty();
        assertThat(ravi.get("/api/years").body()).isEmpty();
        assertThat(openingBalance(ravi, 2026)).isEqualByComparingTo("0");
        assertThat(ravi.send("PUT", "/api/income/" + id, income("Mine now", "1", "2025-04-01")).status()).isEqualTo(404);
        assertThat(ravi.send("DELETE", "/api/income/" + id, null).status()).isEqualTo(404);

        assertThat(asha.get("/api/income?year=2025").body().get(0).get("description").asString()).isEqualTo("Salary");
    }

    @Test
    void entriesAreListedInLedgerOrder() {
        Browser browser = loggedInBrowser();
        browser.addExpense("Third", "OTHER", "3", "2025-05-02");
        browser.addExpense("First", "OTHER", "1", "2025-01-31");
        browser.addExpense("Fourth, same day", "OTHER", "4", "2025-05-02");
        browser.addExpense("Second", "OTHER", "2", "2025-02-01");
        browser.addIncome("Later", "20", "2025-12-31");
        browser.addIncome("Earlier", "10", "2025-01-01");

        assertThat(browser.get("/api/expenses?year=2025").body().valueStream().map(e -> e.get("description").asString()))
            .containsExactly("First", "Second", "Third", "Fourth, same day");
        assertThat(browser.get("/api/income?year=2025").body().valueStream().map(i -> i.get("description").asString()))
            .containsExactly("Earlier", "Later");
    }

    @Test
    void eachYearOpensWithWhatEarlierYearsLeftOver() {
        Browser browser = loggedInBrowser();
        browser.addIncome("Savings", "1000", "2023-12-31");
        browser.addExpense("Tea", "GROCERIES", "100.25", "2024-01-01");
        browser.addExpense("House rent", "HOUSING", "2000", "2024-12-31");
        browser.addIncome("Salary", "5000", "2025-01-01");

        assertThat(openingBalance(browser, 2000)).isEqualByComparingTo("0");
        assertThat(openingBalance(browser, 2023)).isEqualByComparingTo("0");
        assertThat(openingBalance(browser, 2024)).isEqualByComparingTo("1000");
        assertThat(openingBalance(browser, 2025)).isEqualByComparingTo("-1100.25"); // spent more than came in
        assertThat(openingBalance(browser, 2026)).isEqualByComparingTo("3899.75");

        JsonNode years = browser.get("/api/years").body(); // years with only income are listed too
        assertThat(years.valueStream().map(y -> y.get("year").asInt())).containsExactly(2023, 2024, 2025);
        assertThat(years.get(0).get("total").decimalValue()).isEqualByComparingTo("0");
        assertThat(years.get(1).get("total").decimalValue()).isEqualByComparingTo("2100.25");
        assertThat(browser.get("/api/years/2025").body().get("total").decimalValue()).isEqualByComparingTo("0");
    }

    @Test
    void yearSummaryAddsUpOnlyThatYear() {
        Browser browser = loggedInBrowser();
        browser.addExpense("Last day of 2023", "OTHER", "1000", "2023-12-31");
        browser.addExpense("First day of 2024", "HOUSING", "500.25", "2024-01-01");
        browser.addExpense("Leap day", "GROCERIES", "100", "2024-02-29");
        browser.addExpense("More groceries", "GROCERIES", "50.50", "2024-02-10");
        browser.addExpense("Last day of 2024", "TRAVEL", "70", "2024-12-31");
        browser.addExpense("First day of 2025", "OTHER", "9999", "2025-01-01");

        JsonNode summary = browser.get("/api/years/2024").body();

        assertThat(summary.get("total").decimalValue()).isEqualByComparingTo("720.75");
        assertThat(summary.get("count").asLong()).isEqualTo(4);
        assertThat(summary.get("previousTotal").decimalValue()).isEqualByComparingTo("1000");
        assertThat(summary.get("months")).hasSize(12);
        assertThat(summary.get("months").get(0).decimalValue()).isEqualByComparingTo("500.25");
        assertThat(summary.get("months").get(1).decimalValue()).isEqualByComparingTo("150.50");
        assertThat(summary.get("months").get(2).decimalValue()).isEqualByComparingTo("0");
        assertThat(summary.get("months").get(11).decimalValue()).isEqualByComparingTo("70");
        assertThat(summary.get("categories").valueStream().map(c -> c.get("category").asString()))
            .containsExactly("HOUSING", "GROCERIES", "TRAVEL");

        assertThat(browser.get("/api/years").body().valueStream().map(y -> y.get("year").asInt()))
            .containsExactly(2023, 2024, 2025);
    }

    @Test
    void currentYearIsComparedWithTheSamePartOfLastYear() {
        Browser browser = loggedInBrowser();
        browser.addExpense("On this date last year", "OTHER", "100", "2025-03-10");
        browser.addExpense("Later last year", "OTHER", "4000", "2025-03-11");
        browser.addExpense("This year", "OTHER", "150", "2026-03-01");

        assertThat(browser.get("/api/years/2026").body().get("previousTotal").decimalValue()).isEqualByComparingTo("100");
    }

    private Browser loggedInBrowser() {
        Browser browser = new Browser();
        browser.email = newEmail();
        browser.register("Test user", browser.email, PASSWORD);
        assertThat(browser.login(browser.email, PASSWORD).status()).isEqualTo(204);
        return browser;
    }

    private static String newEmail() {
        return "user-" + UUID.randomUUID() + "@example.com";
    }

    private static BigDecimal openingBalance(Browser browser, int year) {
        return browser.get("/api/years/" + year).body().get("openingBalance").decimalValue();
    }

    private static Map<String, String> income(String description, String amount, String receivedOn) {
        return Map.of("description", description, "amount", amount, "receivedOn", receivedOn);
    }

    private static Map<String, String> expense(String description, String category, String amount, String spentOn) {
        return Map.of("description", description, "category", category, "amount", amount, "spentOn", spentOn);
    }

    private record Response(int status, JsonNode body) {

        String fieldError(String field) {
            return body.path("errors").path(field).asString("");
        }
    }

    /** Keeps cookies and sends the CSRF header, like frontend/src/api.js in a real browser. */
    private class Browser {

        private final CookieManager cookies = new CookieManager();
        private final HttpClient http = HttpClient.newBuilder().cookieHandler(cookies).build();
        private boolean sendCsrfHeader = true;
        private String email;

        Browser() {
            get("/api/auth/me"); // the first request hands out the CSRF cookie
        }

        Response get(String path) {
            return exchange(request(path).GET());
        }

        Response send(String method, String path, Object body) {
            HttpRequest.Builder request = request(path).header("Content-Type", "application/json");
            return exchange(request.method(method,
                body == null ? BodyPublishers.noBody() : BodyPublishers.ofString(json.writeValueAsString(body))));
        }

        Response register(String name, String email, String password) {
            return send("POST", "/api/auth/register", Map.of("name", name, "email", email, "password", password));
        }

        Response login(String email, String password) {
            String form = "email=" + URLEncoder.encode(email, StandardCharsets.UTF_8)
                + "&password=" + URLEncoder.encode(password, StandardCharsets.UTF_8);
            return exchange(request("/api/auth/login")
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString(form)));
        }

        Response addExpense(String description, String category, String amount, String spentOn) {
            return send("POST", "/api/expenses", expense(description, category, amount, spentOn));
        }

        Response addIncome(String description, String amount, String receivedOn) {
            return send("POST", "/api/income", income(description, amount, receivedOn));
        }

        HttpCookie cookie(String name) {
            return cookies.getCookieStore().getCookies().stream()
                .filter(cookie -> cookie.getName().equals(name)).findFirst().orElse(null);
        }

        private HttpRequest.Builder request(String path) {
            HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
            HttpCookie csrf = cookie("XSRF-TOKEN");
            if (sendCsrfHeader && csrf != null) {
                request.header("X-XSRF-TOKEN", csrf.getValue());
            }
            return request;
        }

        private Response exchange(HttpRequest.Builder request) {
            try {
                HttpResponse<String> response = http.send(request.build(), BodyHandlers.ofString());
                return new Response(response.statusCode(), json.readTree(response.body().isEmpty() ? "null" : response.body()));
            }
            catch (java.io.IOException e) {
                throw new java.io.UncheckedIOException(e);
            }
            catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(e);
            }
        }
    }
}
