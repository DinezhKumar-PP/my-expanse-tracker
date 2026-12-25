-- Creates the app's database and the MySQL user the backend logs in with. Run it once, as root.
-- Running it again does no harm. The tables themselves are created by the backend
-- when it starts (see backend/src/main/resources/schema.sql).
--
-- The password below is for local development only and matches
-- backend/src/main/resources/application-dev.properties.

CREATE DATABASE IF NOT EXISTS expense_tracker CHARACTER SET utf8mb4;

CREATE USER IF NOT EXISTS 'expense_app'@'localhost' IDENTIFIED BY 'Expense-local-1';

GRANT ALL PRIVILEGES ON expense_tracker.* TO 'expense_app'@'localhost';
