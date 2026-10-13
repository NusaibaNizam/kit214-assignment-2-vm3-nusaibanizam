# Room Booking Management API (VM3)

The management service behind a room booking app, similar to the bookable
Zoom rooms around the UTAS campus. It handles user accounts, rooms, bookings
and invites, pulls real UTAS venue names from the web, and greets every user
with an anime quote on the login screen.

It works with the provided front-end, my own React front-end, and my Room
service on VM2 (whiteboard and chat).

## What it can do

- **Accounts:** register and log in. Logging in returns a signed JWT that the
  front-end sends with every protected request.
- **Rooms:** create, edit and delete rooms. Room names are unique, so a
  duplicate gets a clear 409 error.
- **Bookings:** book a room for a time slot. Overlapping bookings are
  rejected, back-to-back bookings are allowed, and only the person who made
  a booking can change or cancel it.
- **What's on now:** `QUERY /bookings/status` tells the door screen which
  meeting is happening in a room right now.
- **Invites:** the booking owner can invite other users, and everyone sees
  their own bookings plus the ones they've been invited to.
- **Scraping:** one click imports real venue names (Dechaineux Lecture
  Theatre, Stanley Burbury Theatre, and more) from the UTAS venue hire page.
- **Quotes:** `GET /quote` serves a random line from Attack on Titan, Demon
  Slayer, Bleach, Jujutsu Kaisen and more, with a 418 I'm a Teapot status.

## How it fits together

    Front-end  ──►  VM3 Management API (this repo)  ◄──  VM2 Room Service
                    users, rooms, bookings, invites      whiteboard, chat
                                                         (checks tokens via /verify)

## Endpoints

| Method            | Path                         | Login needed | Purpose                                        |
| ----------------- | ---------------------------- | ------------ | ---------------------------------------------- |
| GET               | `/info`                      | No           | Service name and student ID                    |
| POST              | `/register`                  | No           | Create an account                              |
| POST              | `/login`                     | No           | Log in and receive a JWT                       |
| GET               | `/verify`                    | Yes          | Lets VM2 confirm a token is valid              |
| GET               | `/users`, `/users/:id`       | Yes          | List users, or look one up                     |
| GET               | `/rooms`, `/rooms/:id`       | No           | List rooms, or get one                         |
| POST, PUT, DELETE | `/rooms`, `/rooms/:id`       | Yes          | Create, edit, delete rooms                     |
| GET               | `/bookings`                  | Yes          | Current and upcoming bookings                  |
| GET               | `/bookings/:id`              | No           | One booking                                    |
| POST, PUT, DELETE | `/bookings`, `/bookings/:id` | Yes          | Create, edit (owner), delete (owner)           |
| QUERY             | `/bookings/status`           | No           | Which booking is live in a room right now      |
| GET, POST         | `/invites`                   | Yes          | My bookings and invites; invite a user (owner) |
| GET               | `/scrape`                    | No           | Import UTAS venue names                        |
| GET               | `/quote`                     | No           | Random anime quote (418)                       |

## Things worth a closer look

- **Overlap check in one condition.** Two bookings clash when the existing
  one starts before the new one ends and ends after the new one starts.
  That single rule catches every kind of overlap.
- **A scraper that reads headers.** Instead of assuming the name is in
  column two, it finds the column headed "Name" in each table, so it keeps
  working if the column order changes. Footnote markers like `*` and `^` are
  cleaned off.
- **Polite to other people's APIs.** The quote service is rate limited, so
  quotes are cached and the API is called at most once every 15 minutes,
  with built-in quotes as a backup.
- **Clear status codes.** 400 for bad input, 401 when you're not logged in,
  403 when you're logged in but it isn't your booking, 404 when something
  doesn't exist, 409 for clashes, and 502 if the venue page can't be reached.
  Every error comes back as JSON with a readable message.

## Security

- Passwords are hashed with bcrypt and never returned, not even as hashes.
- JWTs are signed with a secret kept in `.env`, outside Git.
- Every SQL query is parameterised, which blocks SQL injection.
- The app connects to MySQL as a limited user that can read and write rows
  but cannot create, change or drop tables.
- Login gives the same error for a wrong username or a wrong password, so
  nobody can probe which accounts exist.
- The server only speaks HTTPS.

## Tech stack

Node.js 22, Express 5, MySQL 8, mysql2, bcryptjs, jsonwebtoken, cheerio, dotenv

## VM configuration

**Node.js 22** is installed from NodeSource, because Ubuntu's default (v12)
is too old for current packages.

**Apache is disabled** so Node can serve HTTPS directly on port 3389:

    sudo systemctl disable --now apache2

**HTTPS** uses the self-signed certificate from Tutorial 4, with read access
to the key given to Node:

    sudo chown -R kit214 /etc/ssl/private/

**MySQL:** database `room_app`, app user `room_app_user` with only
`SELECT, INSERT, UPDATE, DELETE`. Tables are created by root:

    sudo mysql -u root -p room_app < schema.sql

**Environment variables** (in `.env`, not committed):

| Variable                                       | Purpose                             |
| ---------------------------------------------- | ----------------------------------- |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection                    |
| `JWT_SECRET`                                   | Signs login tokens                  |
| `ROOM_SERVICE_URL`                             | VM2 address, used for scraped rooms |

## Running

    npm install
    node --watch index.js

## Supporting documentation

### References
- Express: https://expressjs.com/
- mysql2: https://www.npmjs.com/package/mysql2
- bcryptjs: https://www.npmjs.com/package/bcryptjs
- jsonwebtoken: https://www.npmjs.com/package/jsonwebtoken
- cheerio: https://cheerio.js.org/
- dotenv: https://www.npmjs.com/package/dotenv
- Animechan API: https://animechan.io/docs
- UTAS venue hire page (scrape source): https://utasbot.dev/static/venue-hire.html
- KIT514 Tutorials 4, 7, 8, 9 and 12, and the Assignment 2 Additional Information guide

### Use of generative AI
Claude (Anthropic) was used to assist with:
- Planning and understanding the spec
- Debugging
- Finding libraries and a quote API
- Sample code