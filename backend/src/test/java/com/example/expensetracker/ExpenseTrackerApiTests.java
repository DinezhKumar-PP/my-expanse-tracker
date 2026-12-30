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
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HexFormat;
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
import com.example.expensetracker.expense.MonthlyExpenseService;
import com.example.expensetracker.income.IncomeRepository;
import com.example.expensetracker.ledger.OpeningBalances;
import com.example.expensetracker.portfolio.PortfolioTargetService;
import com.example.expensetracker.profile.ProfileService;
import com.example.expensetracker.reminder.PretendPushService;
import com.example.expensetracker.reminder.PretendPushService.Phone;
import com.example.expensetracker.reminder.ReminderService;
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
    private static final PretendPushService PUSH_SERVICE = new PretendPushService(() -> clock().instant());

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

    private static Instant now = Instant.parse("2026-03-10T06:00:00Z"); // while the app starts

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
        settings.add("app.push.services", PUSH_SERVICE::address);
        settings.add("app.demo.email", () -> "demo@example.com");
    }

    @BeforeEach
    void openTheMarket() {
        now = Instant.parse("2026-03-10T06:00:00Z");
        BROKERS.priceOfReliance = "1400.50";
        BROKERS.accessApproved = false;
        BROKERS.broken = null;
        BROKERS.down = false;
    }

    @AfterAll
    static void stopTheServers() {
        BROKERS.stop();
        PUSH_SERVICE.stop();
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
        assertThat(visitor.get("/api/profiles").status()).isEqualTo(401);
        assertThat(visitor.createProfile("Home").status()).isEqualTo(401);
        assertThat(visitor.get("/api/brokers").status()).isEqualTo(401);
        assertThat(visitor.connect("GROWW", BROKERS.newToken()).status()).isEqualTo(401);
        assertThat(visitor.get("/api/contributions").status()).isEqualTo(401);
        assertThat(visitor.get("/api/pace").status()).isEqualTo(401);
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
        List<Response> answers = atTheSameMoment(6, () -> new Browser().register("Asha", "wanted-by-many", newEmail(), PASSWORD));
        assertThat(answers).extracting(Response::status).containsOnlyOnce(201).containsOnly(201, 409);
        assertThat(answers).filteredOn(answer -> answer.status() == 409)
            .allMatch(answer -> answer.fieldError("username").equals("This username is taken"));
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
    void anAccountStaysLoggedInWhenTheBrowserIsClosed() {
        Browser browser = loggedInBrowser();
        assertThat(browser.isRemembered()).isTrue();
        assertThat(jdbc.queryForObject("select MAX_INACTIVE_INTERVAL from SPRING_SESSION where PRINCIPAL_NAME = ?", Integer.class,
            browser.email)).isEqualTo(90 * 24 * 60 * 60);

        browser.changePassword(PASSWORD, "battery-staple"); // brings a new cookie
        assertThat(browser.isRemembered()).isTrue();

        assertThat(browser.send("POST", "/api/auth/logout", null).status()).isEqualTo(204);
        assertThat(browser.cookie("EXPENSE_SESSION")).isNull();
    }

    @Test
    void theDemoEndsWithTheBrowser() {
        assertThat(demoAccount().isRemembered()).isFalse();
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
        Browser demo = demoAccount();
        demo.createProfile("Home");
        demo.addExpense("Rent", "HOUSING", "18500", "2026-12-01");
        demo.profile = null;
        String rent = "/api/expenses/" + demo.addExpense("Rent", "HOUSING", "18500", "2026-12-01").body().get("id").asLong();
        demo.addMonthly("Broadband", "BILLS", "799", "2026-03-15", null);
        long broadband = demo.idOfMonthly("Broadband");
        JsonNode year = demo.get("/api/years/2026").body();
        assertThat(demo.get("/api/auth/me").body().get("lookOnly").asBoolean()).isFalse();
        assertThat(demo.get("/api/brokers").status()).isEqualTo(200);

        demo.fromOutside = true;
        for (String login : List.of(" Demo@Example.com", "Demo")) {
            assertThat(demo.login(login, PASSWORD).status()).isEqualTo(204);
            assertThat(demo.get("/api/auth/me").body().get("lookOnly").asBoolean()).isTrue();
        }
        for (String open : List.of("/api/categories", "/api/years", "/api/expenses?year=2026", "/api/income?year=2026", "/api/targets",
                "/api/profiles", "/api/monthly", "/api/pace")) {
            assertThat(demo.get(open).status()).as(open).isEqualTo(200);
        }
        demo.open("Home");
        assertThat(entries(demo, 2026)).containsExactly("2026-12-01 Rent 18500");
        assertThat(added(demo.get("/api/contributions"))).isEmpty();
        for (Response refused : List.of(
                demo.addExpense("Tea", "EATING_OUT", "20", "2026-12-02"),
                demo.addIncome("Salary", "100", "2026-12-02"),
                demo.send("PUT", rent, expense("Tea", "EATING_OUT", "20", "2026-12-02")),
                demo.send("DELETE", rent, null),
                demo.addMonthly("Tea", "EATING_OUT", "20", "2026-12-02", null),
                demo.adjust(broadband, "2026-04", "1", true),
                demo.pay(broadband, "2026-03", "799"),
                demo.takeBack(broadband, "2026-03"),
                demo.stop(broadband, "2026-03"),
                demo.setOpeningBalance("1000"),
                demo.setTarget(2030, "1000000"),
                demo.setPastTarget(2025, "1000000", "1"),
                demo.send("DELETE", "/api/targets/2026", null),
                demo.createProfile("Mine"),
                demo.send("PUT", "/api/profiles/" + demo.profile, Map.of("name", "Mine")),
                demo.send("DELETE", "/api/profiles/" + demo.profile, null),
                demo.invite("somebody"),
                demo.addMine(),
                demo.takeMineOut(),
                demo.addMyPace(),
                demo.takeMyPaceOut(),
                demo.changePassword(PASSWORD, "another " + PASSWORD),
                demo.get("/api/brokers"),
                demo.get("/api/%62rokers"),
                demo.connect("DHAN", "a token"),
                demo.connectWithKey("a.key", "its-secret"),
                demo.get("/api/reminders"),
                demo.turnOn(PUSH_SERVICE.newPhone()),
                demo.get("/api/reminders/news"),
                demo.send("DELETE", "/api/reminders/devices/any", null))) {
            assertThat(refused.status()).isEqualTo(403);
            assertThat(refused.fieldError("form")).startsWith("This demo is only to look at.");
        }
        demo.profile = null;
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
        // 10 x 1400.50 + 5 x 100 + 2 x 50, which was paid for the unpriced ones. And the cash without what is used for trades
        assertMoney(groww, "14605.00", "1500.25");
        assertMoney(browser.connect("INDMONEY", BROKERS.newToken()).body(), "5223.00", "2983.47");
        assertMoney(browser.connect("DHAN", BROKERS.newToken()).body(), "2901.50", "24287.03");

        JsonNode saved = browser.get("/api/brokers").body();
        assertThat(saved.get(0)).isEqualTo(groww);
        assertThat(saved.valueStream().map(broker -> broker.get("connected").asBoolean())).containsOnly(true);

        // It is neither income nor spending, and nothing but reading was asked of the brokers.
        assertThat(browser.get("/api/years").body()).isEmpty();
        assertThat(openingBalance(browser, 2027)).isEqualByComparingTo("0");
        assertThat(BROKERS.notReading).isSubsetOf("POST /groww/v1/token/api/access");
    }

    @Test
    void aTokenHasToWorkToBeKept() {
        Browser browser = loggedInBrowser();
        String token = BROKERS.newToken();

        Response refused = browser.connect("INDMONEY", "not-a-token");
        assertThat(refused.status()).isEqualTo(400);
        assertThat(refused.fieldError("token")).isEqualTo("INDmoney didn’t accept this token. Make a new one there");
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
        JsonNode silent = browser.send("POST", "/api/brokers/DHAN/read", null).body();
        BROKERS.down = false;
        assertThat(silent.get("silent").asBoolean()).isTrue();
        assertMoney(silent, "3100.50", "24287.03");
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
    void aPlanWithoutLivePricesCountsSharesAtWhatWasPaid() {
        BROKERS.noLivePricesAtGroww = true;
        JsonNode groww = loggedInBrowser().connect("GROWW", BROKERS.newToken()).body();
        BROKERS.noLivePricesAtGroww = false;
        assertMoney(groww, "12550.00", "1500.25"); // 10 x 1200 + 5 x 90 + 2 x 50
    }

    @Test
    void anApiKeyGetsTheTokenOfTheDay() {
        Browser owner = loggedInBrowser();
        Browser other = loggedInBrowser();
        JsonNode notApproved = owner.connectWithKey(PretendBrokers.KEY, PretendBrokers.SECRET).body();
        assertGroww(notApproved, false, true);
        assertThat(notApproved.get("shares").isNull()).isTrue();
        JsonNode atFirst = owner.get("/api/brokers").body();
        assertGroww(atFirst.get(0), true, true); // connected, until reading shows otherwise
        assertThat(atFirst.get(1).get("hasKey").asBoolean()).isFalse();
        assertGroww(other.get("/api/brokers").body().get(0), false, false);

        BROKERS.accessApproved = true;
        JsonNode read = readGroww(owner);
        assertGroww(read, true, true);
        assertMoney(read, "14605.00", "1500.25");
        int requests = BROKERS.tokenRequests.get();
        assertThat(readGroww(owner)).isEqualTo(read);
        assertThat(BROKERS.tokenRequests).hasValue(requests); // one token is enough for a day
        assertGroww(readGroww(other), false, false);

        // The next morning, before access is approved again
        BROKERS.accessApproved = false;
        BROKERS.revoke(BROKERS.tokenOfTheDay);
        BROKERS.priceOfReliance = "1500";
        JsonNode expired = readGroww(owner);
        assertGroww(expired, false, true);
        assertMoney(expired, "14605.00", "1500.25");
        BROKERS.accessApproved = true;
        assertMoney(readGroww(owner), "15600.00", "1500.25");
        assertThat(BROKERS.notReading).containsExactly("POST /groww/v1/token/api/access");

        JsonNode removed = owner.send("DELETE", "/api/brokers/GROWW", null).body();
        assertGroww(removed, false, false);
        assertThat(removed.get("shares").isNull()).isTrue();
        assertGroww(readGroww(owner), false, false);
    }

    @Test
    void anApiKeyNeedsItsSecret() {
        BROKERS.accessApproved = true;
        Browser browser = loggedInBrowser();
        String key = PretendBrokers.KEY;
        String secret = PretendBrokers.SECRET;

        Response empty = browser.connectWithKey(" ", "");
        assertThat(empty.status()).isEqualTo(400);
        assertThat(empty.fieldError("key")).isEqualTo("Paste the API key");
        assertThat(empty.fieldError("secret")).isEqualTo("Paste its secret too");
        assertThat(browser.connectWithKey("two words", secret).fieldError("key")).startsWith("That doesn’t look like an API key");
        assertThat(browser.connectWithKey(key, "two words").fieldError("secret")).startsWith("That doesn’t look like a secret");
        assertThat(browser.connectWithKey("x".repeat(4001), secret).fieldError("key")).isEqualTo("That is too long to be an API key");
        assertThat(browser.connectWithKey(key, "x".repeat(1001)).fieldError("secret")).isEqualTo("That is too long to be a secret");
        assertThat(browser.connect("GROWW", key).fieldError("token"))
            .isEqualTo("Groww didn’t accept this as a token. An API key needs its secret too");
        assertThat(browser.send("PUT", "/api/brokers/DHAN/key", Map.of("key", key, "secret", secret)).status()).isEqualTo(404);
        assertGroww(browser.get("/api/brokers").body().get(0), false, false); // none of that was kept

        assertGroww(browser.connectWithKey(key, "wrong").body(), false, true);
        JsonNode read = browser.connectWithKey("  Bearer " + key + "\n", secret + " ").body(); // copied along with them
        assertGroww(read, true, true);
        assertMoney(read, "14605.00", "1500.25");
    }

    @Test
    void anApiKeyIsKeptWhileGrowwIsSilent() {
        BROKERS.accessApproved = true;
        Browser browser = loggedInBrowser();
        BROKERS.down = true;
        JsonNode silent = browser.connectWithKey(PretendBrokers.KEY, PretendBrokers.SECRET).body();
        BROKERS.down = false;
        assertGroww(silent, false, true); // nobody knows yet whether the key works
        assertThat(silent.get("silent").asBoolean()).isTrue();
        assertThat(silent.get("shares").isNull()).isTrue();
        assertMoney(readGroww(browser), "14605.00", "1500.25");
    }

    @Test
    void theLastKnownAmountStaysWhileGrowwIsSilent() {
        BROKERS.accessApproved = true;
        Browser browser = loggedInBrowser();
        JsonNode known = browser.connectWithKey(PretendBrokers.KEY, PretendBrokers.SECRET).body();
        assertMoney(known, "14605.00", "1500.25");
        assertThat(known.get("silent").asBoolean()).isFalse();

        now = now.plus(Duration.ofHours(3));
        BROKERS.priceOfReliance = "1500";
        for (String address : List.of("holdings/user", "margins/detail/user", "live-data/ltp")) { // one of them is enough
            BROKERS.broken = "/groww/v1/" + address;
            assertLastKnown(browser, known, true);
        }
        BROKERS.revoke(BROKERS.tokenOfTheDay);
        BROKERS.broken = "/groww/v1/token/api/access";
        assertLastKnown(browser, known, true);
        BROKERS.accessApproved = false;
        BROKERS.broken = null;
        assertGroww(readGroww(browser), false, true);
        BROKERS.down = true;
        assertLastKnown(browser, known, false);

        BROKERS.down = false;
        BROKERS.accessApproved = true;
        JsonNode fresh = readGroww(browser);
        assertMoney(fresh, "15600.00", "1500.25");
        assertThat(fresh.get("silent").asBoolean()).isFalse();
        assertThat(fresh.get("readAt").asString()).isEqualTo("2026-03-10T09:00:00Z");
    }

    /** The same amounts from the same time, also for whoever opens the page while Groww is silent. */
    private static void assertLastKnown(Browser browser, JsonNode known, boolean connected) {
        JsonNode silent = readGroww(browser);
        assertThat(silent.get("silent").asBoolean()).isTrue();
        assertGroww(silent, connected, true);
        for (JsonNode shown : List.of(silent, browser.get("/api/brokers").body().get(0))) {
            assertMoney(shown, known.get("shares").asString(), known.get("cash").asString());
            assertThat(shown.get("readAt")).isEqualTo(known.get("readAt"));
        }
    }

    @Test
    void whatWasAtABrokerWhenAMonthEndedIsKept() throws InterruptedException {
        Browser browser = loggedInBrowser();
        assertThat(monthEnds(browser.get("/api/brokers").body().get(2))).isEmpty();
        assertThat(monthEnds(browser.connect("DHAN", BROKERS.newToken()).body())).containsExactly("2026-03 2901.50 + 24287.03");
        String march = "2026-03 3100.50 + 24287.03";
        now = Instant.parse("2026-03-31T20:00:00Z");
        BROKERS.priceOfReliance = "1500";
        assertThat(monthEnds(readDhan(browser))).containsExactly(march); // what was read last

        now = Instant.parse("2026-05-01T06:00:00Z"); // nobody looked in April
        BROKERS.priceOfReliance = "1600";
        BROKERS.down = true;
        assertThat(monthEnds(readDhan(browser))).containsExactly(march);
        BROKERS.down = false;
        String may = "2026-05 3300.50 + 24287.03";
        assertThat(atTheSameMoment(4, () -> browser.send("POST", "/api/brokers/DHAN/read", null)))
            .extracting(Response::status).containsOnly(200);
        assertThat(monthEnds(browser.get("/api/brokers").body().get(2))).containsExactly(march, may);
        assertThat(monthEnds(browser.connect("DHAN", BROKERS.newToken()).body())).containsExactly(march, may);

        assertThat(monthEnds(browser.send("DELETE", "/api/brokers/DHAN", null).body())).isEmpty();
        assertThat(monthEnds(browser.connect("DHAN", BROKERS.newToken()).body())).containsExactly(may); // all else is forgotten
    }

    private static JsonNode readDhan(Browser browser) {
        return browser.send("POST", "/api/brokers/DHAN/read", null).body();
    }

    /** What was there at the end of each month, such as "2026-03 2901.50 + 24287.03". */
    private static List<String> monthEnds(JsonNode broker) {
        return broker.get("months").valueStream()
            .map(end -> end.get("month").asString() + " " + inRupees(end.get("shares")) + " + " + inRupees(end.get("cash")))
            .toList();
    }

    @Test
    void anApiKeyLeavesTokensForOtherPrograms() {
        Browser owner = loggedInBrowser();
        int before = BROKERS.tokenRequests.get();
        owner.connectWithKey(PretendBrokers.KEY, PretendBrokers.SECRET);
        for (int i = 1; i < 40; i++) {
            assertGroww(readGroww(owner), false, true);
        }
        assertThat(readGroww(owner).get("silent").asBoolean()).isTrue();
        assertThat(BROKERS.tokenRequests).hasValue(before + 40);

        assertGroww(loggedInBrowser().connectWithKey(PretendBrokers.KEY, "wrong").body(), false, true); // others can go on
        now = now.plus(Duration.ofDays(1));
        assertGroww(readGroww(owner), false, true);
        assertThat(BROKERS.tokenRequests).hasValue(before + 42);
    }

    private static JsonNode readGroww(Browser browser) {
        return browser.send("POST", "/api/brokers/GROWW/read", null).body();
    }

    private static void assertGroww(JsonNode groww, boolean connected, boolean hasKey) {
        assertThat(groww.get("connected").asBoolean()).as("connected").isEqualTo(connected);
        assertThat(groww.get("hasKey").asBoolean()).as("hasKey").isEqualTo(hasKey);
    }

    @Test
    void tokensAreEncryptedAndNeverSentBack() {
        Browser browser = loggedInBrowser();
        String token = BROKERS.newToken();

        assertThat(browser.connect("INDMONEY", token).body().toString()).doesNotContain(token);
        assertThat(browser.get("/api/brokers").body().toString()).doesNotContain(token);
        assertThat(jdbc.queryForList("SELECT locked_token FROM broker_accounts WHERE locked_token IS NOT NULL", String.class))
            .isNotEmpty().allSatisfy(locked -> assertThat(locked).matches("[0-9a-f]+"));

        String key = PretendBrokers.KEY;
        String secret = PretendBrokers.SECRET;
        assertThat(browser.connectWithKey(key, secret).body().toString()).doesNotContain(key, secret);
        assertThat(browser.get("/api/brokers").body().toString()).doesNotContain(key, secret);
        assertThat(jdbc.queryForList("SELECT CONCAT(locked_key, '/', locked_secret) FROM broker_keys", String.class))
            .isNotEmpty().allSatisfy(locked -> assertThat(locked).matches("[0-9a-f]+/[0-9a-f]+")
                .doesNotContain(HexFormat.of().formatHex(key.getBytes()), HexFormat.of().formatHex(secret.getBytes())));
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
    void theOthersInAJointProfileSeeTheMoneyAtBrokersOnceItIsAdded() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        Browser meera = loggedInBrowser("meera");
        String token = BROKERS.newToken();
        asha.connect("INDMONEY", BROKERS.newToken());
        asha.connect("DHAN", token);
        ravi.connect("GROWW", BROKERS.newToken());
        asha.createProfile("Home");
        asha.invite(ravi.username);
        asha.invite(meera.username);
        String join = "/api/profiles/" + asha.profile + "/join";
        ravi.send("POST", join, null);
        ravi.open("Home");
        meera.profile = asha.profile; // she has not said yes

        String ashas = "asha: INDmoney 5223.00 + 2983.47, Dhan 2901.50 + 24287.03";
        String ravis = "ravi: Groww 14605.00 + 1500.25";
        assertThat(added(asha.get("/api/contributions"))).isEmpty();
        assertThat(added(ravi.get("/api/contributions"))).isEmpty();
        assertThat(added(asha.addMine())).containsExactly(ashas);
        Response seen = ravi.get("/api/contributions");
        assertThat(added(seen)).containsExactly(ashas); // and still nothing of his own, which he did not add
        assertThat(seen.body().toString()).doesNotContainIgnoringCase("token").doesNotContainIgnoringCase("key").doesNotContain(token);
        assertThat(added(ravi.addMine())).containsExactly(ashas, ravis);
        assertThat(added(ravi.addMine())).containsExactly(ashas, ravis); // once is enough
        assertThat(ravi.get("/api/brokers").body().get(2).get("shares").isNull()).isTrue(); // among his own there is nothing of hers

        long before = revision(ravi);
        BROKERS.priceOfReliance = "1600";
        asha.send("POST", "/api/brokers/DHAN/read", null);
        assertThat(revision(ravi)).isEqualTo(before + 1); // so his page looks again
        ashas = "asha: INDmoney 5223.00 + 2983.47, Dhan 3300.50 + 24287.03";
        assertThat(added(ravi.get("/api/contributions"))).containsExactly(ashas, ravis);
        asha.send("DELETE", "/api/brokers/INDMONEY", null);
        ashas = "asha: Dhan 3300.50 + 24287.03";
        assertThat(added(ravi.get("/api/contributions"))).containsExactly(ashas, ravis);
        assertThat(revision(ravi)).isEqualTo(before + 2);

        for (Long somewhereElse : Arrays.asList(asha.profile, null)) { // in a ledger of one's own there is nobody to show it to
            meera.profile = somewhereElse;
            for (Response refused : List.of(meera.get("/api/contributions"), meera.addMine(), meera.takeMineOut())) {
                assertThat(refused.status()).isEqualTo(404);
            }
        }

        assertThat(added(asha.takeMineOut())).containsExactly(ravis);
        assertThat(added(ravi.get("/api/contributions"))).containsExactly(ravis);
        assertThat(revision(ravi)).isEqualTo(before + 3);
        asha.send("POST", "/api/brokers/DHAN/read", null); // that is only her business again
        assertThat(revision(ravi)).isEqualTo(before + 3);

        asha.addMine();
        assertThat(added(ravi.get("/api/contributions"))).containsExactly(ravis, ashas);
        ravi.send("DELETE", ravi.memberPath(ravi.username), null); // he leaves, and comes back without it
        assertThat(added(asha.get("/api/contributions"))).containsExactly(ashas);
        assertThat(revision(asha)).isEqualTo(before + 5);
        asha.invite(ravi.username);
        ravi.send("POST", join, null);
        assertThat(added(ravi.get("/api/contributions"))).containsExactly(ashas);

        asha.send("DELETE", "/api/brokers/DHAN", null);
        assertThat(added(ravi.get("/api/contributions"))).containsExactly("asha: ");
    }

    @Test
    void theOthersInAJointProfileSeeEarlierMonthsOnlySinceItWasAdded() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        asha.connect("INDMONEY", BROKERS.newToken());
        asha.connect("DHAN", BROKERS.newToken());
        asha.createProfile("Home");
        asha.invite(ravi.username);
        ravi.send("POST", "/api/profiles/" + asha.profile + "/join", null);
        ravi.open("Home");

        now = Instant.parse("2026-05-20T06:00:00Z");
        BROKERS.priceOfReliance = "1500";
        readDhan(asha);
        asha.addMine();
        now = Instant.parse("2026-07-02T06:00:00Z");
        BROKERS.priceOfReliance = "1600";
        readDhan(asha);
        assertThat(monthEnds(asha.get("/api/brokers").body().get(2))).hasSize(3);
        JsonNode added = ravi.get("/api/contributions").body().get("added").get(0);
        assertThat(added.get("since").asString()).isEqualTo("2026-05");
        assertThat(monthEnds(added.get("brokers").get(0))).containsExactly("2026-05 5223.00 + 2983.47"); // known since March
        assertThat(monthEnds(added.get("brokers").get(1)))
            .containsExactly("2026-05 3100.50 + 24287.03", "2026-07 3300.50 + 24287.03");

        asha.takeMineOut();
        added = asha.addMine().body().get("added").get(0);
        assertThat(added.get("since").asString()).isEqualTo("2026-07");
        assertThat(monthEnds(added.get("brokers").get(1))).containsExactly("2026-07 3300.50 + 24287.03");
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
        assertThat(categories.valueStream().map(option -> option.get("label").asString())).hasSize(13).contains("Pocket money", "EMI");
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
        assertThat(browser.get("/api/expenses?year=2025").body()).hasSize(24);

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
    void anExpenseCanComeBackEveryMonth() {
        Browser browser = loggedInBrowser();
        Response rent = browser.addMonthly(" House rent ", "HOUSING", "18500", "2026-03-05", null);
        assertThat(rent.status()).isEqualTo(201);
        assertThat(rent.body().get("id").isNumber()).isTrue();

        // what is due by today is entered, and what comes later is not
        Response gym = browser.addMonthly("Gym", "HEALTH", "1200", "2026-03-11", "2026-08");
        assertThat(gym.status()).isEqualTo(201);
        assertThat(gym.body().get("id").isNull()).isTrue();
        browser.addMonthly("Broadband", "BILLS", "799.50", "2025-11-30", null);
        browser.addMonthly("", "TRANSPORT", "500", "2025-12-31", "2026-01");
        browser.addMonthly("Milk", "GROCERIES", "900", "2026-02-10", "2026-02");
        assertThat(entries(browser, 2025)).containsExactly("2025-11-30 Broadband 799", "2025-12-30 Broadband 799", "2025-12-31  500");
        assertThat(entries(browser, 2026)).containsExactly("2026-01-30 Broadband 799", "2026-01-31  500", "2026-02-10 Milk 900",
            "2026-02-28 Broadband 799", "2026-03-05 House rent 18500");
        assertThat(monthly(browser)).containsExactly(
            "House rent 18500 on 5 from 2026-03: 2026-03 18500 paid 2026-03-05",
            "Milk 900 on 10 from 2026-02 to 2026-02: 2026-02 900 paid 2026-02-10",
            "Gym 1200 on 11 from 2026-03 to 2026-08: ",
            "Broadband 799.5 on 30 from 2025-11: 2025-11 799.5 paid 2025-11-30, 2025-12 799.5 paid 2025-12-30, "
                + "2026-01 799.5 paid 2026-01-30, 2026-02 799.5 paid 2026-02-28",
            " 500 on 31 from 2025-12 to 2026-01: 2025-12 500 paid 2025-12-31, 2026-01 500 paid 2026-01-31");

        // the rules for an expense still count, and it can't end before it begins
        assertThat(browser.addMonthly("", "OTHER", "0", "2026-03-05", null).fieldError("description")).isEqualTo("Enter a description");
        assertThat(browser.addMonthly("Tea", "GROCERIES", "20", "2026-03-31", "2026-02").fieldError("until"))
            .isEqualTo("Choose March 2026 or later");
        assertThat(browser.addMonthly("Tea", "GROCERIES", "20", "2026-03-31", "2101-01").fieldError("until"))
            .isEqualTo("Use a date between 2000 and 2100");
        assertThat(browser.addMonthly("Tea", "GROCERIES", "20", "2026-03-31", "soon").status()).isEqualTo(400);
        assertThat(monthly(browser)).hasSize(5);
    }

    @Test
    void anExpenseInTheLedgerCanComeBackEveryMonth() {
        Browser browser = loggedInBrowser();
        long id = browser.addExpense("Rent", "HOUSING", "18000", "2026-02-02").body().get("id").asLong();
        Map<String, Object> details = new HashMap<>(expense("House rent", "HOUSING", "18500", "2026-02-02"));
        details.put("monthly", true);
        Response changed = browser.send("PUT", "/api/expenses/" + id, details);
        assertThat(changed.status()).isEqualTo(200);
        assertThat(changed.body().get("id").asLong()).isEqualTo(id);
        assertThat(entries(browser, 2026)).containsExactly("2026-02-02 House rent 18500", "2026-03-02 House rent 18500");
        assertThat(monthly(browser)).containsExactly(
            "House rent 18500 on 2 from 2026-02: 2026-02 18500 paid 2026-02-02, 2026-03 18500 paid 2026-03-02");
        assertThat(browser.send("PUT", "/api/expenses/" + id, details).status()).isEqualTo(409); // it can't start twice

        // One whose day is still to come has not been spent, so it becomes a reminder.
        id = browser.addExpense("Gym", "HEALTH", "1200", "2026-03-20").body().get("id").asLong();
        details.putAll(expense("Gym", "HEALTH", "1200", "2026-03-20"));
        assertThat(browser.send("PUT", "/api/expenses/" + id, details).status()).isEqualTo(200);
        assertThat(entries(browser, 2026)).hasSize(2);
        assertThat(monthly(browser)).last().isEqualTo("Gym 1200 on 20 from 2026-03: ");
    }

    @Test
    void aMonthIsSpentOnceItIsPaid() {
        Browser browser = loggedInBrowser();
        browser.addMonthly("Electricity", "BILLS", "1200", "2026-03-31", null);
        long id = browser.idOfMonthly("Electricity");
        assertThat(spentIn(browser, 2026)).isEqualByComparingTo("0");

        // before the day it is due, on that day in a month ahead, and only once
        assertThat(browser.pay(id, "2026-03", "1340.50").status()).isEqualTo(204);
        assertThat(browser.pay(id, "2026-03", "9").status()).isEqualTo(204);
        assertThat(browser.pay(id, "2026-04", "1200").status()).isEqualTo(204);
        now = Instant.parse("2026-06-15T06:00:00Z");
        assertThat(browser.pay(id, "2026-05", "1250").status()).isEqualTo(204);
        assertThat(entries(browser, 2026)).containsExactly("2026-03-10 Electricity 1340", "2026-04-30 Electricity 1200",
            "2026-05-31 Electricity 1250");
        assertThat(monthly(browser)).containsExactly("Electricity 1200 on 31 from 2026-03: 2026-03 1340.5 paid 2026-03-10, "
            + "2026-04 1200 paid 2026-04-30, 2026-05 1250 paid 2026-05-31");
        assertThat(spentIn(browser, 2026)).isEqualByComparingTo("3790.50");

        // nobody can change it any more, neither as a month nor in the ledger
        String march = "/api/expenses/" + browser.get("/api/expenses?year=2026").body().get(0).get("id").asLong();
        for (Response refused : List.of(
                browser.adjust(id, "2026-03", "1", false),
                browser.adjust(id, "2026-03", "1", true),
                browser.send("PUT", march, expense("Electricity", "BILLS", "1", "2026-03-10")),
                browser.send("DELETE", march, null))) {
            assertThat(refused.status()).isEqualTo(409);
            assertThat(refused.fieldError("form")).isEqualTo("This month is paid. Mark it as not paid to change it.");
        }
        assertThat(spentIn(browser, 2026)).isEqualByComparingTo("3790.50");

        // until it is marked as not paid. It keeps its amount.
        assertThat(browser.takeBack(id, "2026-03").status()).isEqualTo(204);
        assertThat(browser.takeBack(id, "2026-03").status()).isEqualTo(204);
        assertThat(entries(browser, 2026)).containsExactly("2026-04-30 Electricity 1200", "2026-05-31 Electricity 1250");
        assertThat(monthly(browser).getFirst()).contains(": 2026-03 1340.5, 2026-04 1200 paid");
        assertThat(browser.adjust(id, "2026-03", "1300", false).status()).isEqualTo(204);
        assertThat(browser.pay(id, "2026-03", "1300").status()).isEqualTo(204);
        assertThat(entries(browser, 2026)).first().isEqualTo("2026-03-31 Electricity 1300");

        for (String nothing : List.of("0", "-5", "1.005")) {
            assertThat(browser.pay(id, "2026-06", nothing).fieldError("amount")).isNotBlank();
        }
        for (String outside : List.of("2026-02", "2101-01")) {
            assertThat(browser.pay(id, outside, "5").status()).isEqualTo(404);
        }
        assertThat(browser.pay(id, "2026-13", "5").status()).isEqualTo(400);
    }

    @Test
    void theMonthsAheadHaveEstimates() {
        Browser browser = loggedInBrowser();
        browser.addMonthly("House rent", "HOUSING", "18000", "2026-02-01", null);
        long id = browser.idOfMonthly("House rent");
        now = Instant.parse("2026-05-10T06:00:00Z");

        // one month of its own, with nothing to pay in another
        assertThat(browser.adjust(id, "2026-07", "18900", false).status()).isEqualTo(204);
        assertThat(browser.adjust(id, "2026-06", "0", false).status()).isEqualTo(204);
        assertThat(browser.adjust(id, "2026-06", "10.50", false).status()).isEqualTo(204);
        assertThat(monthly(browser)).containsExactly("House rent 18000 on 1 from 2026-02: 2026-02 18000 paid 2026-02-01, "
            + "2026-03 18000 paid 2026-03-01, 2026-06 10.5, 2026-07 18900");

        // All from a month on. Those before it stay as they were, even if they are not paid yet, and so does what is paid.
        browser.pay(id, "2026-08", "18000");
        assertThat(browser.adjust(id, "2026-06", "20000", true).status()).isEqualTo(204);
        assertThat(monthly(browser)).containsExactly("House rent 20000 on 1 from 2026-02: 2026-02 18000 paid 2026-02-01, "
            + "2026-03 18000 paid 2026-03-01, 2026-04 18000, 2026-05 18000, 2026-08 18000 paid 2026-08-01");
        assertThat(entries(browser, 2026)).hasSize(3); // an estimate is not spent

        assertThat(browser.adjust(id, "2026-06", "0", true).fieldError("amount")).isEqualTo("Enter an amount above zero");
        assertThat(browser.adjust(id, "2026-06", "-1", false).fieldError("amount")).isEqualTo("Enter an amount above zero");
        assertThat(browser.adjust(id, "2026-06", "1.005", false).fieldError("amount")).startsWith("Use at most 10 digits");
        assertThat(browser.adjust(id, "2026-01", "5", false).status()).isEqualTo(404);
    }

    @Test
    void aMonthlyExpenseCanBeStopped() {
        Browser browser = loggedInBrowser();
        browser.addMonthly("Gym", "HEALTH", "1200", "2026-01-05", null);
        long id = browser.idOfMonthly("Gym");
        browser.pay(id, "2026-06", "1200");
        browser.adjust(id, "2026-05", "1500", false);
        browser.adjust(id, "2026-04", "1400", false);

        assertThat(browser.stop(id, "2026-05").status()).isEqualTo(204);
        assertThat(monthly(browser)).containsExactly("Gym 1200 on 5 from 2026-01 to 2026-04: 2026-01 1200 paid 2026-01-05, "
            + "2026-02 1200 paid 2026-02-05, 2026-03 1200 paid 2026-03-05, 2026-04 1400");
        assertThat(entries(browser, 2026)).hasSize(4).last().isEqualTo("2026-06-05 Gym 1200"); // what was paid stays
        assertThat(browser.stop(id, "2026-05").status()).isEqualTo(404);
        assertThat(browser.pay(id, "2026-05", "1200").status()).isEqualTo(404);

        // From its first month on nothing is left of it, and its expenses are like any others.
        assertThat(browser.stop(id, "2026-01").status()).isEqualTo(204);
        assertThat(monthly(browser)).isEmpty();
        assertThat(entries(browser, 2026)).hasSize(4);
        browser.get("/api/expenses?year=2026").body().valueStream().forEach(entry ->
            assertThat(browser.send("DELETE", "/api/expenses/" + entry.get("id").asLong(), null).status()).isEqualTo(204));
    }

    @Test
    void aMonthIsPaidOnlyOnceHoweverManyPressTheButton() throws InterruptedException {
        Browser browser = loggedInBrowser();
        browser.addMonthly("Rent", "HOUSING", "18500", "2026-03-20", null);
        long id = browser.idOfMonthly("Rent");
        List<Response> answers = atTheSameMoment(8, () -> browser.pay(id, "2026-03", "18500"));
        assertThat(answers).allMatch(answer -> answer.status() == 204);
        assertThat(entries(browser, 2026)).containsExactly("2026-03-10 Rent 18500");
    }

    @Test
    void monthlyExpensesBelongToTheirProfile() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        asha.createProfile("Home");
        String join = "/api/profiles/" + asha.profile + "/join";
        asha.invite(ravi.username);
        ravi.send("POST", join, null);
        Map<String, Object> details = new HashMap<>(expense("Rent", "HOUSING", "18000", "2026-03-20"));
        details.putAll(Map.of("monthly", true, "by", ravi.username));
        assertThat(asha.send("POST", "/api/expenses", details).status()).isEqualTo(201);
        long id = asha.idOfMonthly("Rent");
        long before = revision(asha);

        // Nobody reaches it from another ledger, not even from one's own.
        for (Browser stranger : List.of(ravi, loggedInBrowser())) {
            assertThat(monthly(stranger)).isEmpty();
            for (Response refused : List.of(stranger.adjust(id, "2026-03", "1", true), stranger.pay(id, "2026-03", "1"),
                    stranger.takeBack(id, "2026-03"), stranger.stop(id, "2026-03"))) {
                assertThat(refused.status()).isEqualTo(404);
            }
        }
        assertThat(revision(asha)).isEqualTo(before);

        // Everyone in the profile can pay it. It belongs to the same person, as long as they are in it.
        ravi.open("Home");
        assertThat(asha.pay(id, "2026-03", "18000").status()).isEqualTo(204);
        assertThat(revision(asha)).isEqualTo(before + 1);
        assertThat(ravi.adjust(id, "2026-04", "18500", true).status()).isEqualTo(204);
        assertThat(revision(asha)).isEqualTo(before + 2);
        ravi.send("DELETE", asha.memberPath(ravi.username), null);
        assertThat(asha.pay(id, "2026-04", "18500").status()).isEqualTo(204);
        assertThat(people(asha, 2026)).containsExactly("ravi", "asha");
        assertThat(asha.send("DELETE", "/api/profiles/" + asha.profile, null).status()).isEqualTo(200); // with all of it
        assertThat(jdbc.queryForObject("select count(*) from monthly_expenses where id = ?", Integer.class, id)).isZero();
    }

    @Test
    void aPhoneIsRemindedBeforeAPaymentIsDueOnTheDayAndOnceAfterIt() {
        Browser browser = loggedInBrowser();
        browser.addMonthly("House rent", "HOUSING", "18500", "2026-03-13", null);
        browser.addMonthly("", "BILLS", "799.50", "2026-03-14", null);
        browser.addMonthly("Gym", "HEALTH", "1200", "2026-03-10", null); // is paid with that
        long rent = browser.idOfMonthly("House rent");
        Phone phone = PUSH_SERVICE.newPhone();

        assertThat(browser.turnOn(phone).status()).isEqualTo(204);
        assertThat(browser.get("/api/reminders").body().get("devices").valueStream().map(JsonNode::asString))
            .containsExactly(phone.publicKey());
        assertThat(heard(phone)).containsExactly("welcome: House rent 18500 on 2026-03-13");
        assertThat(browser.turnOn(phone).status()).isEqualTo(204); // it is on already
        assertThat(remindedOn("2026-03-10", phone)).isEmpty(); // it was turned on today

        String both = "own: House rent 18500 on 2026-03-13, Bills and recharges 799.5 on 2026-03-14 (2, 19299.5)";
        assertThat(remindedOn("2026-03-11", phone)).containsExactly(both); // three days before the bills, but the rent is open, too
        assertThat(phone.messages.getFirst().get("payments").get(0).get("id").asLong()).isEqualTo(rent);
        assertThat(remindedOn("2026-03-11", phone)).isEmpty();
        assertThat(remindedOn("2026-03-12", phone)).isEmpty();
        assertThat(remindedOn("2026-03-13", phone)).containsExactly(both);
        assertThat(remindedOn("2026-03-14", phone)).containsExactly(both);
        browser.pay(browser.idOfMonthly(""), "2026-03", "799.5");
        assertThat(remindedOn("2026-03-15", phone)).isEmpty();
        assertThat(remindedOn("2026-04-07", phone)).containsExactly("own: Gym 1200 on 2026-04-10 (1, 1200)");

        browser.adjust(rent, "2026-04", "19000", false);
        browser.adjust(browser.idOfMonthly(""), "2026-04", "0", false); // nothing to pay in that month
        assertThat(remindedOn("2026-04-10", phone)).containsExactly(
            "own: Gym 1200 on 2026-04-10, House rent 19000 on 2026-04-13 (2, 20200)");
        browser.pay(rent, "2026-04", "19000");
        assertThat(remindedOn("2026-04-11", phone)).containsExactly("own: Gym 1200 on 2026-04-10 (1, 1200)");

        assertThat(browser.send("DELETE", "/api/reminders/devices/" + phone.publicKey(), null).status()).isEqualTo(204);
        assertThat(browser.get("/api/reminders").body().get("devices").isEmpty()).isTrue();
        assertThat(remindedOn("2026-05-13", phone)).isEmpty();
    }

    @Test
    void remindersOfDaysWhenThisComputerWasOffComeLater() {
        Browser browser = loggedInBrowser();
        for (int day = 11; day <= 17; day++) {
            browser.addMonthly("Bill of the " + day, "BILLS", "100", "2026-03-" + day, null);
        }
        Phone phone = PUSH_SERVICE.newPhone();
        browser.turnOn(phone);
        phone.messages.clear();

        assertThat(remindedOn("2026-03-13", phone)).containsExactly("own: Bill of the 11 100 on 2026-03-11, "
            + "Bill of the 12 100 on 2026-03-12, Bill of the 13 100 on 2026-03-13, Bill of the 14 100 on 2026-03-14, "
            + "Bill of the 15 100 on 2026-03-15 (6, 600)"); // it names five at most
        assertThat(remindedOn("2026-03-30", phone).getFirst()).startsWith("own: Bill of the 13 100 on 2026-03-13, ").endsWith(" (5, 500)");
        assertThat(remindedOn("2026-04-20", phone).getFirst()).endsWith(" (7, 700)");
    }

    @Test
    void everyoneInAProfileIsRemindedOfWhatItHasToPay() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        Browser meera = loggedInBrowser("meera");
        ravi.addMonthly("Gym", "HEALTH", "1200", "2026-03-16", null);
        asha.createProfile("Home");
        asha.addMonthly("Rent", "HOUSING", "18500", "2026-03-15", null);
        asha.invite(ravi.username);
        asha.invite(meera.username); // who does not answer
        ravi.send("POST", "/api/profiles/" + asha.profile + "/join", null);
        List<Phone> phones = Stream.of(asha, ravi, meera).map(person -> {
            Phone phone = PUSH_SERVICE.newPhone();
            assertThat(person.turnOn(phone).status()).isEqualTo(204);
            return phone;
        }).toList();
        assertThat(phones.stream().map(ExpenseTrackerApiTests::heard)).containsExactly(
            List.of("welcome: Rent 18500 on 2026-03-15"), List.of("welcome: Rent 18500 on 2026-03-15"), List.of("welcome: "));
        phones.forEach(phone -> phone.messages.clear());

        now = Instant.parse("2026-03-15T06:00:00Z");
        context.getBean(ReminderService.class).remind();
        String rent = asha.profile + " Home: Rent 18500 on 2026-03-15 (1, 18500)";
        assertThat(phones.stream().map(ExpenseTrackerApiTests::heard)).containsExactly(
            List.of(rent), List.of("own: Gym 1200 on 2026-03-16 (1, 1200)", rent), List.of());

        ravi.send("DELETE", asha.memberPath(ravi.username), null);
        phones.forEach(phone -> phone.messages.clear());
        assertThat(remindedOn("2026-03-16", phones.get(1))).containsExactly("own: Gym 1200 on 2026-03-16 (1, 1200)");
        assertThat(heard(phones.get(0))).containsExactly(rent);
    }

    @Test
    void theAndroidAppAsksForItsReminders() {
        Browser browser = loggedInBrowser();
        String none = "welcome | Reminders are on | One comes three days before a payment is due, and again on the day. | /";
        assertThat(newsOn("2026-03-10", null, browser)).containsExactly(none);

        browser.addMonthly("House rent", "HOUSING", "124000", "2026-03-13", null);
        long rent = browser.idOfMonthly("House rent");
        assertThat(newsOn("2026-03-10", null, browser)).containsExactly(
            "welcome | Reminders are on | Next: House rent is due on 13 Mar, ₹1,24,000 | /");
        assertThat(newsOn("2026-03-10", "2026-03-10", browser)).isEmpty(); // it has asked today
        String about = " | ₹1,24,000 | /?profile=&month=2026-03&payment=" + rent + "#overview";
        assertThat(newsOn("2026-03-12", "2026-03-09", browser)).containsExactly("profile  | House rent is due tomorrow" + about);
        assertThat(newsOn("2026-03-13", "2026-03-12", browser)).containsExactly("profile  | House rent is due today" + about);
        assertThat(newsOn("2026-03-14", "2026-03-13", browser)).containsExactly("profile  | House rent was due on 13 Mar" + about);
        assertThat(newsOn("2026-03-15", "2026-03-14", browser)).isEmpty();
        assertThat(newsOn("2026-03-15", "0001-01-01", browser)).hasSize(1); // however long ago that was

        now = Instant.parse("2026-03-10T06:00:00Z");
        browser.createProfile("Home");
        for (int day = 11; day <= 16; day++) {
            browser.addMonthly("Bill of the " + day, "BILLS", "240.50", "2026-03-" + day, null);
        }
        assertThat(newsOn("2026-03-13", "2026-03-11", browser)).containsExactly("profile  | House rent is due today" + about,
            "profile " + browser.profile + " | Home: 6 payments, ₹1,443 in all | Bill of the 11 was due on 11 Mar, ₹240.50\n"
                + "Bill of the 12 was due on 12 Mar, ₹240.50\nBill of the 13 is due today, ₹240.50\nBill of the 14 is due tomorrow, "
                + "₹240.50\nBill of the 15 is due on 15 Mar, ₹240.50\nand 1 more | /?profile=" + browser.profile
                + "&month=2026-03&payment=#overview");

        assertThat(browser.get("/api/reminders/news?since=yesterday").status()).isEqualTo(400);
        assertThat(new Browser().get("/api/reminders/news").status()).isEqualTo(401);
    }

    @Test
    void aPhoneThatIsGoneIsForgottenAndOneThatIsOutOfReachIsTriedAgain() {
        Browser browser = loggedInBrowser();
        browser.addMonthly("House rent", "HOUSING", "18500", "2026-03-14", null);
        Phone gone = PUSH_SERVICE.newPhone();
        Phone outOfReach = PUSH_SERVICE.newPhone();
        Phone refused = PUSH_SERVICE.newPhone();
        for (Phone phone : List.of(gone, outOfReach, refused)) {
            browser.turnOn(phone);
            phone.messages.clear();
        }
        gone.status = 410;
        outOfReach.status = 503;
        refused.status = 403;
        assertThat(remindedOn("2026-03-11", outOfReach)).isEmpty();
        gone.status = 201;
        outOfReach.status = 201;
        refused.status = 201;

        String reminder = "own: House rent 18500 on 2026-03-14 (1, 18500)";
        assertThat(remindedOn("2026-03-11", outOfReach)).containsExactly(reminder);
        assertThat(remindedOn("2026-03-14", outOfReach)).containsExactly(reminder);
        assertThat(heard(refused)).containsExactly(reminder); // not the one of the day when it was refused
        assertThat(heard(gone)).isEmpty();
        assertThat(browser.get("/api/reminders").body().get("devices").valueStream().map(JsonNode::asString))
            .containsExactly(refused.publicKey(), outOfReach.publicKey());
    }

    @Test
    void remindersGoToRealBrowsersOnly() {
        Browser browser = loggedInBrowser();
        Phone phone = PUSH_SERVICE.newPhone();
        for (String address : List.of(BROKERS.address() + "/groww", "https://example.com/push", "file:///etc/passwd", "", "not an address",
                PUSH_SERVICE.address(), PUSH_SERVICE.address() + "@example.com/", PUSH_SERVICE.address() + "0/", PUSH_SERVICE.address() + "/a b")) {
            Response refused = browser.turnOn(address, phone.publicKey(), phone.secret());
            assertThat(refused.status()).as(address).isEqualTo(400);
            assertThat(refused.fieldError("form")).startsWith("The notification service of this browser refused");
        }
        assertThat(browser.turnOn(phone.address(), "B" + "A".repeat(86), phone.secret()).status()).isEqualTo(400); // no point on the curve
        assertThat(browser.turnOn(phone.address(), "too-short", phone.secret()).status()).isEqualTo(400);
        assertThat(browser.turnOn(phone.address(), phone.publicKey(), "too-short").status()).isEqualTo(400);
        assertThat(browser.send("PUT", "/api/reminders/devices", Map.of()).status()).isEqualTo(400);

        phone.status = 410;
        assertThat(browser.turnOn(phone).status()).isEqualTo(400);
        phone.status = 500;
        assertThat(browser.turnOn(phone).status()).isEqualTo(503);
        assertThat(browser.turnOn(phone).fieldError("form")).endsWith("Try again in a moment.");
        assertThat(browser.get("/api/reminders").body().get("devices").isEmpty()).isTrue();
        assertThat(phone.messages).isEmpty();
    }

    @Test
    void aPhoneShowsTheRemindersOfWhoeverTurnedThemOnLast() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        asha.addMonthly("Rent", "HOUSING", "18500", "2026-03-14", null);
        ravi.addMonthly("Gym", "HEALTH", "1200", "2026-03-14", null);
        Phone phone = PUSH_SERVICE.newPhone();
        asha.turnOn(phone);
        assertThat(ravi.send("DELETE", "/api/reminders/devices/" + phone.publicKey(), null).status()).isEqualTo(204); // changes nothing
        assertThat(asha.get("/api/reminders").body().get("devices").size()).isEqualTo(1);

        assertThat(ravi.turnOn(phone).status()).isEqualTo(204);
        assertThat(asha.get("/api/reminders").body().get("devices").isEmpty()).isTrue();
        assertThat(heard(phone)).containsExactly("welcome: Rent 18500 on 2026-03-14", "welcome: Gym 1200 on 2026-03-14");
        phone.messages.clear();
        assertThat(remindedOn("2026-03-14", phone)).containsExactly("own: Gym 1200 on 2026-03-14 (1, 1200)");

        List<Phone> many = Stream.generate(PUSH_SERVICE::newPhone).limit(11).toList();
        many.forEach(asha::turnOn);
        assertThat(asha.get("/api/reminders").body().get("devices").valueStream().map(JsonNode::asString))
            .hasSize(10).startsWith(many.getLast().publicKey()).doesNotContain(many.getFirst().publicKey());
    }

    @Test
    void aNewPasswordTurnsRemindersOffOnAllOtherDevices() {
        Browser browser = loggedInBrowser();
        Phone here = PUSH_SERVICE.newPhone();
        Phone elsewhere = PUSH_SERVICE.newPhone();
        browser.turnOn(here);
        browser.turnOn(elsewhere);
        Browser someoneElse = loggedInBrowser();
        someoneElse.turnOn(PUSH_SERVICE.newPhone());

        Map<String, String> passwords = Map.of("currentPassword", PASSWORD, "newPassword", "battery-staple", "device", here.publicKey());
        assertThat(browser.send("PUT", "/api/auth/password", with(passwords, "currentPassword", "wrong")).status()).isEqualTo(400);
        assertThat(browser.get("/api/reminders").body().get("devices").size()).isEqualTo(2);
        assertThat(browser.send("PUT", "/api/auth/password", passwords).status()).isEqualTo(204);
        assertThat(browser.get("/api/reminders").body().get("devices").valueStream().map(JsonNode::asString))
            .containsExactly(here.publicKey());

        assertThat(browser.changePassword("battery-staple", PASSWORD).status()).isEqualTo(204);
        assertThat(browser.get("/api/reminders").body().get("devices").isEmpty()).isTrue();
        assertThat(someoneElse.get("/api/reminders").body().get("devices").size()).isEqualTo(1);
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
    void whatWasThereBeforeTheFirstEntryIsInEveryBalanceButIsNoIncome() {
        Browser asha = loggedInBrowser();
        Browser ravi = loggedInBrowser();
        asha.addIncome("Salary", "1000", "2024-01-01");
        asha.addExpense("House rent", "HOUSING", "300", "2025-06-01");

        assertThat(asha.setOpeningBalance("250.50").status()).isEqualTo(204);
        assertThat(openingBalance(asha, 2024)).isEqualByComparingTo("250.50");
        assertThat(openingBalance(asha, 2025)).isEqualByComparingTo("1250.50");
        assertThat(openingBalance(asha, 2026)).isEqualByComparingTo("950.50");
        assertThat(asha.get("/api/years/2026").body().get("startingBalance").decimalValue()).isEqualByComparingTo("250.50");
        assertThat(asha.get("/api/years").body().valueStream().map(y -> y.get("income").decimalValue().intValue())).containsExactly(1000, 0);
        assertThat(asha.get("/api/income?year=2024").body()).hasSize(1);
        assertThat(openingBalance(ravi, 2026)).isEqualByComparingTo("0"); // everyone has their own

        assertThat(asha.setOpeningBalance("-1").fieldError("amount")).isEqualTo("Enter zero or more");
        assertThat(asha.setOpeningBalance("1.005").fieldError("amount")).isNotBlank();
        assertThat(asha.setOpeningBalance("12345678901").fieldError("amount")).isNotBlank();
        assertThat(asha.send("PUT", "/api/opening-balance", Map.of()).fieldError("amount")).isEqualTo("Enter an amount");
        assertThat(openingBalance(asha, 2024)).isEqualByComparingTo("250.50");
        assertThat(asha.setOpeningBalance("0").status()).isEqualTo(204);
        assertThat(openingBalance(asha, 2024)).isEqualByComparingTo("0");
    }

    @Test
    void aJointProfileHasAnOpeningBalanceOfItsOwn() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        Browser other = loggedInBrowser("other");
        asha.createProfile("Home");
        asha.invite(ravi.username);
        other.profile = asha.profile;
        assertThat(other.setOpeningBalance("5").status()).isEqualTo(404);
        long id = ravi.get("/api/profiles").body().get("invitations").get(0).get("id").asLong();
        ravi.send("POST", "/api/profiles/" + id + "/join", null);
        ravi.open("Home");

        long before = revision(asha);
        assertThat(ravi.setOpeningBalance("700").status()).isEqualTo(204);
        assertThat(revision(asha)).isGreaterThan(before); // so the others see it, too
        assertThat(openingBalance(asha, 2026)).isEqualByComparingTo("700");
        asha.profile = null;
        assertThat(openingBalance(asha, 2026)).isEqualByComparingTo("0");
        assertThat(asha.send("DELETE", "/api/profiles/" + id, null).status()).isBetween(200, 204);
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
    void aJointProfileKnowsWhoPutHowMuchIntoSavings() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        asha.createProfile("Home");
        asha.invite(ravi.username);
        ravi.send("POST", "/api/profiles/" + asha.profile + "/join", null);
        ravi.open("Home");
        asha.addExpense("Index fund SIP", "SAVINGS", "200.50", "2025-01-03");
        ravi.addExpense("Fixed deposit", "SAVINGS", "100", "2025-02-01");
        asha.addExpense("Sold some of the fund", "SAVINGS_OUT", "40", "2025-02-02");
        ravi.addExpense("Food", "GROCERIES", "900", "2025-02-03");
        asha.addExpense("Index fund SIP", "SAVINGS", "50", "2026-01-03");
        asha.profile = null;
        asha.addExpense("Only mine", "SAVINGS", "5", "2025-01-03");

        assertThat(ravi.get("/api/contributions").body().get("ledger").valueStream()
            .map(line -> line.get("year").asInt() + " " + nameOf(line.get("by")) + " " + plain(line.get("invested"))))
            .containsExactly("2025 asha 160.5", "2025 ravi 100", "2026 asha 50");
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
    void yearsThatAreOverKeepTheirTargetAndWhatBecameOfIt() {
        Browser browser = loggedInBrowser();
        browser.setTarget(2026, "400000");
        assertThat(pastTargets(browser.get("/api/targets"))).isEmpty();
        assertThat(pastTargets(browser.setPastTarget(2024, "200000", "0"))).containsExactly("2024: 0.00 of 200000.00");
        assertThat(pastTargets(browser.setPastTarget(2025, "300000", "310000.50")))
            .containsExactly("2025: 310000.50 of 300000.00", "2024: 0.00 of 200000.00");
        browser.setPastTarget(2025, "300000", "290000"); // still the same target
        assertThat(targets(browser.setPastTarget(2024, "250000", "180000"))).containsExactly("2026: 400000.00");

        now = Instant.parse("2027-01-01T00:00:01Z"); // this year's target goes there by itself
        assertThat(pastTargets(browser.get("/api/targets")))
            .containsExactly("2026: - of 400000.00", "2025: 290000.00 of 300000.00", "2024: 180000.00 of 250000.00");
        browser.setPastTarget(2026, "400000", "420000");
        browser.send("DELETE", "/api/targets/2024", null);
        assertThat(pastTargets(browser.send("DELETE", "/api/targets/2024", null)))
            .containsExactly("2026: 420000.00 of 400000.00", "2025: 290000.00 of 300000.00");
        assertThat(history(browser.get("/api/targets"))).containsExactly(
            "2027-01-01T00:00:01Z REMOVED 2024 250000.00 - -",
            "2026-03-10T06:00:00Z CHANGED 2024 200000.00 2024 250000.00",
            "2026-03-10T06:00:00Z ADDED - - 2025 300000.00",
            "2026-03-10T06:00:00Z ADDED - - 2024 200000.00",
            "2026-03-10T06:00:00Z ADDED - - 2026 400000.00");
        assertThat(pastTargets(loggedInBrowser().get("/api/targets"))).isEmpty(); // nobody else can see it
    }

    @Test
    void rejectsInvalidPastTargets() {
        Browser browser = loggedInBrowser();
        for (int year : List.of(1999, 2026, 2027)) {
            assertThat(browser.setPastTarget(year, "5", "5").fieldError("year")).isEqualTo("Choose a year from 2000 to 2025");
        }
        Map.of(
            "-1", "Enter zero or more",
            "10000000000", "Enter less than 1,000 crores",
            "1.005", "Use at most 2 decimal places"
        ).forEach((worth, message) ->
            assertThat(browser.setPastTarget(2025, "5", worth).fieldError("worth")).as(worth).isEqualTo(message));
        assertThat(browser.setPastTarget(2025, "0", "5").fieldError("amount")).isEqualTo("Enter an amount above zero");
        Response empty = browser.send("PUT", "/api/targets/past/2025", Map.of());
        assertThat(empty.fieldError("amount")).isEqualTo("Enter an amount");
        assertThat(empty.fieldError("worth")).isEqualTo("Enter an amount");
        assertThat(pastTargets(browser.get("/api/targets"))).isEmpty();
    }

    @Test
    void whatTheBrokersHadWhenAYearEndedIsKept() {
        PortfolioTargetService service = context.getBean(PortfolioTargetService.class);
        Browser early = loggedInBrowser();
        Browser late = loggedInBrowser();
        now = Instant.parse("2026-12-29T18:00:00Z");
        early.setTarget(2026, "25000");
        late.setTarget(2026, "25000");
        early.connect("DHAN", BROKERS.newToken());
        service.keepResults(); // the year is not over yet
        assertThat(pastTargets(early.get("/api/targets"))).isEmpty();

        now = Instant.parse("2027-01-05T08:00:00Z"); // when the computer was turned on again
        service.keepResults();
        BROKERS.priceOfReliance = "1600";
        assertThat(early.send("POST", "/api/brokers/DHAN/read", null).status()).isEqualTo(200);
        late.connect("DHAN", BROKERS.newToken()); // nobody knows what was there before
        service.keepResults();
        assertThat(pastTargets(early.get("/api/targets"))).containsExactly("2026: 27188.53 of 25000.00");
        assertThat(pastTargets(late.get("/api/targets"))).containsExactly("2026: - of 25000.00");

        early.setPastTarget(2026, "25000", "27000"); // corrected
        now = Instant.parse("2028-01-01T00:00:01Z");
        service.keepResults();
        assertThat(pastTargets(early.get("/api/targets"))).hasSize(2).last().isEqualTo("2026: 27000.00 of 25000.00");
        assertThat(pastTargets(late.get("/api/targets"))).hasSize(2).first().asString().startsWith("2027: ").endsWith(" of -");
    }

    @Test
    void whatEveryoneInAJointProfileHadWhenAYearEndedIsKept() {
        PortfolioTargetService service = context.getBean(PortfolioTargetService.class);
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        asha.createProfile("Home");
        asha.invite(ravi.username);
        ravi.send("POST", "/api/profiles/" + asha.profile + "/join", null);
        ravi.open("Home");
        now = Instant.parse("2026-12-29T18:00:00Z");
        service.keepResults();
        asha.setTarget(2026, "25000");
        asha.connect("DHAN", BROKERS.newToken());
        asha.addMine();
        ravi.connect("GROWW", BROKERS.newToken()); // he does not add it, so it does not count
        asha.addExpense("To Dhan", "SAVINGS", "500", "2026-12-20"); // it is in there already
        ravi.addExpense("Fixed deposit", "SAVINGS", "1000", "2026-12-20");
        ravi.addExpense("Needed some of it", "SAVINGS_OUT", "100", "2026-12-31");
        ravi.addExpense("Fixed deposit", "SAVINGS", "70", "2027-01-01");

        now = Instant.parse("2027-01-01T00:00:01Z");
        service.keepResults();
        assertThat(pastTargets(ravi.get("/api/targets"))).containsExactly("2026: 28088.53 of 25000.00");
        asha.profile = null;
        assertThat(pastTargets(asha.get("/api/targets"))).containsExactly("2026: 27188.53 of -");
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
    void aJointProfileIsKeptByEveryoneInIt() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        asha.addExpense("Only mine", "OTHER", "5", "2025-04-01");

        assertThat(profiles(asha.createProfile(" Home "))).containsExactly(" of asha: asha", "Home of asha: asha");
        assertThat(profiles(asha.invite(" " + ravi.username.toUpperCase(Locale.ROOT)))).last().isEqualTo("Home of asha: asha, (ravi)");
        assertThat(profiles(ravi.get("/api/profiles"))).containsExactly(" of ravi: ravi");
        JsonNode invitation = ravi.get("/api/profiles").body().get("invitations").get(0);
        assertThat(invitation.get("name").asString()).isEqualTo("Home");
        assertThat(invitation.get("from").asString()).isEqualTo(asha.username);
        Response joined = ravi.send("POST", "/api/profiles/" + invitation.get("id").asLong() + "/join", null);
        assertThat(profiles(joined)).containsExactly(" of ravi: ravi", "Home of asha: asha, ravi");
        assertThat(joined.body().get("invitations")).isEmpty();

        ravi.open("Home");
        Response rent = asha.addExpense("Rent", "HOUSING", "18000", "2025-04-01");
        Response food = ravi.addExpense("Food", "GROCERIES", "900", "2025-04-02");
        Response salary = asha.addIncome("Salary", "50000", "2025-04-03");
        assertThat(entries(asha, 2025)).isEqualTo(entries(ravi, 2025))
            .containsExactly("2025-04-01 Rent 18000", "2025-04-02 Food 900", "2025-04-03 Salary 50000");
        assertThat(people(asha, 2025)).containsExactly("asha", "ravi", "asha");

        // Everyone can change what the others wrote down. It still belongs to the same person.
        String path = "/api/expenses/" + rent.body().get("id").asLong();
        Response changed = ravi.send("PUT", path, expense("Rent and water", "HOUSING", "18500", "2025-04-01"));
        assertThat(changed.status()).isEqualTo(200);
        assertThat(nameOf(changed.body().get("by"))).isEqualTo("asha");
        assertThat(asha.send("DELETE", "/api/expenses/" + food.body().get("id").asLong(), null).status()).isEqualTo(204);
        assertThat(ravi.send("PUT", "/api/income/" + salary.body().get("id").asLong(), income("Pay", "51000", "2025-04-03")).status())
            .isEqualTo(200);
        assertThat(entries(asha, 2025)).containsExactly("2025-04-01 Rent and water 18500", "2025-04-03 Pay 51000");
        assertThat(asha.get("/api/years/2025").body()).isEqualTo(ravi.get("/api/years/2025").body());
        assertThat(ravi.get("/api/years").body().get(0).get("total").decimalValue()).isEqualByComparingTo("18500");
        assertThat(openingBalance(ravi, 2026)).isEqualByComparingTo("32500");

        // Targets, too. Their history says who it was.
        asha.setTarget(2026, "100000");
        ravi.setTarget(2026, "120000");
        assertThat(targets(asha.send("DELETE", "/api/targets/2026", null))).isEmpty();
        assertThat(ravi.get("/api/targets").body().get("targetHistory").valueStream().map(line -> nameOf(line.get("by"))))
            .containsExactly("asha", "ravi", "asha");

        // None of it is in the ledgers they keep for themselves, and the other way round.
        asha.profile = null;
        ravi.profile = null;
        assertThat(entries(asha, 2025)).containsExactly("2025-04-01 Only mine 5");
        assertThat(entries(ravi, 2025)).isEmpty();
        assertThat(ravi.get("/api/years").body()).isEmpty();
        assertThat(ravi.get("/api/targets").body().get("targetHistory")).isEmpty();
        assertThat(asha.send("PUT", path, expense("Mine now", "OTHER", "1", "2025-04-01")).status()).isEqualTo(404);
        assertThat(asha.send("DELETE", path, null).status()).isEqualTo(404);
    }

    @Test
    void nobodyElseGetsIntoAJointProfile() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        Browser meera = loggedInBrowser("meera");
        asha.createProfile("Home");
        asha.invite(ravi.username);
        asha.invite(meera.username);
        asha.setTarget(2026, "100000");
        String rent = "/api/expenses/" + asha.addExpense("Rent", "HOUSING", "18000", "2025-04-01").body().get("id").asLong();
        String salary = "/api/income/" + asha.addIncome("Salary", "50000", "2025-04-03").body().get("id").asLong();

        Runnable raviIsKeptOut = () -> {
            ravi.profile = asha.profile;
            for (Response refused : List.of(
                    ravi.get("/api/expenses?year=2025"), ravi.get("/api/income?year=2025"), ravi.get("/api/years"),
                    ravi.get("/api/years/2025"), ravi.get("/api/targets"),
                    ravi.addExpense("Tea", "GROCERIES", "20", "2025-04-04"), ravi.addIncome("Gift", "20", "2025-04-04"),
                    ravi.send("PUT", rent, expense("Mine now", "OTHER", "1", "2025-04-01")), ravi.send("DELETE", rent, null),
                    ravi.send("PUT", salary, income("Mine now", "1", "2025-04-01")), ravi.send("DELETE", salary, null),
                    ravi.setTarget(2026, "5"), ravi.setPastTarget(2025, "5", "5"),
                    ravi.send("DELETE", "/api/targets/2026", null),
                    ravi.get("/api/contributions"), ravi.addMine(), ravi.takeMineOut(),
                    ravi.get("/api/pace"), ravi.addMyPace(), ravi.takeMyPaceOut(),
                    ravi.invite(newUsername()), ravi.send("DELETE", ravi.memberPath(meera.username), null),
                    ravi.send("PUT", "/api/profiles/" + asha.profile, Map.of("name", "Mine")),
                    ravi.send("DELETE", "/api/profiles/" + asha.profile, null))) {
                assertThat(refused.status()).isEqualTo(404);
            }
            ravi.profile = null;
            assertThat(ravi.send("PUT", rent, expense("Mine now", "OTHER", "1", "2025-04-01")).status()).isEqualTo(404);
            assertThat(ravi.send("DELETE", salary, null).status()).isEqualTo(404);
        };
        String join = "/api/profiles/" + asha.profile + "/join";

        raviIsKeptOut.run(); // as long as he has not said yes
        assertThat(ravi.send("DELETE", asha.memberPath(ravi.username), null).status()).isEqualTo(200); // no, thanks
        assertThat(ravi.get("/api/profiles").body().get("invitations")).isEmpty();
        assertThat(ravi.send("POST", join, null).status()).isEqualTo(404);
        raviIsKeptOut.run();

        asha.invite(ravi.username);
        assertThat(ravi.send("POST", join, null).status()).isEqualTo(200);
        ravi.open("Home");
        ravi.addExpense("Food", "GROCERIES", "900", "2025-04-02");
        assertThat(profiles(ravi.send("DELETE", asha.memberPath(ravi.username), null))).containsExactly(" of ravi: ravi"); // he leaves
        raviIsKeptOut.run();

        asha.invite(ravi.username);
        ravi.send("POST", join, null);
        assertThat(profiles(asha.send("DELETE", asha.memberPath(ravi.username), null))).last().isEqualTo("Home of asha: asha, (meera)");
        raviIsKeptOut.run();

        assertThat(entries(asha, 2025)).containsExactly("2025-04-01 Rent 18000", "2025-04-02 Food 900", "2025-04-03 Salary 50000");
        assertThat(people(asha, 2025)).containsExactly("asha", "ravi", "asha"); // his entries stay
        assertThat(targets(asha.get("/api/targets"))).containsExactly("2026: 100000.00");
        for (String nonsense : List.of("0", "-1", "Home", "", "99999999999999999999")) {
            assertThat(asha.get("/api/expenses?year=2025&profile=" + nonsense).status()).as(nonsense).isEqualTo(404);
        }
    }

    @Test
    void onlyTheOwnerDecidesWhoIsInAJointProfile() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        Browser meera = loggedInBrowser("meera");
        asha.createProfile("Home");
        String home = "/api/profiles/" + asha.profile;
        for (Browser member : List.of(ravi, meera)) {
            asha.invite(member.username);
            member.send("POST", home + "/join", null);
            member.open("Home");
        }

        for (Response refused : List.of(
                ravi.invite(newUsername()),
                ravi.send("DELETE", ravi.memberPath(meera.username), null),
                ravi.send("DELETE", ravi.memberPath(asha.username), null),
                ravi.send("PUT", home, Map.of("name", "Mine")),
                ravi.send("DELETE", home, null),
                asha.send("DELETE", asha.memberPath(asha.username), null))) { // an owner can't leave
            assertThat(refused.status()).isEqualTo(404);
        }
        assertThat(profiles(ravi.get("/api/profiles"))).last().isEqualTo("Home of asha: asha, ravi, meera");

        assertThat(profiles(asha.send("PUT", home, Map.of("name", "Our home")))).last().isEqualTo("Our home of asha: asha, ravi, meera");
        ravi.addExpense("Food", "GROCERIES", "900", "2025-04-02");
        assertThat(profiles(asha.send("DELETE", home, null))).containsExactly(" of asha: asha");
        assertThat(profiles(ravi.get("/api/profiles"))).containsExactly(" of ravi: ravi");
        assertThat(ravi.get("/api/expenses?year=2025").status()).isEqualTo(404);

        // Nobody can do any of this to the ledger that someone keeps for themselves.
        long own = asha.get("/api/profiles").body().get("profiles").get(0).get("id").asLong();
        for (Response refused : List.of(
                asha.send("PUT", "/api/profiles/" + own, Map.of("name", "Mine")),
                asha.send("DELETE", "/api/profiles/" + own, null),
                asha.send("DELETE", "/api/profiles/" + own + "/members/" + asha.username, null),
                asha.send("POST", "/api/profiles/" + own + "/members", Map.of("username", ravi.username)))) {
            assertThat(refused.status()).isEqualTo(404);
        }
    }

    @Test
    void anEntryCanBelongToAnyoneInTheProfile() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        Browser meera = loggedInBrowser("meera");
        asha.createProfile("Home");
        String join = "/api/profiles/" + asha.profile + "/join";
        asha.invite(ravi.username);
        ravi.send("POST", join, null);
        asha.invite(meera.username); // she has not answered

        Response rent = asha.send("POST", "/api/expenses", with(expense("Rent", "HOUSING", "18000", "2025-04-01"), "by", ravi.username));
        assertThat(rent.status()).isEqualTo(201);
        assertThat(nameOf(rent.body().get("by"))).isEqualTo("ravi");
        Response salary = asha.send("POST", "/api/income", with(income("Salary", "50000", "2025-04-03"), "by", ravi.username));
        assertThat(nameOf(salary.body().get("by"))).isEqualTo("ravi");
        String path = "/api/expenses/" + rent.body().get("id").asLong();
        assertThat(asha.send("PUT", path, with(expense("Rent", "HOUSING", "18000", "2025-04-01"), "by", asha.username)).status()).isEqualTo(200);
        assertThat(people(asha, 2025)).containsExactly("asha", "ravi");

        for (String nobody : List.of(meera.username, loggedInBrowser().username, newUsername(), "")) {
            Response refused = asha.send("POST", "/api/expenses", with(expense("Tea", "GROCERIES", "20", "2025-04-04"), "by", nobody));
            assertThat(refused.status()).isEqualTo(400);
            assertThat(refused.fieldError("by")).isEqualTo("Choose someone in this profile");
        }

        // Someone who has left keeps their entries, but gets no new ones.
        ravi.send("DELETE", asha.memberPath(ravi.username), null);
        path = "/api/income/" + salary.body().get("id").asLong();
        assertThat(asha.send("PUT", path, with(income("Pay", "51000", "2025-04-03"), "by", ravi.username)).status()).isEqualTo(200);
        assertThat(people(asha, 2025)).containsExactly("asha", "ravi");
        assertThat(asha.send("POST", "/api/income", with(income("Pay", "1", "2025-05-03"), "by", ravi.username)).status()).isEqualTo(400);
        asha.profile = null;
        assertThat(asha.send("POST", "/api/income", with(income("Pay", "1", "2025-05-03"), "by", ravi.username)).status()).isEqualTo(400);
    }

    @Test
    void anInvitationNeedsAUsernameThatExists() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        demoAccount();
        asha.createProfile("Home");
        assertThat(asha.invite("  ").fieldError("username")).isEqualTo("Enter a username");
        assertThat(asha.invite(newUsername()).fieldError("username")).isEqualTo("Nobody has this username");
        assertThat(asha.invite(ravi.email).fieldError("username")).isEqualTo("Nobody has this username");
        assertThat(asha.invite(asha.username).fieldError("username")).isEqualTo("That is your own username");
        assertThat(asha.invite("demo").fieldError("username")).isEqualTo("The demo account can’t join anyone");

        assertThat(asha.invite(ravi.username).status()).isEqualTo(200);
        assertThat(asha.invite(ravi.username).fieldError("username")).isEqualTo(ravi.username + " is invited already");
        ravi.send("POST", "/api/profiles/" + asha.profile + "/join", null);
        assertThat(ravi.send("POST", "/api/profiles/" + asha.profile + "/join", null).status()).isEqualTo(200); // twice does no harm
        assertThat(asha.invite(ravi.username).fieldError("username")).isEqualTo(ravi.username + " is in this profile already");

        for (int people = 3; people <= 10; people++) {
            assertThat(asha.invite(loggedInBrowser().username).status()).isEqualTo(200);
        }
        assertThat(asha.invite(loggedInBrowser().username).fieldError("username")).isEqualTo("There is room for 10 people in a joint profile");
    }

    @Test
    void aJointProfileNeedsANameOfItsOwn() {
        Browser asha = loggedInBrowser("asha");
        for (String empty : List.of("", " ")) {
            assertThat(asha.createProfile(empty).fieldError("name")).isEqualTo("Enter a name");
        }
        assertThat(asha.createProfile("x".repeat(41)).fieldError("name")).isEqualTo("Use 40 characters or fewer");
        assertThat(asha.createProfile("Home").status()).isEqualTo(201);
        assertThat(asha.createProfile("Home ").fieldError("name")).isEqualTo("You already have a joint profile with this name");
        asha.createProfile("Trip");
        Response taken = asha.send("PUT", "/api/profiles/" + asha.profile, Map.of("name", "Home"));
        assertThat(taken.fieldError("name")).isEqualTo("You already have a joint profile with this name");
        assertThat(asha.send("PUT", "/api/profiles/" + asha.profile, Map.of("name", "Trip")).status()).isEqualTo(200);

        for (int number = 3; number <= 10; number++) {
            assertThat(asha.createProfile("Number " + number).status()).isEqualTo(201);
        }
        assertThat(asha.createProfile("Number 11").fieldError("name")).startsWith("You have 10 joint profiles");
        assertThat(loggedInBrowser().createProfile("Home").status()).isEqualTo(201); // someone else can use the same name
    }

    @Test
    void everyChangeOfAProfileShows() {
        Browser asha = loggedInBrowser("asha");
        asha.createProfile("Home");
        long before = revision(asha);
        asha.get("/api/expenses?year=2025");
        asha.addExpense("Tea", "GROCERIES", "0", "2025-04-04");
        asha.send("DELETE", "/api/expenses/0", null);
        assertThat(revision(asha)).isEqualTo(before);

        String tea = "/api/expenses/" + asha.addExpense("Tea", "GROCERIES", "20", "2025-04-04").body().get("id").asLong();
        assertThat(revision(asha)).isEqualTo(before + 1);
        asha.send("PUT", tea, expense("Tea", "GROCERIES", "25", "2025-04-04"));
        assertThat(revision(asha)).isEqualTo(before + 2);
        asha.send("DELETE", tea, null);
        assertThat(revision(asha)).isEqualTo(before + 3);
        String gift = "/api/income/" + asha.addIncome("Gift", "20", "2025-04-04").body().get("id").asLong();
        assertThat(revision(asha)).isEqualTo(before + 4);
        asha.send("PUT", gift, income("Gift", "25", "2025-04-04"));
        assertThat(revision(asha)).isEqualTo(before + 5);
        asha.send("DELETE", gift, null);
        assertThat(revision(asha)).isEqualTo(before + 6);
        asha.setTarget(2026, "5000");
        assertThat(revision(asha)).isEqualTo(before + 7);
        asha.setTarget(2026, "5000"); // saved without a change
        assertThat(revision(asha)).isEqualTo(before + 7);
        asha.send("DELETE", "/api/targets/2026", null);
        assertThat(revision(asha)).isEqualTo(before + 8);
        asha.addMine();
        asha.addMine(); // the second time changes nothing
        assertThat(revision(asha)).isEqualTo(before + 9);
        asha.takeMineOut();
        asha.takeMineOut();
        assertThat(revision(asha)).isEqualTo(before + 10);
        asha.addMyPace();
        asha.addMyPace();
        assertThat(revision(asha)).isEqualTo(before + 11);
        asha.takeMyPaceOut();
        asha.takeMyPaceOut();
        assertThat(revision(asha)).isEqualTo(before + 12);
    }

    @Test
    void theAverageMonthIsThatOfTheLastTwelveFullOnes() {
        Browser browser = loggedInBrowser(); // today is 10 March 2026
        assertThat(browser.get("/api/pace").body().get("added")).isEmpty();
        assertThat(browser.get("/api/pace").body().get("mine").isNull()).isTrue();
        assertThat(paceOfLedger(browser)).isEqualTo("invests 0 in 0, keeps 0 in 0, 0 this month");

        browser.addIncome("Salary", "500", "2026-03-01");
        browser.addExpense("Rent", "HOUSING", "100.50", "2026-03-02");
        browser.addExpense("SIP", "SAVINGS", "90", "2026-03-31");
        browser.addExpense("Much later", "SAVINGS", "9999", "2026-04-01");
        assertThat(paceOfLedger(browser)).isEqualTo("invests 90 in 0, keeps 399.5 in 0, 90 this month");

        browser.addIncome("Bonus", "1000", "2025-12-31");
        browser.addExpense("Rent", "HOUSING", "250", "2026-02-01");
        assertThat(paceOfLedger(browser)).isEqualTo("invests 90 in 0, keeps 750 in 3, 90 this month"); // since December

        browser.addExpense("SIP", "SAVINGS", "700", "2026-02-07");
        browser.addExpense("Back again", "SAVINGS_OUT", "100", "2026-02-20");
        assertThat(paceOfLedger(browser)).isEqualTo("invests 600 in 1, keeps 750 in 3, 90 this month");
        browser.addExpense("SIP", "SAVINGS", "1200", "2025-03-01");
        browser.addExpense("Too long ago", "SAVINGS", "9999", "2025-02-28");
        browser.addExpense("Too long ago", "HOUSING", "9999", "2025-02-28");
        assertThat(paceOfLedger(browser)).isEqualTo("invests 1800 in 12, keeps 750 in 3, 90 this month");
    }

    @Test
    void theOthersInAJointProfileSeeAnAverageMonthOnceItIsAdded() {
        Browser asha = loggedInBrowser("asha");
        Browser ravi = loggedInBrowser("ravi");
        Browser meera = loggedInBrowser("meera");
        asha.addIncome("Salary", "1000", "2026-02-01");
        asha.addExpense("Rent", "HOUSING", "400", "2026-02-03");
        asha.addExpense("SIP", "SAVINGS", "300", "2026-02-05");
        ravi.addExpense("Tea", "EATING_OUT", "20", "2026-03-01");
        asha.createProfile("Home");
        asha.invite(ravi.username);
        asha.invite(meera.username);
        String join = "/api/profiles/" + asha.profile + "/join";
        ravi.send("POST", join, null);
        ravi.open("Home");
        meera.profile = asha.profile; // she has not said yes
        asha.addExpense("Curtains", "HOUSING", "100", "2026-01-10");

        String ashas = "asha invests 300 in 1, keeps 600 in 1, 0 this month";
        assertThat(paceOfLedger(ravi)).isEqualTo("invests 0 in 0, keeps -100 in 2, 0 this month");
        assertThat(paceOf(ravi.get("/api/pace").body().get("mine"))).isEqualTo("invests 0 in 0, keeps -20 in 0, 0 this month");
        assertThat("asha " + paceOf(asha.get("/api/pace").body().get("mine"))).isEqualTo(ashas);
        assertThat(addedPaces(ravi.get("/api/pace"))).isEmpty();

        long before = revision(ravi);
        assertThat(addedPaces(asha.addMyPace())).containsExactly(ashas);
        assertThat(addedPaces(asha.addMyPace())).containsExactly(ashas); // once is enough
        assertThat(addedPaces(ravi.get("/api/pace"))).containsExactly(ashas);
        assertThat(revision(ravi)).isEqualTo(before + 1);
        assertThat(paceOfLedger(ravi)).isEqualTo("invests 0 in 0, keeps -100 in 2, 0 this month"); // that is told apart
        assertThat(added(ravi.get("/api/contributions"))).isEmpty(); // what is at her brokers is another matter

        for (Long somewhereElse : Arrays.asList(asha.profile, null)) { // in a ledger of one's own there is nobody to show it to
            meera.profile = somewhereElse;
            assertThat(meera.addMyPace().status()).isEqualTo(404);
        }
        assertThat(addedPaces(ravi.takeMyPaceOut())).containsExactly(ashas); // everyone only takes out their own
        assertThat(addedPaces(asha.takeMyPaceOut())).isEmpty();
        assertThat(revision(ravi)).isEqualTo(before + 2);

        ravi.addMyPace();
        assertThat(addedPaces(asha.get("/api/pace"))).containsExactly("ravi invests 0 in 0, keeps -20 in 0, 0 this month");
        ravi.send("DELETE", ravi.memberPath(ravi.username), null); // he leaves, and comes back without it
        assertThat(addedPaces(asha.get("/api/pace"))).isEmpty();
        asha.invite(ravi.username);
        ravi.send("POST", join, null);
        assertThat(addedPaces(ravi.get("/api/pace"))).isEmpty();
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
            visitor.open("Home");
            assertThat(people(visitor, 2026)).contains("user", "priya.user").hasSizeGreaterThan(150);
            assertThat(targets(visitor.get("/api/targets"))).containsExactly("2026: 160000.00", "2030: 400000.00");
            assertThat(openingBalance(visitor, 2024)).isEqualByComparingTo("8000");
            visitor.profile = null;
            assertThat(openingBalance(visitor, 2024)).isEqualByComparingTo("25000");
            assertThat(targets(visitor.get("/api/targets"))).containsExactly("2026: 350000.00", "2030: 500000.00");
            assertThat(history(visitor.get("/api/targets"))).containsExactly(
                "2026-12-07T21:26:00Z CHANGED 2030 450000.00 2030 500000.00",
                "2026-11-13T13:31:00Z ADDED - - 2030 450000.00",
                "2026-07-09T09:47:00Z CHANGED 2026 300000.00 2026 350000.00",
                "2026-01-20T20:12:00Z ADDED - - 2026 300000.00",
                "2025-01-05T20:12:00Z ADDED - - 2025 280000.00",
                "2024-01-05T20:12:00Z ADDED - - 2024 260000.00");
            assertThat(pastTargets(visitor.get("/api/targets")))
                .containsExactly("2025: 293000.00 of 280000.00", "2024: 248000.00 of 260000.00");
            assertThat(monthly(visitor)).hasSize(6).contains("House rent 18500 on 1 from 2026-12: 2026-12 18500 paid 2026-12-01",
                "Phone EMI 999 on 10 from 2026-12: 2026-12 999 paid 2026-12-10",
                "Society maintenance 1500 on 28 from 2026-12: ");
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
            assertThat(history(visitor.get("/api/targets"))).hasSize(7).first().asString().endsWith("ADDED - - 2027 387500.00");
            assertThat(pastTargets(visitor.get("/api/targets"))).containsExactly("2026: 338000.00 of 350000.00",
                "2025: 293000.00 of 280000.00", "2024: 248000.00 of 260000.00");
            assertThat(monthly(visitor)).hasSize(6).contains(
                "House rent 19500 on 1 from 2026-12: 2026-12 18500 paid 2026-12-01, 2027-01 19500 paid 2027-01-01, "
                    + "2027-02 19500 paid 2027-02-01, 2027-03 19500 paid 2027-03-01",
                "Society maintenance 1500 on 28 from 2026-12: 2026-12 1500 paid 2026-12-28, 2027-01 1500 paid 2027-01-28, "
                    + "2027-02 1500 paid 2027-02-28");
        }
        assertThat(monthly(browser)).isEqualTo(monthly(other)).filteredOn(item -> item.startsWith("Electricity bill"))
            .allMatch(item -> item.split(" paid ").length == 5);

        // The joint profile gets its entries in the same way.
        browser.open("Home");
        other.open("Home");
        for (int year = 2024; year <= 2027; year++) {
            assertThat(entries(browser, year)).isNotEmpty().isEqualTo(entries(other, year));
            assertThat(people(browser, year)).isEqualTo(people(other, year));
        }
        assertThat(monthly(browser)).hasSize(6).isEqualTo(monthly(other));
        assertThat(entries(browser, 2027)).contains("2027-01-01 Monthly share 32000", "2027-03-10 Broadband 999")
            .noneMatch(entry -> entry.startsWith("2027-04"));
        assertThat(targets(other.get("/api/targets"))).containsExactly("2027: 220000.00", "2030: 400000.00");
        assertThat(pastTargets(other.get("/api/targets")))
            .containsExactly("2026: - of 160000.00", "2025: - of 100000.00", "2024: - of 50000.00");
    }

    /** The class only runs in development. Every new one is like starting the app again. */
    private DemoData demoData(String email) {
        return new DemoData(context.getBean(UserService.class), context.getBean(UserAccountRepository.class),
            context.getBean(ProfileService.class), context.getBean(ExpenseRepository.class),
            context.getBean(MonthlyExpenseService.class), context.getBean(IncomeRepository.class),
            context.getBean(OpeningBalances.class), context.getBean(PortfolioTargetService.class),
            context.getBean(TransactionTemplate.class), clock, email, PASSWORD);
    }

    /** What a year's ledger says, such as "2027-01-01 House rent 19500". */
    private static List<String> entries(Browser browser, int year) {
        return Stream.of("expenses", "income")
            .flatMap(kind -> browser.get("/api/" + kind + "?year=" + year).body().valueStream())
            .map(entry -> entry.path("spentOn").asString("") + entry.path("receivedOn").asString("") + " "
                + entry.get("description").asString() + " " + entry.get("amount").decimalValue().toBigInteger())
            .toList();
    }

    /** The monthly expenses, such as "Rent 18500 on 5 from 2026-03 to 2026-08: 2026-03 18500 paid 2026-03-05, 2026-04 19000". */
    private static List<String> monthly(Browser browser) {
        Response response = browser.get("/api/monthly");
        assertThat(response.status()).isEqualTo(200);
        return response.body().valueStream()
            .map(item -> item.get("description").asString() + " " + plain(item.get("amount")) + " on " + item.get("dueDay").asInt()
                + " from " + item.get("firstMonth").asString()
                + (item.get("lastMonth").isNull() ? "" : " to " + item.get("lastMonth").asString())
                + item.get("months").valueStream()
                    .map(month -> month.get("month").asString() + " " + plain(month.get("amount"))
                        + (month.get("paidOn").isNull() ? "" : " paid " + month.get("paidOn").asString()))
                    .collect(Collectors.joining(", ", ": ", "")))
            .toList();
    }

    /** What the Android app shows on a day, if the last day that it has asked on is another one. */
    private List<String> newsOn(String day, String last, Browser browser) {
        now = Instant.parse(day + "T06:00:00Z");
        JsonNode news = browser.get("/api/reminders/news" + (last == null ? "" : "?since=" + last)).body();
        assertThat(news.get("day").asString()).isEqualTo(day);
        return news.get("notes").valueStream()
            .map(note -> Stream.of("topic", "title", "text", "path").map(part -> note.get(part).asString())
                .collect(Collectors.joining(" | ")))
            .toList();
    }

    /** What a phone gets on a day. It forgets that afterwards. */
    private List<String> remindedOn(String day, Phone phone) {
        now = Instant.parse(day + "T06:00:00Z");
        phone.messages.clear();
        context.getBean(ReminderService.class).remind();
        return heard(phone);
    }

    /** The messages on a phone, such as "own: Rent 18500 on 2026-03-05, Gym 1200 on 2026-03-06 (2, 19700)". */
    private static List<String> heard(Phone phone) {
        return phone.messages.stream().map(message -> {
            String payments = message.get("payments").valueStream()
                .map(payment -> payment.get("title").asString() + " " + plain(payment.get("amount")) + " on " + payment.get("dueOn").asString())
                .collect(Collectors.joining(", "));
            if (message.get("welcome").asBoolean()) {
                return "welcome: " + payments;
            }
            String profile = message.get("profile").isNull() ? "own" : message.get("profile").asLong() + " " + message.get("name").asString();
            return profile + ": " + payments + " (" + message.get("count").asInt() + ", " + plain(message.get("total")) + ")";
        }).toList();
    }

    private static String plain(JsonNode amount) {
        return amount.decimalValue().stripTrailingZeros().toPlainString();
    }

    private static BigDecimal spentIn(Browser browser, int year) {
        return browser.get("/api/years/" + year).body().get("total").decimalValue();
    }

    /** The targets in an answer, such as "2026: 400000.00". */
    private static List<String> targets(Response response) {
        assertThat(response.status()).isEqualTo(200);
        return response.body().get("targets").valueStream()
            .map(target -> target.get("year").asInt() + ": " + target.get("amount").decimalValue().setScale(2))
            .toList();
    }

    /** The years that are over in an answer, such as "2025: 310000.00 of 300000.00", with "-" for what is not known. */
    private static List<String> pastTargets(Response response) {
        assertThat(response.status()).isEqualTo(200);
        return response.body().get("pastTargets").valueStream()
            .map(past -> past.get("year").asInt() + ": " + inRupees(past.get("worth")) + " of " + inRupees(past.get("amount")))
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

    /** The profiles in an answer, such as "Home of asha: asha, (ravi)" if ravi has not joined yet. One's own has no name. */
    private static List<String> profiles(Response response) {
        assertThat(response.status()).isBetween(200, 201);
        return response.body().get("profiles").valueStream()
            .map(profile -> profile.get("name").asString() + " of " + nameOf(profile.get("owner")) + ": "
                + profile.get("members").valueStream()
                    .map(member -> String.format(member.get("joined").asBoolean() ? "%s" : "(%s)", nameOf(member.get("username"))))
                    .collect(Collectors.joining(", ")))
            .toList();
    }

    /** Those who added the money at their brokers, such as "asha: Groww 14605.00 + 1500.25", with the shares before the cash. */
    private static List<String> added(Response response) {
        assertThat(response.status()).isEqualTo(200);
        return response.body().get("added").valueStream()
            .map(person -> nameOf(person.get("username")) + ": " + person.get("brokers").valueStream()
                .map(broker -> broker.get("label").asString() + " " + inRupees(broker.get("shares")) + " + " + inRupees(broker.get("cash")))
                .collect(Collectors.joining(", ")))
            .toList();
    }

    /** Whom the entries of a year belong to, in the order of {@link #entries}. */
    private static List<String> people(Browser browser, int year) {
        return Stream.of("expenses", "income")
            .flatMap(kind -> browser.get("/api/" + kind + "?year=" + year).body().valueStream())
            .map(entry -> nameOf(entry.get("by")))
            .toList();
    }

    /** The part of a username that says who it is. */
    private static String nameOf(JsonNode username) {
        return username.asString().split("-")[0];
    }

    /** Goes up with every change of the profile that is open. */
    private static long revision(Browser browser) {
        return browser.get("/api/profiles").body().get("profiles").valueStream()
            .filter(profile -> profile.get("id").asLong() == browser.profile)
            .findFirst().orElseThrow().get("revision").asLong();
    }

    private static String inRupees(JsonNode amount) {
        return amount.isNull() ? "-" : amount.decimalValue().setScale(2).toPlainString();
    }

    private Browser loggedInBrowser() {
        return loggedInBrowser("user");
    }

    /** The username begins with the name, for the tests with several people. */
    private Browser loggedInBrowser(String name) {
        Browser browser = new Browser();
        browser.username = newUsername(name);
        browser.email = browser.username + "@example.com";
        browser.register("Test user", browser.username, browser.email, PASSWORD);
        assertThat(browser.login(browser.email, PASSWORD).status()).isEqualTo(204);
        return browser;
    }

    /** There is only one for all the tests. The first that needs it creates it. */
    private Browser demoAccount() {
        Browser demo = new Browser();
        demo.register("Demo User", "demo", "demo@example.com", PASSWORD);
        assertThat(demo.login("demo@example.com", PASSWORD).status()).isEqualTo(204);
        return demo;
    }

    private static List<Response> atTheSameMoment(int times, Callable<Response> request) throws InterruptedException {
        try (ExecutorService people = Executors.newFixedThreadPool(times)) {
            return people.invokeAll(Collections.nCopies(times, request)).stream().map(Future::resultNow).toList();
        }
    }

    private static String newEmail() {
        return newUsername() + "@example.com";
    }

    private static String newUsername() {
        return newUsername("user");
    }

    private static String newUsername(String name) {
        return name + "-" + UUID.randomUUID().toString().substring(0, 18);
    }

    private static void assertMoney(JsonNode broker, String shares, String cash) {
        assertThat(broker.get("shares").decimalValue()).isEqualByComparingTo(shares);
        assertThat(broker.get("cash").decimalValue()).isEqualByComparingTo(cash);
    }

    private static String paceOfLedger(Browser browser) {
        return paceOf(browser.get("/api/pace").body().get("ledger"));
    }

    /** "asha invests 300 in 1, keeps 600 in 1, 0 this month": the totals, and in how many full months */
    private static List<String> addedPaces(Response paces) {
        return paces.body().get("added").valueStream()
            .map(item -> item.get("username").asString().replaceFirst("-.*", "") + " " + paceOf(item.get("pace")))
            .toList();
    }

    private static String paceOf(JsonNode pace) {
        JsonNode invested = pace.get("invested");
        JsonNode kept = pace.get("kept");
        return "invests %s in %d, keeps %s in %d, %s this month".formatted(plain(invested.get("total")), invested.get("months").asInt(),
            plain(kept.get("total")), kept.get("months").asInt(), plain(pace.get("soFar")));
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

    private static Map<String, String> with(Map<String, String> details, String field, String value) {
        Map<String, String> more = new HashMap<>(details);
        more.put(field, value);
        return more;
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
        private String username;
        private String email;
        private Long profile; // the joint one that is open, if any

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

        /** @param until the last month, or null if there is no end */
        Response addMonthly(String description, String category, String amount, String spentOn, String until) {
            Map<String, Object> details = new HashMap<>(expense(description, category, amount, spentOn));
            details.put("monthly", true);
            details.put("until", until);
            return send("POST", "/api/expenses", details);
        }

        long idOfMonthly(String description) {
            return get("/api/monthly").body().valueStream()
                .filter(item -> item.get("description").asString().equals(description))
                .findFirst().orElseThrow().get("id").asLong();
        }

        Response adjust(long id, String month, String amount, boolean andLater) {
            return send("PUT", "/api/monthly/" + id + "/" + month, Map.of("amount", amount, "andLater", andLater));
        }

        Response pay(long id, String month, String amount) {
            return send("PUT", "/api/monthly/" + id + "/" + month + "/payment", Map.of("amount", amount));
        }

        Response takeBack(long id, String month) {
            return send("DELETE", "/api/monthly/" + id + "/" + month + "/payment", null);
        }

        /** From this month on. */
        Response stop(long id, String month) {
            return send("DELETE", "/api/monthly/" + id + "/" + month, null);
        }

        Response addIncome(String description, String amount, String receivedOn) {
            return send("POST", "/api/income", income(description, amount, receivedOn));
        }

        Response changePassword(String currentPassword, String newPassword) {
            return send("PUT", "/api/auth/password", Map.of("currentPassword", currentPassword, "newPassword", newPassword));
        }

        /** Turns reminders on for a phone, on which this browser is. */
        Response turnOn(Phone phone) {
            return turnOn(phone.address(), phone.publicKey(), phone.secret());
        }

        Response turnOn(String address, String publicKey, String secret) {
            return send("PUT", "/api/reminders/devices", Map.of("endpoint", address, "keys", Map.of("p256dh", publicKey, "auth", secret)));
        }

        Response connect(String broker, String token) {
            return send("PUT", "/api/brokers/" + broker + "/token", Map.of("token", token));
        }

        Response connectWithKey(String key, String secret) {
            return send("PUT", "/api/brokers/GROWW/key", Map.of("key", key, "secret", secret));
        }

        /** Adds the money at one's own brokers to the joint profile that is open. */
        Response addMine() {
            return send("PUT", "/api/contributions/mine", null);
        }

        Response takeMineOut() {
            return send("DELETE", "/api/contributions/mine", null);
        }

        /** Lets the joint profile that is open count with one's own average month. */
        Response addMyPace() {
            return send("PUT", "/api/pace/mine", null);
        }

        Response takeMyPaceOut() {
            return send("DELETE", "/api/pace/mine", null);
        }

        Response setOpeningBalance(String amount) {
            return send("PUT", "/api/opening-balance", Map.of("amount", amount));
        }

        Response setTarget(int year, String amount) {
            return send("PUT", "/api/targets/" + year, Map.of("amount", amount));
        }

        Response setPastTarget(int year, String amount, String worth) {
            return send("PUT", "/api/targets/past/" + year, Map.of("amount", amount, "worth", worth));
        }

        /** Creates a joint profile and, if that works, opens it. */
        Response createProfile(String name) {
            Response response = send("POST", "/api/profiles", Map.of("name", name));
            if (response.status() == 201) {
                open(name.strip());
            }
            return response;
        }

        void open(String name) {
            profile = get("/api/profiles").body().get("profiles").valueStream()
                .filter(item -> item.get("name").asString().equals(name))
                .findFirst().orElseThrow().get("id").asLong();
        }

        /** Into the profile that is open. */
        Response invite(String username) {
            return send("POST", "/api/profiles/" + profile + "/members", Map.of("username", username));
        }

        String memberPath(String username) {
            return "/api/profiles/" + profile + "/members/" + username;
        }

        HttpCookie cookie(String name) {
            return cookies.getCookieStore().getCookies().stream()
                .filter(cookie -> cookie.getName().equals(name)).findFirst().orElse(null);
        }

        /** Whether the login is still there after the browser was closed and opened again. */
        boolean isRemembered() {
            return cookie("EXPENSE_SESSION").getMaxAge() > 0;
        }

        private HttpRequest.Builder request(String path) {
            if (profile != null && !path.contains("profile=")) {
                path += (path.contains("?") ? "&" : "?") + "profile=" + profile;
            }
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
