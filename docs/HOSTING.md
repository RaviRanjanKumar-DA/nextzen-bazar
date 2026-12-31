# Put the API on a cPanel server

The website stays on Vercel. The API (accounts, orders, city search) runs in its own cPanel account.
Nothing is built on the server: after every merge GitHub prepares the ready package on the branch
`deploy`, and the server takes it by itself within 5 minutes. No Docker, Redis or pgvector is needed.

Needs: Node.js 22, PostgreSQL 10 or newer, `git`. The API itself uses about 130 MB of memory.

## First time (about 20 minutes)

Do this after the pull request is merged and the action **Server package** is green on GitHub.
Passwords are typed only on the server, never in a chat.

1. **Is there room?** WHM > Terminal: `uptime; nproc; free -h`. If the last number of `uptime` is
   higher than the number from `nproc`, the server is already overloaded: fix that first.
2. **New account.** WHM > Create a New Account, with the API address as its domain
   (for example `api.example.com`). Do not use the UBOS or CosmicCount account.
3. **Address.** Where the domain is managed, add an A record for `api` with the server's IP. Then
   cPanel of the new account > SSL/TLS Status > Run AutoSSL.
4. **Database.** cPanel > PostgreSQL Databases: make a database and a user with a strong password,
   then _Add User To Database_.
5. **Get the package.** cPanel > Terminal:

   ```bash
   git clone -b deploy --depth 1 https://github.com/RaviRanjanKumar-DA/nextzen-bazar.git ~/nextzen-api
   ```

6. **Start file.** cPanel > Setup Node.js App > Create Application:
   - Node.js version **22**, mode **Production**
   - Application root `nextzen-api`, URL: the API address, startup file `app.js`
   - Add variable `NODE_OPTIONS` = `--disable-wasm-trap-handler`
   - Create. Do not press _Run NPM Install_: everything is included.
7. **Setup.** cPanel > Terminal: `bash ~/nextzen-api/setup.sh`. It asks for the address, the
   database and an admin password, and does the rest. On an older PostgreSQL it prints one line for
   WHM > Terminal; paste it there and run the setup again.
8. **Vercel.** Project > Settings > Environment Variables: add the four values that the setup prints,
   then Deployments > Redeploy.

## Check

- `https://<API address>/v1/health` says `"status":"ok"`.
- `https://<API address>/v1/health/ip` shows your own IP (compare with "what is my IP"). If it shows
  the server's IP or `null`, limits would count all visitors as one: tell us before opening the site.
- Log in on the website with the admin number and password.

## Turn on later

`setting.sh` asks for each value hidden, checks it, and restarts the API.

- **Login codes on WhatsApp** (customers cannot log in without codes). On the website: Admin >
  WhatsApp. Paste the two numbers and the token from Meta, press _Send the missing texts_, and wait
  until the login code is approved. Codes and order news then start by themselves; nothing to change
  on the server or in Vercel. Meta needs a business account, a phone number that is **not** used in
  the normal WhatsApp app, and a payment method (about 12 paise per message, December 2026).
- **Login codes by SMS**, instead of or besides WhatsApp (used while WhatsApp is not connected).
  Needs an MSG91 account and a DLT approved template with `##OTP##`:

  ```bash
  bash ~/nextzen-api/setting.sh MSG91_AUTH_KEY MSG91_OTP_TEMPLATE_ID SMS_PROVIDER
  ```

  The last value is `msg91`.

- **Online payment**: `RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET RAZORPAY_WEBHOOK_SECRET PAYMENT_PROVIDER`
  (last value `razorpay`).
- **Another website address**: `WEB_URL`, on the server and in Vercel.

## Every day

- Updates: a new version that fails its database step or does not start is not used; the old one keeps
  running. Cron mails the account. Details: `~/nextzen-api/logs/update.log`.
- Backups: every night and before each update in `~/nextzen-api/backups`, database for 14 days and the
  latest photos. They are on the same server, so download one from time to time. Keep a copy of
  `.env` in a safe place too: without its `ENCRYPTION_KEY` saved keys cannot be read.
- Restore into an **empty** database: `pg_restore --no-owner -d "<database address>" <file>.dump`
- Restart: `touch ~/nextzen-api/tmp/restart.txt`
