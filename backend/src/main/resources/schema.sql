-- The app's tables. Runs every time the backend starts; existing tables are left alone.
-- Login sessions live in SPRING_SESSION and SPRING_SESSION_ATTRIBUTES, which Spring creates itself.

CREATE TABLE IF NOT EXISTS users (
    id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(80)  NOT NULL,
    username      VARCHAR(30)  NOT NULL, -- without an @, so that nobody can take somebody else's email for it
    email         VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_users_username UNIQUE (username),
    CONSTRAINT uk_users_email UNIQUE (email)
);

-- Ledgers. Everyone has one for themselves, which has no name. The others are joint profiles, which belong to whoever created
-- them and which several people keep together.
CREATE TABLE IF NOT EXISTS profiles (
    id         BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    owner_id   BIGINT      NOT NULL,
    name       VARCHAR(40) NOT NULL,
    revision   BIGINT      NOT NULL DEFAULT 0, -- goes up with every change, so that the others find out about it
    created_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_profiles_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uk_profiles_name UNIQUE (owner_id, name)
);

-- Who is in a profile. The owner is, too.
CREATE TABLE IF NOT EXISTS profile_members (
    id         BIGINT    NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    invited_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    joined_at  TIMESTAMP NULL, -- not set for as long as the invitation is open
    CONSTRAINT fk_profile_members_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_profile_members_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uk_profile_members_user UNIQUE (profile_id, user_id)
);

-- The cash that was there before the first entry of a ledger. It is not income, because it came in earlier. A ledger without a line
-- here started with nothing.
CREATE TABLE IF NOT EXISTS opening_balances (
    profile_id BIGINT         NOT NULL PRIMARY KEY,
    amount     DECIMAL(12, 2) NOT NULL,
    created_at TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_opening_balances_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE,
    CONSTRAINT ck_opening_balances_amount CHECK (amount >= 0)
);

CREATE TABLE IF NOT EXISTS expenses (
    id          BIGINT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id  BIGINT         NOT NULL,
    user_id     BIGINT         NOT NULL, -- whose expense it is
    description VARCHAR(140)   NOT NULL, -- empty if the category says enough
    category    VARCHAR(30)    NOT NULL,
    amount      DECIMAL(12, 2) NOT NULL,
    spent_on    DATE           NOT NULL,
    created_at  TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_expenses_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_expenses_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_expenses_amount CHECK (amount > 0),
    INDEX ix_expenses_profile_date (profile_id, spent_on)
);

-- Expenses that come back every month, such as rent. They only say what to expect: money that was spent is in expenses. A month is
-- stored as its first day.
CREATE TABLE IF NOT EXISTS monthly_expenses (
    id          BIGINT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id  BIGINT         NOT NULL,
    user_id     BIGINT         NOT NULL, -- whose expense it is
    description VARCHAR(140)   NOT NULL, -- empty if the category says enough
    category    VARCHAR(30)    NOT NULL,
    amount      DECIMAL(12, 2) NOT NULL, -- for every month that has none of its own
    due_day     INT            NOT NULL, -- 1 to 31. A month that is too short for it has it on its last day.
    first_month DATE           NOT NULL,
    last_month  DATE           NULL, -- not set if there is no end
    created_at  TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_monthly_expenses_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_monthly_expenses_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_monthly_expenses_amount CHECK (amount > 0)
);

-- The months of a monthly expense that have an amount of their own, which are also all that are paid. For the others, the monthly
-- expense says it all.
CREATE TABLE IF NOT EXISTS monthly_payments (
    id                 BIGINT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    monthly_expense_id BIGINT         NOT NULL,
    due_month          DATE           NOT NULL,
    amount             DECIMAL(12, 2) NOT NULL, -- 0 if there is nothing to pay
    expense_id         BIGINT         NULL, -- set once it is paid
    created_at         TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_monthly_payments_monthly_expense FOREIGN KEY (monthly_expense_id) REFERENCES monthly_expenses (id) ON DELETE CASCADE,
    CONSTRAINT fk_monthly_payments_expense FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE SET NULL,
    CONSTRAINT uk_monthly_payments_month UNIQUE (monthly_expense_id, due_month),
    CONSTRAINT uk_monthly_payments_expense UNIQUE (expense_id),
    CONSTRAINT ck_monthly_payments_amount CHECK (amount >= 0)
);

CREATE TABLE IF NOT EXISTS income (
    id          BIGINT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id  BIGINT         NOT NULL,
    user_id     BIGINT         NOT NULL, -- who received it
    description VARCHAR(140)   NOT NULL,
    amount      DECIMAL(12, 2) NOT NULL,
    received_on DATE           NOT NULL,
    created_at  TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_income_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_income_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_income_amount CHECK (amount > 0),
    INDEX ix_income_profile_date (profile_id, received_on)
);

