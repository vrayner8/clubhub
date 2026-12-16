# ClubHub

One place for a university club sports team: a team chat, officer
announcements, an events schedule with RSVPs, and a dues page.

Built with Next.js, Supabase and Vercel. Made for MIS325.

## What it does

- **Accounts:** email and password (no email confirmation). Sign-up asks for
  first name, last name and phone number. Names are shown to teammates; phone
  numbers are visible only to officers.
- **Teams:** anyone can create a team and becomes its **president**. The team
  gets a 6-character join code. People who enter the code send a join request,
  and the president approves or denies it. One account can be on many teams.
- **Roles:** the president promotes members to **officer**. Officers post
  announcements, create events, manage dues and remove members. Only the
  president can promote, demote or remove officers.
- **Chat:** a live feed for the whole team.
- **Announcements:** officers post, everyone reads.
- **Events:** officers create practices, games and socials; members RSVP
  Going / Maybe / Not going. Switch between upcoming and past events and
  filter by type. Officers enter final scores and player stats for games.
- **Stats:** season totals for every player, sortable by any column. The
  president picks the sport and which stats to track.
- **Jersey numbers:** optional at sign-up, shown on the roster and stats.
- **Dues:** a "Pay Dues" button that opens the officers' payment link.
  Members tap "I've paid", officers are notified and confirm it. Officers see
  who has paid, who is pending and who hasn't paid.
- **Notifications:** a bell for join requests, approvals, announcements,
  events and dues.
- **Team colors** and a light/dark toggle.

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor > New query**, paste all of
   [`supabase/schema.sql`](supabase/schema.sql), and click **Run**. Then do
   the same for each file in [`supabase/migrations/`](supabase/migrations),
   in number order.
3. Go to **Authentication > Sign In / Providers > Email** and turn **off**
   "Confirm email".
4. Go to **Project Settings > API** (or **Data API**) and copy the project URL
   and the anon (or publishable) key.

### 2. Run locally

```powershell
Copy-Item .env.local.example .env.local
```

Put the URL and key in `.env.local`, then:

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:3000.

### 3. Deploy on Vercel

1. Push this folder to a new GitHub repo.
2. In Vercel, **Add New > Project**, import the repo.
3. Under **Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` with the same values as `.env.local`.
4. Click **Deploy**.

## How data is protected

Every table uses Supabase Row Level Security: you only see teams you belong
to, only officers can post announcements or events, only officers can read
phone numbers and the dues list, and team changes (joining, approving,
promoting, removing, confirming dues) go through database functions that
check your role first.
