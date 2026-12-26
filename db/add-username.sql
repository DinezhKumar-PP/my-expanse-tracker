-- For a database from before 26 December 2026, when accounts had no usernames. Newer ones have them from the start.
-- Run it once, while the app is stopped. Every account gets what comes before the @ in its email, and if several share
-- that, all but the oldest get their id behind it.

USE expense_tracker;

ALTER TABLE users ADD COLUMN username VARCHAR(30) AFTER name;

UPDATE users JOIN (
    SELECT id, wanted, ROW_NUMBER() OVER (PARTITION BY wanted ORDER BY id) AS place
    FROM (
        SELECT id, LEFT(REGEXP_REPLACE(SUBSTRING_INDEX(email, '@', 1), '[^a-z0-9._-]', '-'), 30) AS wanted FROM users
    ) AS wishes
) AS numbered USING (id)
SET username = IF(place = 1, wanted, CONCAT(LEFT(wanted, 22), '-', id));

ALTER TABLE users MODIFY COLUMN username VARCHAR(30) NOT NULL, ADD CONSTRAINT uk_users_username UNIQUE (username);
