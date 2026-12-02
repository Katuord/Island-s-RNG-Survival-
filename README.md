# Island's RNG [ Survival ] — FRONTIER PROTOCOL

Browser-based island survival, Aura collection, base-building, industrial automation and the Frontier Network.

**Build:** v0.3.0  
**Game title:** Island's RNG [ Survival ]  
**Runtime:** HTML, CSS, JavaScript and Canvas 2D  
**Hosting:** GitHub Pages workflow (`.github/workflows/deploy-pages.yml`)  
**Online services:** Supabase Auth, Postgres, Realtime and Storage

## Web publishing

The repository now includes an automatic GitHub Pages deployment workflow. One initial repository setting is required:

1. Open this repository's **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Save. The workflow deploys the site on each push to `main`.

Site URL after GitHub Pages finishes its first successful deployment:

`https://katuord.github.io/Island-s-RNG-Survival-/`

The workflow is committed, but the public site is not considered live until the first successful Pages deployment appears in the Actions tab.

## Start locally

Open `index.html` in a modern browser. The survival game can run in local mode. Local progress is saved in LocalStorage. Guest profile details and a compressed guest icon are also stored in that browser.

## Files

- `index.html` — island game, title screen, player menu and community UI
- `online.js` — Supabase Auth, profiles, avatar uploads, servers, friend requests, DM, group/clan chat and cloud saves
- `online.css` — title screen, account cards, avatar and community styles
- `supabase_schema.sql` — database tables, storage bucket and RLS policies
- `.github/workflows/deploy-pages.yml` — automatic GitHub Pages publish workflow
- `.nojekyll` — serve the static app without Jekyll processing

## Account and profile images

The Account screen supports:

- Email registration, login, logout and password reset
- Player ID, display name and 160-character biography
- Profile icon from an HTTPS image URL
- Profile icon upload from PNG, JPG or WEBP (up to 4 MB)
- Image conversion to a 512-pixel WEBP before saving
- Cloud icon storage in the `profile-images` Supabase bucket for signed-in users
- Local guest icon saving in the current browser

The public avatar bucket allows image downloads, while upload, replacement and deletion are restricted to the signed-in user's own UUID folder. Only a Supabase publishable/anon key is used in browser code.

## Frontier Network features

- Multiple server entries (Tokyo, Osaka, Singapore and limited event server)
- Server join, player heartbeat and visible online player positions
- Deterministic island terrain/resource layout for players on the same server
- Player ID / username search and friend requests
- Direct messages between accepted friends
- Friend groups with invitations restricted to accepted friends
- Global chat and clan creation/join/clan chat
- Per-account cloud save storage

## Important multiplayer limitation

The network now synchronizes player presence and visible player positions on the same server. Terrain and resource-node placement is deterministic per server. However, the game simulation is **not yet authoritative/shared**: player-built structures, resource changes, enemy state, combat and raid progression are still local to each player's client. It must not be described as a fully shared-world multiplayer game yet.

## Supabase setup

The project is `islands-rng-survival` in the Tokyo region (`ap-northeast-1`). The database schema and storage bucket/policies have been applied to the linked Supabase project.

Before live account testing, configure the Supabase Auth URL settings:

- Site URL: `https://katuord.github.io/Island-s-RNG-Survival-/`
- Additional Redirect URL: `https://katuord.github.io/Island-s-RNG-Survival-/`
- Optional local test URL: `http://localhost:8000/**`

Email confirmation may be enabled. Registration sends a confirmation link back to the current site path. Test registration, confirmation, login, avatar upload, DM and group invitation with two separate test accounts.

**Never put a Supabase `service_role` or secret key in browser code or this repository.** The public publishable key is designed for browser use and relies on the database RLS policies.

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

### v0.3.0 — Profiles, community and deployment
- Added profile avatar previews, HTTPS image URL support and local/cloud image persistence
- Added avatar upload optimization and owner-only Storage policies
- Connected direct messages between accepted friends
- Connected friend-group creation, accepted-friend invitations and group chat
- Added clan chat and member state
- Added player-position broadcast, presence cleanup and deterministic per-server terrain/resource placement
- Restricted DM sending to accepted friends; improved RLS policy performance
- Added the GitHub Pages deployment workflow

### v0.2.1 — Supabase foundation
- Created the Tokyo Supabase project
- Applied initial accounts, server directory, friend, chat and cloud-save schema
- Added the publishable key and Project URL as the default frontend configuration

### v0.2.0 — Frontier Network foundation
- Added title/menu and loading screens
- Added account registration/login UI and local guest profile
- Added multi-server directory and server join foundation
- Added friend search/request, global chat and clan UI

### v0.1.0 — First playable prototype
- Added procedural island survival, combat, construction, research, industry and Aura collection