-- Accounts at brokers, which are nobody else's business, so they belong to no profile. The table contributions says who added the
-- amounts to one. The token is encrypted, and goes once the broker refuses it; the amounts stay as last read.
CREATE TABLE IF NOT EXISTS broker_accounts (
    id           BIGINT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id      BIGINT         NOT NULL,
    broker       VARCHAR(30)    NOT NULL,
    locked_token VARCHAR(8100),
    shares       DECIMAL(14, 2) NOT NULL,
    cash         DECIMAL(14, 2) NOT NULL,
    read_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_broker_accounts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uk_broker_accounts_broker UNIQUE (user_id, broker)
);

-- What was at a broker when a month ended. The latest amounts are in broker_accounts. Before a new month's first ones take their
-- place, they are copied here.
CREATE TABLE IF NOT EXISTS broker_months (
    id         BIGINT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id    BIGINT         NOT NULL,
    broker     VARCHAR(30)    NOT NULL,
    read_month DATE           NOT NULL, -- its first day
    shares     DECIMAL(14, 2) NOT NULL,
    cash       DECIMAL(14, 2) NOT NULL,
    CONSTRAINT fk_broker_months_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uk_broker_months_month UNIQUE (user_id, broker, read_month)
);

-- API keys and their secrets, which some brokers swap for a new token every day. Both are encrypted like the tokens.
CREATE TABLE IF NOT EXISTS broker_keys (
    id            BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id       BIGINT        NOT NULL,
    broker        VARCHAR(30)   NOT NULL,
    locked_key    VARCHAR(8100) NOT NULL,
    locked_secret VARCHAR(2100) NOT NULL,
    created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_broker_keys_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uk_broker_keys_broker UNIQUE (user_id, broker)
);

-- Who added the money at their brokers to a joint profile, so that the others in it see the amounts, too. Only that person puts a
-- line here. It goes when they take the money out again, and when they are no longer in the profile.
CREATE TABLE IF NOT EXISTS contributions (
    id         BIGINT    NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_contributions_member FOREIGN KEY (profile_id, user_id) REFERENCES profile_members (profile_id, user_id) ON DELETE CASCADE,
    CONSTRAINT uk_contributions_member UNIQUE (profile_id, user_id)
);

-- Who lets a joint profile count with what they invest and keep in an average month, so that the others in it see these averages,
-- too. They are worked out from that person's own ledger each time. A line comes and goes like those in the table before.
CREATE TABLE IF NOT EXISTS shared_paces (
    id         BIGINT    NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_shared_paces_member FOREIGN KEY (profile_id, user_id) REFERENCES profile_members (profile_id, user_id) ON DELETE CASCADE,
    CONSTRAINT uk_shared_paces_member UNIQUE (profile_id, user_id)
);

-- Browsers that show someone's reminders as notifications, as they signed up for them at their push service.
CREATE TABLE IF NOT EXISTS reminder_devices (
    id          BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id     BIGINT        NOT NULL,
    address     VARCHAR(2000) NOT NULL,
    public_key  VARCHAR(100)  NOT NULL, -- encrypts the messages, and tells the browsers apart
    secret      VARCHAR(30)   NOT NULL,
    reminded_on DATE          NOT NULL, -- the last day whose reminders it has
    created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_reminder_devices_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uk_reminder_devices_public_key UNIQUE (public_key)
);

-- What the investments should be worth at the end of a year. A profile can have one for the current year, one for a later year, and
-- those of the years that are over.
CREATE TABLE IF NOT EXISTS portfolio_targets (
    id          BIGINT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id  BIGINT         NOT NULL,
    target_year INT            NOT NULL,
    amount      DECIMAL(12, 2) NOT NULL,
    created_at  TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_portfolio_targets_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE,
    CONSTRAINT uk_portfolio_targets_year UNIQUE (profile_id, target_year),
    CONSTRAINT ck_portfolio_targets_amount CHECK (amount > 0)
);

-- What the investments were worth at the end of a year that is over. Someone entered it, or it is what the money at their brokers
-- came to when the year ended. Without a line here, it is what was put in until then according to the ledger.
CREATE TABLE IF NOT EXISTS portfolio_results (
    id          BIGINT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id  BIGINT         NOT NULL,
    result_year INT            NOT NULL,
    worth       DECIMAL(16, 2) NOT NULL,
    CONSTRAINT fk_portfolio_results_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE,
    CONSTRAINT uk_portfolio_results_year UNIQUE (profile_id, result_year),
    CONSTRAINT ck_portfolio_results_worth CHECK (worth >= 0)
);

-- The audit history of the targets: one line for every change, which stays as it is. The status is ADDED, CHANGED or
-- REMOVED. A target that was added has no old values, and one that was removed no new ones.
CREATE TABLE IF NOT EXISTS portfolio_target_audit (
    id         BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id BIGINT      NOT NULL,
    user_id    BIGINT      NOT NULL, -- who made the change
    changed_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status     VARCHAR(10) NOT NULL,
    old_year   INT,
    old_amount DECIMAL(12, 2),
    new_year   INT,
    new_amount DECIMAL(12, 2),
    CONSTRAINT fk_portfolio_target_audit_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_portfolio_target_audit_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
