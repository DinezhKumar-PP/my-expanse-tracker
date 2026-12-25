# Expense Tracker

Log in, record what you spend and what comes in, and see each year as a ledger with a running balance,
along with its spending by month and by category.

React + Vite in front, Spring Boot behind, MySQL for accounts, login sessions, expenses and income.

## Run it

You need Java 21 or newer, Maven, Node 22.12 or newer, and MySQL Server 8 installed.

```powershell
npm install
npm start
```

Open http://localhost:5174 when the link appears, after about half a minute. The first start also creates the
database, so allow a minute for it. Press Ctrl+C to stop everything.

Create an account, or press **Open the demo account** on the login page to see three years of sample entries.

## How the ledger works

- An expense is a **debit** and income is a **credit**. The balance after each line is marked **Cr** when money
  is left over, and **Dr** when more has gone out than came in.
- Each year opens with the balance the year before it closed with. To start from money you already have, add it
  as income.
- Pick a month to see only that month, with the balance brought forward from the months before it.
- Pick a category, or search, to add up only the entries that match, starting from zero.

## The database

`npm start` runs a MySQL server just for this project, on port 3307 with its data in `db/data`. It is
separate from any MySQL server you already run on port 3306, and it needs no root password.

The backend creates the tables itself when it starts: see
[schema.sql](backend/src/main/resources/schema.sql).

**Look inside it:** connect MySQL Workbench to `127.0.0.1`, port `3307`. The user name and password are in
[application-dev.properties](backend/src/main/resources/application-dev.properties).

**Start again from scratch:** stop the app, delete `db/data`, and run `npm start`.

**Use your own MySQL server instead:** create the database and its user (this asks for your root password),
then change `3307` to `3306` in `application-dev.properties`.

```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "source db/setup.sql"
```

## Tests

```powershell
npm test
```

They check the ledger's sums, then run the whole backend over HTTP with an in-memory database, so MySQL does
not need to be running.

## Where things are

| Folder | What it holds |
|---|---|
| `frontend/src` | The React app. `api.js` has every call to the backend, `ledger.js` works out the balances. |
| `backend/src/main/java` | The API. `SecurityConfig` has the login rules, `expense/` the expenses and yearly totals, `income/` the money that comes in. |
| `backend/src/main/resources` | Settings and the table definitions. |
| `db` | Starts the project's MySQL server. |

## Before putting it online

This is set up for local development. To run it for real:

- Serve it over HTTPS, and set `DB_URL`, `DB_USERNAME` and `DB_PASSWORD` for the backend. The demo account and
  the password in `application-dev.properties` are only used by `npm start`, never by the packaged jar.
- Add a way to reset a forgotten password, and a limit on failed login attempts. Neither exists yet.
