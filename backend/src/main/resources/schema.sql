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

-- Accounts at brokers, which are nobody else's business, so they belong to no profile. The token is encrypted, and goes once the
-- broker refuses it; the amounts stay as last read.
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

-- What the investments should be worth at the end of a year. The app keeps one for the current year and one for a later year.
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
