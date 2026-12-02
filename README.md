# Island's RNG [ Survival ] — FRONTIER PROTOCOL

Browser-based island survival, Aura collection, base-building and industrial automation.

**Build:** v0.2.1 · Supabase-connected foundation  
**Hosting target:** GitHub Pages  
**Runtime:** HTML, CSS, JavaScript and Canvas 2D

## Start the game

Open `index.html` in a modern browser. The island prototype runs in local mode and saves in the current browser using LocalStorage.

## Files

- `index.html` — game, title screen, loading screen, account and server-selection UI
- `online.css` — portal and online UI styles
- `online.js` — optional Supabase client integration
- `supabase_schema.sql` — initial database schema
- `README.md` — setup and project notes

## Publish with GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**, then save.
4. Wait for GitHub Pages to finish publishing.

## Online backend setup

The frontend includes a Supabase connection panel, but publishing static files does not itself create online accounts or multiplayer servers.

To enable the backend:
1. The project is created in the Tokyo region. The frontend is preconfigured with its public Project URL and **publishable key**.
2. The database schema is applied to the project.
3. Configure Auth email confirmation and allowed redirect URLs for the deployed site.
4. Test account registration and login with at least two accounts.

**Never put a Supabase service-role key or secret key in browser code or this repository.**

## Server directory

The database seed defines multiple region/mode entries. Once the backend is configured, the server picker reads the directory and online counts from recent heartbeats. A friend can join the server recorded on another player's profile.

Before backend setup, server cards are preview data and their player counts are not live.

## Current limitations

This build adds the title/account/server portal and Supabase-backed account, server directory, friend request, global chat and cloud-save foundations to the existing playable island prototype. It is **not yet a complete authoritative multiplayer game**: player movement and the island simulation are not synchronized between clients. DM and friend-group workflows are not fully implemented. Do not advertise those systems as production-ready until they are completed and tested.

Before a public launch, review all RLS policies, friend/block permissions, clan membership, chat rate limits, moderation/reporting, session recovery and stale server-presence cleanup.

## Gameplay controls

- `W A S D` / Arrow keys — move
- `E` — gather nearby resources
- `SPACE` — dash
- `SHIFT` — pulse attack
- `B` — toggle build mode
- `R` — rotate selected building
- Click a tile — place / inspect
- `P` — pause / resume

## Update log

### v0.2.1 — Island's RNG [ Survival ] / Supabase connection
- Applied the initial SQL schema to the Tokyo Supabase project
- Added the public publishable key and Project URL as the default frontend configuration
- Updated the in-game brand to the official title

### v0.2.0 — Frontier Network foundation
- Added title/menu and loading screens
- Added account registration/login UI and local guest profile
- Added multi-server directory UI and server join foundation
- Added friend search/request, global chat and clan UI foundations
- Added optional Supabase client and initial SQL schema
- Kept the original island gameplay in the same project

### v0.1.0 — First playable prototype
- Added procedural island survival, combat, construction, research, industry and Aura collection