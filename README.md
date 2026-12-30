# Expense Tracker

Log in, record what you spend and what comes in, and see how each month and each year is going. Behind the glass cards
lies a lake, where it is as late as it is for you: it has its own mountains, sky and movement in the morning, in the
afternoon, in the evening and at night.

The app opens with the current month, and everything on the page belongs to that month. The tabs at the top switch to
another month of the year, and **All** shows the complete year.

- **Overview** has the share you kept and how much of it is invested, what you spent as a glass that fills up, a dial
  with your cash, the climb to your next round sum, and what happened on every day. **Where it went** has the largest
  categories, your [monthly expenses](#monthly-expenses) with what they come to, and the latest entries. When more was
  spent than came in, the ring of what you kept fills with red, the other way round. Turning the dial with a mouse
  switches the month as well. It also shows what you have at Groww, INDmoney and Dhan. For any other month or year, that
  card shows what you put into investments then. What you still have to pay this month stands above it all.
- **Spending** is a wheel with a wedge for each category. Next to it, a month adds up day by day, and a year stands
  month by month. Dotted lines compare it with the month or the year before. What you invested stands beside the wheel,
  because it was not spent. As long as there are [monthly expenses](#monthly-expenses) that are not paid yet, a card has the
  estimate for all of them, and what that and the money you spent come to together.
- **Ledger** is your passbook: every entry, the newest day on top, with the balance after it. Above them stands how the
  balance came about.
- **Portfolio target** shows how far your investments have come towards two targets: one for the end of this year and
  one for a future year that you pick. From what you invest and keep in an average month it estimates when you will be there.
  Below them stand the past years, each with its target and whether you reached it.
- **Past data**, under the round button at the top right, has a card for each earlier year, with the share you kept and
  what was spent in its months. Open a year to see it in the other views, or press one of its months. Only the current
  year stands at the top of the page, and the next one as soon as there is something in it.
- **Monthly payments**, in the same menu, are what comes back every month, such as your rent. Go through the months to see
  what is paid, what is not, and what to expect.
- **Options**, in the same menu, is where you change your password and connect your brokers.
- The **bell** beside it has a number as soon as something has to be paid within three days. Press it to see what, and to
  have your phone tell you: see [Notifications](#notifications).
- **Joint profiles** are ledgers that several people keep together. The menu switches between them and your own.
- An **Android app** shows all of this on the whole screen of your phone: see [The Android app](#the-android-app).

React + Vite in front, Spring Boot behind, MySQL for accounts, login sessions, expenses, income and targets.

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

Open http://localhost:5174 when the link appears, after about half a minute. Press Ctrl+C to stop everything. To have
it running all the time, see [Keep it running](#keep-it-running).

Whoever is not logged in sees a website about the app, with **Login** and **Register** at the top. Create an account
there, or press **Open the demo** to see a few years of sample entries. It gets new ones by itself as the days pass.

Every account has a username of its own. You can log in with it or with your email. The menu under the round button at
the top right shows it.

You stay logged in, also after closing the browser or restarting the PC, until you press **Log out** in that menu or stay
away for 90 days. A new password logs out all your other devices. The demo ends when the browser or the app is closed.

## Open it from anywhere

While the app runs, a second terminal can give it a public address, through a free Cloudflare tunnel:

```powershell
npm run share
```

It prints an address like `https://some-words.trycloudflare.com`, which works on any phone or computer. This needs
Cloudflare's program: `winget install Cloudflare.cloudflared`.

- The address works while this PC is on and both commands are running, or [the watchman](#keep-it-running) instead.
- Everyone who has the address can see the website and create an account. Nobody can see another account, apart from
  the joint profiles that both have joined.
- Visitors get the finished app, never the project's files. Pages that are open load a new version by themselves.
- The demo account is there too, but only to look at, because its password is in this repository. Nobody can change
  anything in it, and the money at its brokers is made up.
- Ten wrong passwords close an account's login to visitors for 15 minutes.

Every start gives a new address. With a domain of your own on Cloudflare, you can have one that stays. Do this once,
with a name you like instead of `expenses`:

```powershell
cloudflared tunnel login
cloudflared tunnel create expense-tracker
cloudflared tunnel route dns expense-tracker expenses
```

Then write the full address into a file `.env.local` in this folder. Git leaves that file out.

```
PUBLIC_ADDRESS=expenses.example.com
```

## Keep it running

On Windows, a watchman can do the work of `npm start` and `npm run share`. Stop those two, and install it once:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\watchman.ps1 -Install
```

From then on Windows starts it a minute after you sign in, without a window. It starts the server, the app on this PC
and, if there is a fixed one, the public address. Every 20 seconds it looks at them, and it starts again whatever is
down or no longer answers.

| Instead of `-Install` | What it does |
|---|---|
| `-Status` | Shows what is up, what is down, and what happened lately. |
| `-RestartServer` | Starts the server again. It needs that for new Java code. |
| `-Pause`, `-Resume` | Nothing is started in between, so that a part you stop yourself stays off. |
| `-Stop` | Stops the watchman. The app keeps running. |
| `-StopAll` | Stops the app too, until `-Install` or the next sign-in. |
| `-Uninstall` | Windows does not start the watchman any more. |

The folder `logs` has what it did, in `watchman.log`, and what each part printed. The public address shows the last
finished build, even after a restart. `npx vite build --mode development` in `frontend` makes a new one.

## The Android app

The tracker is an app for Android phones too, with its own icon and the whole screen for itself. It shows the page from your
[public address](#open-it-from-anywhere) in a window of its own, so it needs an address that stays, but no browser. A change to
the page is in the app at once. The app remembers your login by itself: log in once, also if you are logged in in the browser of
your phone. Links to other places, such as your broker, open in that browser.

The page has no button to download it. `npm run newest-app` shows the link, which is your public address with `/app/` and the
name of the newest version. Open it on your phone. Android asks once whether your browser may install apps.

If the PC with the tracker is off, the app says so, and opens by itself as soon as the PC is back. Its reminders need no browser
either, once you have [turned them on](#notifications) in it.

**Versions.** GitHub builds the app after every push or merge to `main` that changes something in the folder `android`. The
version goes up by itself, because its last number is the number of the build: 1.0.1, 1.0.2, 1.0.3. Within five minutes
[the watchman](#keep-it-running) puts the newest one at your public address (`npm run newest-app` does it at once), and the app
offers it the next time you open it. Android asks before it installs an update.

**At GitHub** each build is under **Actions, Android app**, with the `.apk` file under **Artifacts** for 90 days. **Run
workflow** there makes a new version without a change. Everybody can download what this project builds, so that file does not
know your address: it asks for it when you open the app for the first time. The one at your own address knows it.

**The key.** Phones only take an update that is signed with the same key as the app they have. It is the file
`.expense-tracker/app-signing.p12` in your user folder, and GitHub has a copy as a secret. Keep it, and give it to nobody. For a
copy of this project with an address of its own, make another one:

```powershell
keytool -genkeypair -storetype PKCS12 -keystore "$HOME\.expense-tracker\app-signing.p12" -alias expense-tracker -storepass expense-tracker -keyalg RSA -validity 10950 -dname "CN=Expense Tracker"
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\.expense-tracker\app-signing.p12")) | gh secret set ANDROID_KEY
gh secret set TRACKER_HOST --body expenses.example.com
keytool -list -v -keystore "$HOME\.expense-tracker\app-signing.p12" -storepass expense-tracker | Select-String SHA256:
```

The last command shows the fingerprint of the key. It belongs into `frontend/public/.well-known/assetlinks.json`, which tells
phones that the app belongs to your tracker. Then links to it open in the app, and a password that your phone has saved for the
page can be filled in there.

## Spent, invested and kept

As in most expense trackers, there are three kinds of entries:

| Kind | For | Your cash | What you kept |
|---|---|---|---|
| **Spent** | Money that is gone, such as rent or groceries | Goes down | Goes down |
| **Invested** | Money you moved into savings or investments, such as a SIP or a fixed deposit | Goes down | Stays the same |
| **Came in** | Salary, a refund or a gift | Goes up | Goes up |

- What you kept is what came in, less what you spent. Some of it is invested, and the rest is cash.
- What is left at the end of a month is carried over into the next one, and from December into the new year. It does not
  count as income again. The month's card on the overview starts with it, and pays from it what the income of the month
  does not cover. A shortage is carried over as well.
- When you take money out of savings, add it under **Invested, Taken out**. It goes back to your cash. It is not income,
  because you kept it before.
- The climb on the overview counts your cash and what you put into investments together. The ledger's balance is cash.

## How the ledger works

- The balance is your cash, at home and in the bank. What comes in raises it, and what you spend or invest lowers it. Below
  zero, more has gone out than there was.
- The newest day comes first. On a phone, each day has a heading with the balance at its end, and each entry its amount with
  a plus or a minus. A wide screen has room for columns, and for the balance after every entry.
- At the top is how the balance came about: the **opening balance**, plus what came in, less what was spent and invested.
- **What you had before your first entry** is the opening balance of the whole ledger. Press it in the month of your first
  entry to change it. It is not income, because it came in earlier.
- **To edit or delete an entry**, press the three dots at its end, here or under **Latest** on the overview. On a wide screen
  the ledger has a pencil and a bin there.
- **Correct balance** is for when the ledger and your real money are not the same. Enter what you really have, and say where
  the difference belongs: to the opening balance, or into an entry of today, which you can change later.
- An expense always has a category. Its description can be left out, and then it goes by the name of its category. Only
  **Other** needs one. So do income and the money you invest, because they have no category to choose.
- On 1 January the new year opens by itself, and the old one moves to the past data. Every month and every year opens with
  the balance that the one before it closed with.
- An entry can have a date that is still ahead. It stands on top as **still to come**, and does not count in what you have in
  hand today.
- Pick a category, or search for a word or an amount, to see only the entries that match and what they add up to. On a phone
  the magnifying glass opens the search.

## Monthly expenses

Enter what you pay every month only once, as **Spent**, and pick **Every month** in the form. It can have a last month, or
no end. An expense that you have in the ledger already can come back every month, too: edit it and pick the same.

- What is due by today counts as paid. After that, each month brings a reminder, at the top of the overview and below the
  ledger. It stays until you press **Mark as paid**, even when the month is over. Your phone can remind you, too: see
  [Notifications](#notifications).
- Only what is paid is an expense, so a reminder does not count as spent. The expense has the day it was due, or today if
  you pay it earlier in that month.
- On the overview, the card **Where it went** has the next payment of each expense, with **Adjust** and **Mark as paid**.
  Below them stands what is paid and what is still to come in the month or the year you have open. In **Spending**, the same
  estimate stands above the wheel, or beside it on a wide screen, and each category that you press has its part of it.
- The months ahead have estimates, which start with the amount you entered. Press **Adjust** to change a single month, or
  that month and all those after it. An amount of 0 means that there is nothing to pay in a month. You can pay a month ahead,
  too. The expense then has the day it is due.
- A month that is paid can't be edited or deleted, not in the ledger either. To change it, mark it as not paid first.
- **Stop** ends it, beginning with the month you have open. What was paid stays in the ledger.
- In a joint profile, all of you get the reminders, and any of you can mark them as paid. The expense belongs to the person
  that you picked when you entered it.

## Notifications

Your phone or computer can tell you about payments, also while the app is closed. Press the **bell** at the top of the page on
it, then **Turn on**, and allow notifications when the browser or Android asks. Each device is turned on by itself, and a first
message shows that it works.

- One comes three days before a payment is due, one on the day, and one more on the day after if it is still not paid. Each
  lists everything that is due by then. Press it to open the payment and mark it as paid.
- They are sent between 9 in the morning and 9 in the evening, while this PC is on and the app is running. If it was off, they
  come as soon as it runs again.
- They need an address that starts with `https`, such as the one from `npm run share`, or `localhost` on this PC.
- On an iPhone or iPad, add the app to the Home Screen first (**Share, Add to Home Screen**) and turn them on from there.
- Logging out stops them on that device until you log in again. A new password stops them on all others in the same way.
- They show the name and the amount, on the lock screen as well, unless you change that in the settings of your phone.
- To a browser they travel through the push service of its maker, such as Google's for Chrome. What is in them is encrypted, so
  only your device can read it. The key that signs them is a file outside this folder, `.expense-tracker/push.key` in your user
  folder. Without that file, each browser signs up again the next time you open the tracker in it.
- The [Android app](#the-android-app) uses no push service. It asks your tracker by itself, once a day after 9 in the morning, and
  if there is no answer, again every hour until 9 in the evening. When exactly is up to Android: apps on a phone that lies around
  asleep have no network, so there the reminder comes when somebody takes it. Some phones, such as those by Xiaomi, Oppo, Vivo
  and Realme, also stop apps in the background. There, allow the app to start by itself, in their settings under **Autostart**.

## Joint profiles

A household, or friends on a trip, can keep one ledger together. Everyone still has a ledger of their own, which stays
private.

- Press **New joint profile** in the menu under the round button at the top right, then invite people by their username.
- They get a request at the top of their page, to **Accept** or **Decline**. Until they accept, it says **Awaiting** with
  their username wherever you see the profile, and they see nothing of what is in it. You get a message once they answer.
- Everyone who has accepted can add, change and delete everything in it: expenses, income, investments and targets. What
  the others change appears by itself within about 20 seconds.
- The form for a new entry asks whether it is for the joint profile or for your own ledger. **Joint** is selected first,
  whichever ledger is open. If several joint profiles are in force, you can pick which one. When the entry goes into a ledger
  that is not on screen, the message about it has a button that opens it.
- Each entry has the username of the person who spent, invested or received the money. That is you, unless you pick
  somebody else in the form.
- For a report of one person, press their name under **Who spent what** on the overview, or pick it in **Spending**. The
  ledger can show the entries of one person, too.
- Only the person who made the profile can invite and remove people, rename it and delete it. The others can leave
  whenever they want. What they entered stays, with their username.
- **Investments** on its overview is what all of you have together. Everyone has a colour, which is their part of each test
  tube. Press a tube, or point at it, to see who has how much in it. The targets go by the same total.
- The money at your own brokers is only in there once you press **Add mine**. The others then see how much you have at
  which broker, but never your tokens. The three dots beside your name take it out again.
- As long as you have not added any, you count with what you put into savings and investments according to this ledger.
  Nobody counts with both, because most of what goes to a broker is written down as well.
- Months and years that are over show what you had together at their end. Yours is in there from the month on in which you
  added it. What you had before that, the others don't see.
- The estimates for the targets go by what is in this ledger. With **Add my averages** on **Portfolio target**, what you invest
  and keep in an average month according to your own ledger counts, too. The others then see these two amounts, but none of your
  entries. The three dots beside your name take them out again.
- There is room for 10 people in a joint profile, and you can make 10 of them.

The demo account keeps one, **Home**, together with the sample user `priya.demo`.

## Money at your brokers

Paste what each broker gives you under **Options, Investments**. The app then reads what you have there and shows it on
the overview, each time you open the page or press **Refresh**.

| Broker | What to paste | Where to get it | How long it lasts |
|---|---|---|---|
| Groww | API key and secret | [groww.in](https://groww.in/trade-api/api-keys): Generate API key. Groww charges for this. | Until you revoke it, with your approval once a day |
| INDmoney | Access token | [indstocks.com](https://www.indstocks.com/app/api-trading/access-tokens): API trading, Access tokens | Until 7 the next morning |
| Dhan | Access token | [web.dhan.co](https://web.dhan.co): Profile, Trading & Data APIs | 24 hours |

- Counted are your Indian shares at their latest price, and your cash there without what is used for trades: at Groww
  the balance it calls available. Mutual funds and US stocks are not counted. Shares you buy today are listed by the
  brokers from the next day, and a share without a price counts at what you paid for it.
- These are investments, not income or spending: the ledger and what you kept stay as they are.
- The card **Investments** shows what is there today. For any other month or year it shows what there was at its end, next to
  the two before it. Brokers only tell what is there now, so the app keeps the last amount it read in each month. For the time
  before you connected a broker, it is what you had put into savings and investments according to your ledger. A month that is
  still ahead starts with what you have today, in a paler test tube.
- Nobody else sees any of it, unless you add it to a [joint profile](#joint-profiles).
- When a broker does not answer, or its token has expired, the last known amount stays and counts as before, with the time
  it is from. The page tries again by itself, first after 20 seconds and then with longer and longer pauses.
- Groww wants you to approve its API key every day, on the page where you made it. The overview has a link to it. When you
  come back from there, the app gets the day's token itself. It asks for no more than 40 a day, because Groww hands out
  150 and other programs may share the key.
- The [access tokens](https://groww.in/user/profile/trading-apis) that Groww makes for one day work too. Paste one instead
  of the API key, and leave the secret empty. Keys with a TOTP do not work here.
- The app can only read. It sends nothing but `GET` requests, and only to these three brokers. The one exception is the
  request that swaps an API key for a token. Tokens and API keys could also place orders, so treat them like passwords.
  They are encrypted in the database and never sent back to the browser. What unlocks them is a file outside this folder,
  `.expense-tracker/token.key` in your user folder. Without that file, paste everything again.

## Portfolio targets

- Your portfolio is the money at the brokers you connected. As long as there are none, it is what you put into savings
  and investments according to the ledger. In a joint profile it is what all of you have together, and the rings have the
  colour of each person.
- A target is a number and a unit from the list next to it, which has thousands, lakhs and crores: 5 and lakhs make
  ₹5,00,000.
- **Estimated to be reached** has two dates, and how much earlier or later they are than the end of the target's year:
  - **With what you invest** goes on with what you put in per month on average.
  - **With all you keep** is for what would happen if you invested everything that is left over on average, which is what came in
    less what was spent.
- Both averages are those of the last 12 full months in the ledger, or since you began. In your first month they go by that month
  so far. There is no date if nothing is invested or left over, or if it lies more than 50 years ahead.
- What is **needed a month** is what is still missing, spread over the months that are left, with the current one.
- The dots on the ring show where you will be at the end of the year with what you invest. That gives the verdict: **behind**
  if it is not enough to get there in time, **on track** if it is, and **ahead** if it leads to a tenth more than the target
  or the target is reached already.
- Without a target, the card estimates what you will have at the end of this year, and in four years.
- Gains and losses to come are not counted.
- There is one target for a future year at a time. On 1 January of that year it becomes the target for this year.
- **Past years** keep their target and how it ended: **reached** or **missed**. This year's goes there by itself on
  1 January, with what the money at your brokers came to on the last day, as far as it was read. Without brokers it is
  what you had put in until then according to your ledger. You can correct that, and with **Add a year** you can enter the
  years before you had the app.
- The **audit history** below has a line for every time a target was set, changed or removed: first those of the target for
  this year, then those for the future year and for past years. Each line says how much of that amount is reached today, or
  was when the year ended, and the verdict on it. So the line of the initial target shows how you stand against what you
  wanted at first. The app has no way to edit the history. In the database it is the table `portfolio_target_audit`.

## The database

Everything is in the database `expense_tracker` on this PC's MySQL server. In MySQL Workbench it is in the list
next to your other databases.

[setup.sql](db/setup.sql) creates it, together with a MySQL user for the app that can reach only this database,
and only from this PC. The backend creates the tables when it starts: see
[schema.sql](backend/src/main/resources/schema.sql).

**A database from before 26 December 2026** has no usernames yet. Stop the app and run this once. It gives every account
what comes before the @ in its email:

```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "source db/add-username.sql"
```

**A database without the table `profiles`** is from before there were joint ones. Stop the app and run this once, after the
one above if you need both. Everything that is there stays, in the owner's own ledger:

```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "source db/add-profiles.sql"
```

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
| `frontend/src` | The React app. `api.js` has every call to the backend, `period.js` knows which month or year is open, `ledger.js` works out the balances, `insights.js` what the cards say, `monthly.js` what is due in a month, `targets.js` how far the targets are and when they are reached, `profiles.js` which ledger is open and who shares it, `notifications.js` turns the reminders on for a device, `brokers.js` reads the brokers, and `contributions.js` adds up what everyone in a joint profile has invested. |
| `frontend/src/overview`, `spending`, `ledger`, `past`, `portfolio` | The five views. Forms are in `entry`, `auth` and `options`, those for the ledger's balance beside it in `ledger`, the reminders and all else about monthly expenses in `monthly`, the dialogs of joint profiles in `profiles`, shared pieces in `ui`. |
| `frontend/src/site` | The website for those who are not logged in. `Visitors.jsx` shows it, or the form to log in (`#login`) or register (`#register`). `Site.jsx` puts its parts together, and `samples.js` has the made-up amounts in them. |
| `frontend/public` | The app's icons, `sw.js`, which shows the notifications while the app is closed, and the newest Android app in `app`. |
| `frontend/src/scene` | The lake: a WebGL shader over the pictures in `art`. `day.js` knows the four parts of the day, where the sun and the moon stand and how full the moon is. `sky.js` has the moment that the lake shows and the rings on its water, and `lamps.js` the lamps and fireflies. |
| `backend/src/main/java` | The API. `SecurityConfig` and `user/LoginGuard` have the login rules, `profile/` decides who can open which ledger, `expense/` the expenses, those that come back every month and the yearly totals, `income/` the money that comes in, `ledger/` what each ledger started with, `reminder/` the notifications, `broker/` the brokers, their tokens and what was added to joint profiles, and `portfolio/` the targets, the history of their changes and the average month that the estimates go by. |
| `backend/src/main/resources` | Settings and the table definitions. |
| `db` | `setup.sql` creates the database and the app's MySQL user. `add-username.sql` and `add-profiles.sql` bring an older database up to date. |
| `android` | The Android app. `OpenActivity.java` opens the page in the window of `Page.java`, `Reminders.java` asks for the reminders and shows them, `UpdateActivity.java` gets a new version. In `frontend/src/android`, `channel.js` has what the page and the app say to each other, and `AndroidApp.jsx` offers a new version. |
| `.github/workflows` | `android.yml` builds the Android app and gives it its version. |
| `scripts` | `share.mjs` opens the tunnel for a public address, `watchman.ps1` keeps everything running, and `newest-app.mjs` gets the Android app from GitHub. |

## Animation

Glass, water and the lake are drawn on the graphics card, at the full speed of the screen while something moves and
at about 30 frames a second while it is calm. On a slow computer the lake gets softer instead of slower. Without
WebGL a still picture stands in, and people who set their system to reduce motion get the same app standing still.

The lake goes by the clock of the device. Its light changes slowly from one part of the day to the next:

| Part | Hours | What is there |
|---|---|---|
| Morning | 5 to 12 | A golden sun over a rose-coloured sky, mist, calm water, a flock of birds |
| Afternoon | 12 to 17 | A blue sky with white clouds, glitter on the water, two circling eagles |
| Evening | 17 to 20 | A large orange sun, long red clouds, birds on their way home, lamps on the water after sunset |
| Night | 20 to 5 | The moon as full as it really is, stars, northern lights, a shooting star now and then, fireflies |

When the page opens, or is looked at again after ten minutes, the hours before run by in a few seconds. On the website a
whole day passes while it is scrolled. The lake then takes its 30 frames a second, so that the page itself stays smooth.

## Before putting it online

This is set up for one PC, and `npm run share` is for you and people you know. To run it for real:

- Serve it over HTTPS, and set `DB_URL`, `DB_USERNAME` and `DB_PASSWORD` for the backend, and `TOKEN_KEY_FILE` and
  `PUSH_KEY_FILE` for where to keep the keys to the brokers' tokens and for the notifications. The demo account and the password in `application-dev.properties` are
  only used by `npm start`, never by the packaged jar.
- Add a way to reset a forgotten password. There is none yet.
