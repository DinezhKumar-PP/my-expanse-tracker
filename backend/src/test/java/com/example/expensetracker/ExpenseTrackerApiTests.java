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
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.example.expensetracker.expense.ExpenseRepository;
import com.example.expensetracker.income.IncomeRepository;
import com.example.expensetracker.portfolio.PortfolioTargetService;
import com.example.expensetracker.user.UserAccountRepository;
import com.example.expensetracker.user.UserService;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.transaction.support.TransactionTemplate;

/** Runs the whole API over real HTTP, with cookies, the way the frontend uses it. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class ExpenseTrackerApiTests {

    private static final String PASSWORD = "correct-horse";
    private static final PretendBrokers BROKERS = new PretendBrokers();

    @LocalServerPort
    int port;

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    ApplicationContext context;

    /** "Today" is 10 March 2026 in every test. */
    @TestBean
    Clock clock;

    private static Instant now;

    static Clock clock() {
        return new Clock() {
            @Override
            public ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(ZoneId zone) {
                throw new UnsupportedOperationException();
            }

            @Override
            public Instant instant() {
                return now;
            }
        };
    }

    @DynamicPropertySource
    static void addresses(DynamicPropertyRegistry settings) {
        for (String broker : List.of("groww", "indmoney", "dhan")) {
            settings.add("app.brokers." + broker, () -> BROKERS.address() + "/" + broker);
        }
        settings.add("app.demo.email", () -> "demo@example.com");
    }

    @BeforeEach
    void openTheMarket() {
        now = Instant.parse("2026-03-10T06:00:00Z");
        BROKERS.priceOfReliance = "1400.50";
    }

    @AfterAll
    static void stopTheBrokers() {
        BROKERS.stop();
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
        assertThat(visitor.get("/api/targets").status()).isEqualTo(401);
        assertThat(visitor.get("/api/brokers").status()).isEqualTo(401);
        assertThat(visitor.connect("GROWW", BROKERS.newToken()).status()).isEqualTo(401);
        assertThat(visitor.changePassword(PASSWORD, "battery-staple").status()).isEqualTo(401);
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
        assertThat(me.body().get("email").asString()).isEqualTo(email);
        assertThat(me.body().has("passwordHash")).isFalse();

        assertThat(browser.send("POST", "/api/auth/logout", null).status()).isEqualTo(204);
        assertThat(browser.get("/api/auth/me").body().isNull()).isTrue();
        assertThat(browser.get("/api/years").status()).isEqualTo(401);
        assertThat(browser.login(email, PASSWORD).status()).isEqualTo(204); // and back in again
    }

    @Test
    void aUsernameIsUniqueAndLogsInToo() {
        Browser browser = new Browser();
        String email = newEmail();
        Response profile = browser.register("Asha", " Asha.V_7 ", email, PASSWORD);
        assertThat(profile.status()).isEqualTo(201);
        assertThat(profile.body().get("username").asString()).isEqualTo("asha.v_7");

        assertThat(browser.login("asha.v_7", "wrong-password").status()).isEqualTo(401);
        assertThat(browser.login("asha.v", PASSWORD).status()).isEqualTo(401);
        assertThat(browser.login(" ASHA.v_7", PASSWORD).status()).isEqualTo(204);
        assertThat(browser.get("/api/auth/me").body()).isEqualTo(profile.body());
        assertThat(browser.login(email, PASSWORD).status()).isEqualTo(204);

        Response taken = browser.register("Someone else", "ASHA.V_7", newEmail(), PASSWORD);
        assertThat(taken.status()).isEqualTo(409);
        assertThat(taken.fieldError("username")).isEqualTo("This username is taken");

        Map.of(
            "", "Use at least 3 characters",
            "ab", "Use at least 3 characters",
            "a".repeat(31), "Use 30 characters or fewer",
            "asha verma", "Use only letters, numbers, dots, dashes and underscores",
            "somebody@example.com", "Use only letters, numbers, dots, dashes and underscores"
        ).forEach((username, message) -> {
            Response refused = browser.register("Someone else", username, newEmail(), PASSWORD);
            assertThat(refused.status()).as(username).isEqualTo(400);
            assertThat(refused.fieldError("username")).isEqualTo(message);
        });
        Response none = browser.send("POST", "/api/auth/register", Map.of("name", "Asha", "email", newEmail(), "password", PASSWORD));
        assertThat(none.fieldError("username")).isEqualTo("Choose a username");
    }

    @Test
    void onlyOneGetsAUsernameThatManyWantAtTheSameMoment() throws InterruptedException {
        try (ExecutorService people = Executors.newFixedThreadPool(6)) {
            Callable<Response> signUp = () -> new Browser().register("Asha", "wanted-by-many", newEmail(), PASSWORD);
            List<Response> answers = people.invokeAll(Collections.nCopies(6, signUp)).stream().map(Future::resultNow).toList();
            assertThat(answers).extracting(Response::status).containsOnlyOnce(201).containsOnly(201, 409);
            assertThat(answers).filteredOn(answer -> answer.status() == 409)
                .allMatch(answer -> answer.fieldError("username").equals("This username is taken"));
        }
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
    void guessingAPasswordClosesTheLoginForAWhile() {
        String email = newEmail();
        Browser stranger = new Browser();
        stranger.register("Asha", "often.guessed", email, PASSWORD);
        stranger.fromOutside = true;
        for (int guess = 1; guess <= 10; guess++) { // it does not help to take turns
            assertThat(stranger.login(guess % 2 == 0 ? email : "often.guessed", "guess-number-" + guess).status()).isEqualTo(401);
        }
        assertThat(stranger.login("often.guessed", PASSWORD).status()).isEqualTo(403);
        Response closed = stranger.login(" " + email.toUpperCase(Locale.ROOT), PASSWORD); // now even the right one is refused
        assertThat(closed.status()).isEqualTo(403);
        assertThat(closed.fieldError("form")).isEqualTo("Too many wrong passwords. Wait 15 minutes, then try again");
        assertThat(stranger.get("/api/years").status()).isEqualTo(401);
        assertThat(new Browser().login(email, PASSWORD).status()).isEqualTo(204); // on this PC it stays open

        now = now.plus(Duration.ofMinutes(15));
        assertThat(stranger.login(email, "one-more-guess").status()).isEqualTo(401);
        assertThat(stranger.login(email, PASSWORD).status()).isEqualTo(204);
    }

    @Test
    void visitorsOnlyLookAtTheDemoAccount() {
        Browser demo = new Browser();
        demo.register("Demo User", "demo", "demo@example.com", PASSWORD);
        demo.login("demo@example.com", PASSWORD);
        String rent = "/api/expenses/" + demo.addExpense("Rent", "HOUSING", "18500", "2026-12-01").body().get("id").asLong();
        JsonNode year = demo.get("/api/years/2026").body();
        assertThat(demo.get("/api/auth/me").body().get("lookOnly").asBoolean()).isFalse();
        assertThat(demo.get("/api/brokers").status()).isEqualTo(200);

        demo.fromOutside = true;
        for (String login : List.of(" Demo@Example.com", "Demo")) {
            assertThat(demo.login(login, PASSWORD).status()).isEqualTo(204);
            assertThat(demo.get("/api/auth/me").body().get("lookOnly").asBoolean()).isTrue();
        }
        for (String open : List.of("/api/categories", "/api/years", "/api/expenses?year=2026", "/api/income?year=2026", "/api/targets")) {
            assertThat(demo.get(open).status()).as(open).isEqualTo(200);
        }
        for (Response refused : List.of(
                demo.addExpense("Tea", "EATING_OUT", "20", "2026-12-02"),
                demo.addIncome("Salary", "100", "2026-12-02"),
                demo.send("PUT", rent, expense("Tea", "EATING_OUT", "20", "2026-12-02")),
                demo.send("DELETE", rent, null),
                demo.setTarget(2030, "1000000"),
                demo.send("DELETE", "/api/targets/2026", null),
                demo.changePassword(PASSWORD, "another " + PASSWORD),
                demo.get("/api/brokers"),
                demo.get("/api/%62rokers"),
                demo.connect("DHAN", "a token"))) {
            assertThat(refused.status()).isEqualTo(403);
            assertThat(refused.fieldError("form")).startsWith("This demo is only to look at.");
        }
        assertThat(demo.get("/api/years/2026").body()).isEqualTo(year);
        assertThat(demo.send("POST", "/api/auth/logout", null).status()).isEqualTo(204);

        Browser visitor = new Browser();
        visitor.fromOutside = true;
        String email = newEmail();
        visitor.register("Asha", email, PASSWORD);
        visitor.login(email, PASSWORD);
        assertThat(visitor.get("/api/auth/me").body().get("lookOnly").asBoolean()).isFalse();
        assertThat(visitor.addExpense("Tea", "EATING_OUT", "20", "2026-12-02").status()).isEqualTo(201);
        assertThat(visitor.get("/api/brokers").status()).isEqualTo(200);
    }

    @Test
    void cookiesOfAnHttpsAddressStayOnHttps() throws Exception {
        HttpRequest throughATunnel = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/auth/me"))
            .header("X-Forwarded-Proto", "https").build();
        assertThat(HttpClient.newHttpClient().send(throughATunnel, BodyHandlers.discarding()).headers().allValues("Set-Cookie"))
            .isNotEmpty().allMatch(cookie -> cookie.contains("Secure"));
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
    void aNewPasswordNeedsTheCurrentOne() {
        Browser browser = loggedInBrowser();

        Response wrong = browser.changePassword("not-my-password", "battery-staple");
        assertThat(wrong.status()).isEqualTo(400);
        assertThat(wrong.fieldError("currentPassword")).isEqualTo("That isn’t your current password");
        assertThat(browser.changePassword("", "battery-staple").fieldError("currentPassword")).isNotBlank();
        assertThat(browser.changePassword(PASSWORD, "short").fieldError("newPassword")).isEqualTo("Use at least 8 characters");
        assertThat(browser.changePassword(PASSWORD, "₹".repeat(30)).fieldError("newPassword")).isNotBlank();
        assertThat(browser.changePassword(PASSWORD, PASSWORD).fieldError("newPassword")).isNotBlank();

        assertThat(browser.login(browser.email, PASSWORD).status()).isEqualTo(204); // nothing has changed
    }

    @Test
    void changingThePasswordLogsOutEveryOtherBrowser() {
        Browser browser = loggedInBrowser();
        Browser phone = new Browser();
        phone.login(browser.email, PASSWORD);
        Browser someoneElse = loggedInBrowser();
        String session = browser.cookie("EXPENSE_SESSION").getValue();

        assertThat(browser.changePassword(PASSWORD, "battery-staple").status()).isEqualTo(204);

        assertThat(browser.get("/api/years").status()).isEqualTo(200);
        assertThat(browser.cookie("EXPENSE_SESSION").getValue()).isNotEqualTo(session);
        assertThat(phone.get("/api/years").status()).isEqualTo(401);
        assertThat(someoneElse.get("/api/years").status()).isEqualTo(200);

        assertThat(phone.login(browser.email, PASSWORD).status()).isEqualTo(401);
        assertThat(phone.login(browser.email, "battery-staple").status()).isEqualTo(204);
    }

    @Test
    void aTokenIsEnoughToReadTheMoneyAtABroker() {
        Browser browser = loggedInBrowser();
        JsonNode atFirst = browser.get("/api/brokers").body();
        assertThat(atFirst.valueStream().map(broker -> broker.get("label").asString()))
            .containsExactly("Groww", "INDmoney", "Dhan");
        assertThat(atFirst.valueStream().map(broker -> broker.get("connected").asBoolean())).containsOnly(false);
        assertThat(atFirst.get(0).get("shares").isNull()).isTrue();

        JsonNode groww = browser.connect("GROWW", BROKERS.newToken()).body();
        assertThat(groww.get("connected").asBoolean()).isTrue();
        assertThat(groww.get("readAt").asString()).isEqualTo("2026-03-10T06:00:00Z");
        assertMoney(groww, "14605.00", "1500.25"); // 10 x 1400.50 + 5 x 100 + 2 x 50, which was paid for the unpriced ones
        assertMoney(browser.connect("INDMONEY", BROKERS.newToken()).body(), "5223.00", "2983.47");
        assertMoney(browser.connect("DHAN", BROKERS.newToken()).body(), "2901.50", "24287.03");

        JsonNode saved = browser.get("/api/brokers").body();
        assertThat(saved.get(0)).isEqualTo(groww);
        assertThat(saved.valueStream().map(broker -> broker.get("connected").asBoolean())).containsOnly(true);

        // It is neither income nor spending, and nothing but reading was asked of the brokers.
        assertThat(browser.get("/api/years").body()).isEmpty();
        assertThat(openingBalance(browser, 2027)).isEqualByComparingTo("0");
        assertThat(BROKERS.methods).containsOnly("GET");
    }

    @Test
    void aTokenHasToWorkToBeKept() {
        Browser browser = loggedInBrowser();
        String token = BROKERS.newToken();

        Response refused = browser.connect("GROWW", "not-a-token");
        assertThat(refused.status()).isEqualTo(400);
        assertThat(refused.fieldError("token")).isEqualTo("Groww didn’t accept this token. Make a new one there");
        assertThat(browser.connect("GROWW", " ").fieldError("token")).isEqualTo("Paste the token here");
        assertThat(browser.connect("GROWW", token + "\n" + token).fieldError("token")).startsWith("That doesn’t look like a token");
        assertThat(browser.connect("GROWW", "x".repeat(4001)).fieldError("token")).isEqualTo("That is too long to be a token");
        assertThat(browser.connect("SOMEWHERE_ELSE", token).status()).isEqualTo(400);

        BROKERS.down = true;
        Response unanswered = browser.connect("DHAN", token);
        BROKERS.down = false;
        assertThat(unanswered.status()).isEqualTo(502);
        assertThat(unanswered.fieldError("token")).isEqualTo("Dhan isn’t answering. Try again in a moment");

        assertThat(browser.get("/api/brokers").body().valueStream().map(broker -> broker.get("connected").asBoolean()))
            .containsOnly(false);
        assertThat(browser.connect("DHAN", "  Bearer " + token + "\n").status()).isEqualTo(200); // copied along with it
    }

    @Test
    void amountsStayWhenATokenStopsWorking() {
        Browser browser = loggedInBrowser();
        String token = BROKERS.newToken();
        browser.connect("DHAN", token);

        BROKERS.priceOfReliance = "1500";
        assertMoney(browser.send("POST", "/api/brokers/DHAN/read", null).body(), "3100.50", "24287.03");

        BROKERS.priceOfReliance = "1600";
        BROKERS.down = true;
        assertThat(browser.send("POST", "/api/brokers/DHAN/read", null).status()).isEqualTo(502);
        BROKERS.down = false;
        assertThat(browser.get("/api/brokers").body().get(2).get("connected").asBoolean()).isTrue(); // it may work again

        BROKERS.noSharesAtDhan = true;
        assertMoney(browser.send("POST", "/api/brokers/DHAN/read", null).body(), "0", "24287.03");
        BROKERS.noSharesAtDhan = false;
        browser.send("POST", "/api/brokers/DHAN/read", null);

        BROKERS.revoke(token);
        JsonNode expired = browser.send("POST", "/api/brokers/DHAN/read", null).body();
        assertThat(expired.get("connected").asBoolean()).isFalse();
        assertMoney(expired, "3300.50", "24287.03");
        assertThat(browser.get("/api/brokers").body().get(2)).isEqualTo(expired);
        assertThat(browser.send("POST", "/api/brokers/DHAN/read", null).body()).isEqualTo(expired);
        assertThat(browser.connect("DHAN", BROKERS.newToken()).body().get("connected").asBoolean()).isTrue();
    }

    @Test
    void tokensAreEncryptedAndNeverSentBack() {
        Browser browser = loggedInBrowser();
        String token = BROKERS.newToken();

        assertThat(browser.connect("INDMONEY", token).body().toString()).doesNotContain(token);
        assertThat(browser.get("/api/brokers").body().toString()).doesNotContain(token);
        assertThat(jdbc.queryForList("SELECT locked_token FROM broker_accounts WHERE locked_token IS NOT NULL", String.class))
            .isNotEmpty().allSatisfy(locked -> assertThat(locked).matches("[0-9a-f]+"));
    }

    @Test
    void peopleCannotSeeOrChangeEachOthersBrokers() {
        Browser asha = loggedInBrowser();
        Browser ravi = loggedInBrowser();
        asha.connect("GROWW", BROKERS.newToken());

        assertThat(ravi.get("/api/brokers").body().get(0).get("shares").isNull()).isTrue();
        assertThat(ravi.send("POST", "/api/brokers/GROWW/read", null).body().get("shares").isNull()).isTrue();
        assertThat(ravi.send("DELETE", "/api/brokers/GROWW", null).status()).isEqualTo(200); // there was nothing of theirs

        assertThat(asha.get("/api/brokers").body().get(0).get("connected").asBoolean()).isTrue();
        JsonNode removed = asha.send("DELETE", "/api/brokers/GROWW", null).body();
        assertThat(removed.get("shares").isNull()).isTrue();
        assertThat(asha.get("/api/brokers").body().get(0)).isEqualTo(removed);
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
        assertThat(empty.fieldError("description")).isEmpty(); // it depends on the category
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
    void aCategoryThatSaysEnoughNeedsNoDescription() {
        Browser browser = loggedInBrowser();
        JsonNode categories = browser.get("/api/categories").body();
        assertThat(categories).hasSize(11);
        for (JsonNode option : categories) {
            String category = option.get("code").asString();
            Response blank = browser.addExpense("  ", category, "58000", "2025-06-14");
            Response none = browser.send("POST", "/api/expenses", Map.of("category", category, "amount", "20", "spentOn", "2025-06-15"));
            if (category.equals("OTHER")) {
                assertThat(List.of(blank, none)).allMatch(answer -> answer.status() == 400
                    && answer.fieldError("description").equals("Enter a description"));
            }
            else {
                assertThat(List.of(blank, none)).as(category).allMatch(answer -> answer.status() == 201
                    && answer.body().get("description").asString().isEmpty());
            }
        }
        assertThat(browser.get("/api/expenses?year=2025").body()).hasSize(20);

        // the category is always needed, and the rest of the rules still count
        Response noCategory = browser.send("POST", "/api/expenses", Map.of("description", "Tea", "amount", "20", "spentOn", "2025-06-14"));
        assertThat(noCategory.status()).isEqualTo(400);
        assertThat(noCategory.fieldError("category")).isEqualTo("Choose a category");
        assertThat(browser.addExpense("a".repeat(141), "GROCERIES", "20", "2025-06-14").fieldError("description")).isEqualTo("Use 140 characters or fewer");
        Response allAtOnce = browser.addExpense("", "OTHER", "0", "2025-06-14");
        assertThat(allAtOnce.fieldError("description")).isEqualTo("Enter a description");
        assertThat(allAtOnce.fieldError("amount")).isEqualTo("Enter an amount above zero");
        for (String moved : List.of("SAVINGS", "SAVINGS_OUT")) { // there, nobody has picked a category
            assertThat(browser.addExpense("", moved, "20", "2025-06-14").fieldError("description")).isEqualTo("Enter a description");
        }

        // the same when an entry is changed
        String path = "/api/expenses/" + browser.addExpense("", "TRAVEL", "900", "2024-06-14").body().get("id").asLong();
        assertThat(browser.send("PUT", path, expense("", "OTHER", "900", "2024-06-14")).fieldError("description")).isEqualTo("Enter a description");
        assertThat(browser.send("PUT", path, expense("Gift", "OTHER", "900", "2024-06-14")).status()).isEqualTo(200);
        assertThat(browser.send("PUT", path, expense("", "HEALTH", "900", "2024-06-14")).body().get("description").asString()).isEmpty();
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
        assertThat(years.get(0).get("income").decimalValue()).isEqualByComparingTo("1000");
        assertThat(years.get(1).get("total").decimalValue()).isEqualByComparingTo("2100.25");
        assertThat(years.get(1).get("income").decimalValue()).isEqualByComparingTo("0");
        assertThat(years.get(1).get("months").valueStream().map(m -> m.decimalValue().doubleValue()))
            .containsExactly(100.25, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 2000.0);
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
    void moneyPutIntoSavingsIsMovedAndNotSpent() {
        Browser browser = loggedInBrowser();
        browser.addIncome("Salary", "1000", "2025-01-01");
        browser.addExpense("House rent", "HOUSING", "300", "2025-01-02");
        browser.addExpense("Index fund SIP", "SAVINGS", "200.50", "2025-01-03");
        browser.addExpense("Fixed deposit", "SAVINGS", "100", "2025-02-01");
        browser.addExpense("Sold some of the fund", "SAVINGS_OUT", "40", "2025-02-02");
        browser.addExpense("Index fund SIP", "SAVINGS", "50", "2026-01-03");

        JsonNode summary = browser.get("/api/years/2025").body();
        assertThat(summary.get("total").decimalValue()).isEqualByComparingTo("300");
        assertThat(summary.get("count").asLong()).isEqualTo(1);
        assertThat(summary.get("invested").decimalValue()).isEqualByComparingTo("260.50");
        assertThat(summary.get("months").get(0).decimalValue()).isEqualByComparingTo("300");
        assertThat(summary.get("months").get(1).decimalValue()).isEqualByComparingTo("0");
        assertThat(summary.get("categories").valueStream().map(c -> c.get("category").asString()))
            .containsExactly("HOUSING");

        // It is no longer cash, so the next year opens with both.
        JsonNode next = browser.get("/api/years/2026").body();
        assertThat(next.get("openingBalance").decimalValue()).isEqualByComparingTo("439.50");
        assertThat(next.get("openingInvested").decimalValue()).isEqualByComparingTo("260.50");
        assertThat(next.get("previousTotal").decimalValue()).isEqualByComparingTo("300");

        JsonNode years = browser.get("/api/years").body(); // years in which money was only moved are listed too
        assertThat(years.valueStream().map(y -> y.get("year").asInt())).containsExactly(2025, 2026);
        assertThat(years.get(0).get("total").decimalValue()).isEqualByComparingTo("300");
        assertThat(years.get(0).get("income").decimalValue()).isEqualByComparingTo("1000");
        assertThat(years.get(0).get("invested").decimalValue()).isEqualByComparingTo("260.50");
        assertThat(years.get(1).get("total").decimalValue()).isEqualByComparingTo("0");
        assertThat(years.get(1).get("invested").decimalValue()).isEqualByComparingTo("50");

        assertThat(browser.get("/api/categories").body().valueStream().map(c -> c.get("code").asString()))
            .contains("HOUSING", "OTHER").doesNotContain("SAVINGS", "SAVINGS_OUT");
    }

    @Test
    void oneTargetIsForThisYearAndOneForALaterYear() {
        Browser browser = loggedInBrowser();
        assertThat(targets(browser.get("/api/targets"))).isEmpty();

        assertThat(targets(browser.setTarget(2030, "1000000.50"))).containsExactly("2030: 1000000.50");
        assertThat(targets(browser.setTarget(2026, "400000"))).containsExactly("2026: 400000.00", "2030: 1000000.50");
        assertThat(targets(browser.setTarget(2026, "450000"))).containsExactly("2026: 450000.00", "2030: 1000000.50");
        assertThat(targets(browser.setTarget(2027, "600000"))).containsExactly("2026: 450000.00", "2027: 600000.00"); // it moved
        assertThat(targets(browser.get("/api/targets"))).containsExactly("2026: 450000.00", "2027: 600000.00");

        now = Instant.parse("2027-01-01T00:00:01Z"); // the later year begins
        assertThat(targets(browser.get("/api/targets"))).containsExactly("2027: 600000.00");
        assertThat(targets(browser.setTarget(2100, "9999999999.99"))).containsExactly("2027: 600000.00", "2100: 9999999999.99");
        assertThat(targets(browser.send("DELETE", "/api/targets/2027", null))).containsExactly("2100: 9999999999.99");
        assertThat(targets(browser.send("DELETE", "/api/targets/2027", null))).containsExactly("2100: 9999999999.99");
    }

    @Test
    void everyChangeOfATargetLeavesALineInTheHistory() {
        Browser browser = loggedInBrowser();
        assertThat(history(browser.get("/api/targets"))).isEmpty();

        now = Instant.parse("2026-03-10T10:15:00Z");
        assertThat(history(browser.setTarget(2026, "400000"))).containsExactly("2026-03-10T10:15:00Z ADDED - - 2026 400000.00");
        assertThat(jdbc.queryForObject("SELECT MAX(changed_at) FROM portfolio_target_audit WHERE new_amount = 400000", LocalDateTime.class))
            .isEqualTo(LocalDateTime.ofInstant(now, ZoneId.systemDefault())); // the database shows local time
        now = Instant.parse("2026-04-01T08:00:00Z");
        browser.setTarget(2026, "400000.00"); // saved without a change
        browser.setTarget(2026, "0"); // refused
        browser.setTarget(2025, "500000"); // refused
        browser.setTarget(2026, "450000.50");
        browser.setTarget(2030, "1000000");
        browser.setTarget(2027, "1000000"); // the later one moves
        browser.send("DELETE", "/api/targets/2027", null);
        browser.send("DELETE", "/api/targets/2027", null); // is not there any more
        assertThat(history(browser.get("/api/targets"))).containsExactly(
            "2026-04-01T08:00:00Z REMOVED 2027 1000000.00 - -",
            "2026-04-01T08:00:00Z CHANGED 2030 1000000.00 2027 1000000.00",
            "2026-04-01T08:00:00Z ADDED - - 2030 1000000.00",
            "2026-04-01T08:00:00Z CHANGED 2026 400000.00 2026 450000.50",
            "2026-03-10T10:15:00Z ADDED - - 2026 400000.00");

        now = Instant.parse("2027-01-01T00:00:01Z"); // the history stays when the year is over
        assertThat(targets(browser.get("/api/targets"))).isEmpty();
        assertThat(history(browser.get("/api/targets"))).hasSize(5);
        assertThat(history(loggedInBrowser().get("/api/targets"))).isEmpty(); // nobody else can see it
    }

    @Test
    void rejectsInvalidTargets() {
        Browser browser = loggedInBrowser();
        for (int year : List.of(2025, 2101)) {
            Response refused = browser.setTarget(year, "400000");
            assertThat(refused.status()).isEqualTo(400);
            assertThat(refused.fieldError("year")).isEqualTo("Choose a year from 2026 to 2100");
        }
        Map.of(
            "0", "Enter an amount above zero",
            "-5", "Enter an amount above zero",
            "10000000000", "Enter less than 1,000 crores",
            "1.005", "Use at most 2 decimal places"
        ).forEach((amount, message) -> {
            Response refused = browser.setTarget(2026, amount);
            assertThat(refused.status()).as(amount).isEqualTo(400);
            assertThat(refused.fieldError("amount")).as(amount).isEqualTo(message);
        });
        assertThat(browser.send("PUT", "/api/targets/2026", Map.of()).fieldError("amount")).isEqualTo("Enter an amount");
        assertThat(targets(browser.get("/api/targets"))).isEmpty();
    }

    @Test
    void peopleCannotSeeOrChangeEachOthersTargets() {
        Browser asha = loggedInBrowser();
        Browser ravi = loggedInBrowser();
        asha.setTarget(2026, "400000");

        assertThat(targets(ravi.get("/api/targets"))).isEmpty();
        assertThat(targets(ravi.send("DELETE", "/api/targets/2026", null))).isEmpty();
        assertThat(targets(ravi.setTarget(2026, "5"))).containsExactly("2026: 5.00");
        assertThat(targets(asha.get("/api/targets"))).containsExactly("2026: 400000.00");
    }

    @Test
    void currentYearIsComparedWithTheSamePartOfLastYear() {
        Browser browser = loggedInBrowser();
        browser.addExpense("On this date last year", "OTHER", "100", "2025-03-10");
        browser.addExpense("Later last year", "OTHER", "4000", "2025-03-11");
        browser.addExpense("This year", "OTHER", "150", "2026-03-01");

        assertThat(browser.get("/api/years/2026").body().get("previousTotal").decimalValue()).isEqualByComparingTo("100");
    }

    @Test
    void theDemoAccountGetsTheEntriesOfEachNewDay() {
        String daily = newEmail();
        String afterABreak = newEmail();
        now = Instant.parse("2026-12-26T06:00:00Z");
        for (String email : List.of(daily, afterABreak)) {
            demoData(email).fill();
            Browser visitor = new Browser();
            visitor.login(email, PASSWORD);
            visitor.addExpense("Flight, booked early", "TRAVEL", "5000", "2027-12-24"); // must not count as the latest day
            assertThat(targets(visitor.get("/api/targets"))).containsExactly("2026: 350000.00", "2030: 500000.00");
            assertThat(history(visitor.get("/api/targets"))).containsExactly(
                "2026-12-07T21:26:00Z CHANGED 2030 450000.00 2030 500000.00",
                "2026-11-13T13:31:00Z ADDED - - 2030 450000.00",
                "2026-07-09T09:47:00Z CHANGED 2026 300000.00 2026 350000.00",
                "2026-01-20T20:12:00Z ADDED - - 2026 300000.00");
        }

        DemoData demo = demoData(daily);
        for (LocalDate day = LocalDate.parse("2026-12-26"); day.isBefore(LocalDate.parse("2027-04-01")); day = day.plusDays(1)) {
            now = day.atTime(0, 0, 1).toInstant(ZoneOffset.UTC);
            if (day.getDayOfMonth() % 10 == 0) {
                demo = demoData(daily); // the app was started again
            }
            demo.fill();
            demo.fill();
        }
        demoData(afterABreak).fill();

        Browser browser = new Browser();
        browser.login(daily, PASSWORD);
        Browser other = new Browser();
        other.login(afterABreak, PASSWORD);
        assertThat(browser.get("/api/years").body().valueStream().map(y -> y.get("year").asInt())).containsExactly(2024, 2025, 2026, 2027);
        assertThat(entries(browser, 2026)).doesNotHaveDuplicates().isEqualTo(entries(other, 2026))
            .contains("2026-12-01 Salary 54000", "2026-12-31 Savings account interest 537");
        assertThat(entries(browser, 2027)).doesNotHaveDuplicates().isEqualTo(entries(other, 2027))
            .contains("2027-01-01 Salary 58000", "2027-01-01 House rent 19500", "2027-03-31 Savings account interest 412")
            .noneMatch(entry -> entry.startsWith("2027-04"));
        for (Browser visitor : List.of(browser, other)) {
            assertThat(targets(visitor.get("/api/targets"))).containsExactly("2027: 387500.00", "2030: 500000.00");
            assertThat(history(visitor.get("/api/targets"))).hasSize(5).first().asString().endsWith("ADDED - - 2027 387500.00");
        }
    }

    /** The class only runs in development. Every new one is like starting the app again. */
    private DemoData demoData(String email) {
        return new DemoData(context.getBean(UserService.class), context.getBean(UserAccountRepository.class),
            context.getBean(ExpenseRepository.class), context.getBean(IncomeRepository.class),
            context.getBean(PortfolioTargetService.class), context.getBean(TransactionTemplate.class), clock, email, PASSWORD);
    }

    /** What a year's ledger says, such as "2027-01-01 House rent 19500". */
    private static List<String> entries(Browser browser, int year) {
        return Stream.of("expenses", "income")
            .flatMap(kind -> browser.get("/api/" + kind + "?year=" + year).body().valueStream())
            .map(entry -> entry.path("spentOn").asString("") + entry.path("receivedOn").asString("") + " "
                + entry.get("description").asString() + " " + entry.get("amount").decimalValue().toBigInteger())
            .toList();
    }

    /** The targets in an answer, such as "2026: 400000.00". */
    private static List<String> targets(Response response) {
        assertThat(response.status()).isEqualTo(200);
        return response.body().get("targets").valueStream()
            .map(target -> target.get("year").asInt() + ": " + target.get("amount").decimalValue().setScale(2))
            .toList();
    }

    /** The history in an answer, the latest first: when, what, the old year and amount, the new year and amount. */
    private static List<String> history(Response response) {
        return response.body().get("targetHistory").valueStream()
            .map(line -> Stream.of(line.get("changedAt").asString(), line.get("status").asString(),
                    line.get("oldYear").asString("-"), inRupees(line.get("oldAmount")),
                    line.get("newYear").asString("-"), inRupees(line.get("newAmount")))
                .collect(Collectors.joining(" ")))
            .toList();
    }

    private static String inRupees(JsonNode amount) {
        return amount.isNull() ? "-" : amount.decimalValue().setScale(2).toPlainString();
    }

    private Browser loggedInBrowser() {
        Browser browser = new Browser();
        browser.email = newEmail();
        browser.register("Test user", browser.email, PASSWORD);
        assertThat(browser.login(browser.email, PASSWORD).status()).isEqualTo(204);
        return browser;
    }

    private static String newEmail() {
        return newUsername() + "@example.com";
    }

    private static String newUsername() {
        return "user-" + UUID.randomUUID().toString().substring(0, 18);
    }

    private static void assertMoney(JsonNode broker, String shares, String cash) {
        assertThat(broker.get("shares").decimalValue()).isEqualByComparingTo(shares);
        assertThat(broker.get("cash").decimalValue()).isEqualByComparingTo(cash);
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
        private boolean fromOutside;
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
            return register(name, newUsername(), email, password);
        }

        Response register(String name, String username, String email, String password) {
            return send("POST", "/api/auth/register", Map.of("name", name, "username", username, "email", email, "password", password));
        }

        Response login(String emailOrUsername, String password) {
            String form = "login=" + URLEncoder.encode(emailOrUsername, StandardCharsets.UTF_8)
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

        Response changePassword(String currentPassword, String newPassword) {
            return send("PUT", "/api/auth/password", Map.of("currentPassword", currentPassword, "newPassword", newPassword));
        }

        Response connect(String broker, String token) {
            return send("PUT", "/api/brokers/" + broker + "/token", Map.of("token", token));
        }

        Response setTarget(int year, String amount) {
            return send("PUT", "/api/targets/" + year, Map.of("amount", amount));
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
            if (fromOutside) {
                request.header("X-From-Outside", "yes");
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
