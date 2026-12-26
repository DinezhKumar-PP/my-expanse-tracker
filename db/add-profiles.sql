-- For a database from before 26 December 2026, when every account had just one ledger. Newer ones have profiles from the start.
-- Run it once, while the app is stopped, and after add-username.sql. Every account gets a profile of its own, with everything
-- that it had until now.

USE expense_tracker;

CREATE TABLE profiles (
    id         BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    owner_id   BIGINT      NOT NULL,
    name       VARCHAR(40) NOT NULL,
    revision   BIGINT      NOT NULL DEFAULT 0,
    created_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_profiles_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uk_profiles_name UNIQUE (owner_id, name)
);
CREATE TABLE profile_members (
    id         BIGINT    NOT NULL AUTO_INCREMENT PRIMARY KEY,
    profile_id BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    invited_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    joined_at  TIMESTAMP NULL,
    CONSTRAINT fk_profile_members_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_profile_members_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uk_profile_members_user UNIQUE (profile_id, user_id)
);
INSERT INTO profiles (owner_id, name) SELECT id, '' FROM users ORDER BY id;
INSERT INTO profile_members (profile_id, user_id, joined_at) SELECT id, owner_id, CURRENT_TIMESTAMP FROM profiles ORDER BY id;

ALTER TABLE expenses ADD COLUMN profile_id BIGINT AFTER id;
UPDATE expenses JOIN profiles ON profiles.owner_id = expenses.user_id SET expenses.profile_id = profiles.id;
ALTER TABLE expenses
    MODIFY COLUMN profile_id BIGINT NOT NULL,
    ADD INDEX fk_expenses_user (user_id),
    ADD INDEX ix_expenses_profile_date (profile_id, spent_on);
ALTER TABLE expenses
    DROP INDEX ix_expenses_user_date,
    ADD CONSTRAINT fk_expenses_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE;

ALTER TABLE income ADD COLUMN profile_id BIGINT AFTER id;
UPDATE income JOIN profiles ON profiles.owner_id = income.user_id SET income.profile_id = profiles.id;
ALTER TABLE income
    MODIFY COLUMN profile_id BIGINT NOT NULL,
    ADD INDEX fk_income_user (user_id),
    ADD INDEX ix_income_profile_date (profile_id, received_on);
ALTER TABLE income
    DROP INDEX ix_income_user_date,
    ADD CONSTRAINT fk_income_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE;

-- Targets belong to a profile, whoever set them. Who that was is in their history.
ALTER TABLE portfolio_targets ADD COLUMN profile_id BIGINT AFTER id;
UPDATE portfolio_targets JOIN profiles ON profiles.owner_id = portfolio_targets.user_id SET portfolio_targets.profile_id = profiles.id;
ALTER TABLE portfolio_targets DROP FOREIGN KEY fk_portfolio_targets_user;
ALTER TABLE portfolio_targets
    MODIFY COLUMN profile_id BIGINT NOT NULL,
    DROP INDEX uk_portfolio_targets_year,
    DROP COLUMN user_id,
    ADD CONSTRAINT uk_portfolio_targets_year UNIQUE (profile_id, target_year),
    ADD CONSTRAINT fk_portfolio_targets_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE;

ALTER TABLE portfolio_target_audit ADD COLUMN profile_id BIGINT AFTER id;
UPDATE portfolio_target_audit JOIN profiles ON profiles.owner_id = portfolio_target_audit.user_id
SET portfolio_target_audit.profile_id = profiles.id;
ALTER TABLE portfolio_target_audit
    MODIFY COLUMN profile_id BIGINT NOT NULL,
    ADD CONSTRAINT fk_portfolio_target_audit_profile FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE;
