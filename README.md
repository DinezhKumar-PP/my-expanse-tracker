# Expense Tracker

Log in, record what you spend and what comes in, and see how each year is going. Behind the glass cards lies a
lake: it is night while nothing is kept, and the sun rises as you keep more of what comes in.

- **Overview** has the share you kept, a month's spending as a glass that fills up, the climb to your next round
  sum, and every day of the year. Turn the dial to pick a month, and slide a button to add a regular expense again.
- **Spending** is a wheel with a wedge for each category, next to the year month by month.
- **Ledger** lists every entry with its debit, credit and the running balance.

React + Vite in front, Spring Boot behind, MySQL for accounts, login sessions, expenses and income.

## Run it

You need Java 21 or newer, Maven, Node 22.12 or newer, and MySQL Server 8 running on port 3306.

The first time, create the app's database in your MySQL. This asks for your MySQL root password:

```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "source db/setup.sql"
```

Then install and start the app:

```powershell
npm install
npm start
```

Open http://localhost:5174 when the link appears, after about half a minute. Press Ctrl+C to stop everything.

Create an account, or press **Open the demo account** on the login page to see three years of sample entries.

## How the ledger works

- An expense is a **debit** and income is a **credit**. The balance after each line is marked **Cr** when money
  is left over, and **Dr** when more has gone out than came in.
- Each year opens with the balance the year before it closed with. To start from money you already have, add it
  as income.
- Pick a month to see only that month, with the balance brought forward from the months before it.
- Pick a category, or search, to add up only the entries that match, starting from zero.

## The database

Everything is in the database `expense_tracker` on this PC's MySQL server. In MySQL Workbench it is in the list
next to your other databases.

[setup.sql](db/setup.sql) creates it, together with a MySQL user for the app that can reach only this database,
and only from this PC. The backend creates the tables when it starts: see
[schema.sql](backend/src/main/resources/schema.sql).

**Start again from scratch:** stop the app, run `DROP DATABASE expense_tracker;` in Workbench, then `db/setup.sql`
again, and `npm start`.

## Tests

```powershell
npm test
```

They check the ledger's sums, then run the whole backend over HTTP with an in-memory database, so MySQL does
not need to be running.

## Where things are

| Folder | What it holds |
|---|---|
| `frontend/src` | The React app. `api.js` has every call to the backend, `ledger.js` works out the balances, and `insights.js` what the overview says. |
| `frontend/src/overview`, `spending`, `ledger` | The three views. Forms are in `entry` and `auth`, shared pieces in `ui`. |
| `frontend/src/scene` | The lake: a WebGL shader over the pictures in `art`. `sky.js` moves the sun and makes rings on the water. |
| `backend/src/main/java` | The API. `SecurityConfig` has the login rules, `expense/` the expenses and yearly totals, `income/` the money that comes in. |
| `backend/src/main/resources` | Settings and the table definitions. |
| `db` | Creates the database and the app's MySQL user. |

## Animation

Glass, water and the lake are drawn on the graphics card, at the full speed of the screen while something moves and
at about 30 frames a second while it is calm. On a slow computer the lake gets softer instead of slower. Without
WebGL a still picture stands in, and people who set their system to reduce motion get the same app standing still.

## Before putting it online

This is set up for local development. To run it for real:

- Serve it over HTTPS, and set `DB_URL`, `DB_USERNAME` and `DB_PASSWORD` for the backend. The demo account and
  the password in `application-dev.properties` are only used by `npm start`, never by the packaged jar.
- Add a way to reset a forgotten password, and a limit on failed login attempts. Neither exists yet.
