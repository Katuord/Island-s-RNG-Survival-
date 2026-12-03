# Island's RNG [ Survival ]

**Frontier Protocol · v0.12.0**  
**Live site:** https://katuord.github.io/Island-s-RNG-Survival-/  
**Repository:** https://github.com/Katuord/Island-s-RNG-Survival-

A browser-based island survival / RNG / automation game. The world is rendered as a continuous 3D environment with natural terrain, independently sized vegetation and props, harbor buildings, industrial machines and player/enemy characters. The visible world is not a Minecraft-style block grid; the grid is only used internally for placement and simulation.

## Play

1. Open the live site.
2. Create an account or sign in. The default method is **username + password**; an email sign-in option is also available.
3. Select a live server, then enter its shared island.
4. Emerald Harbor, the Grand Prix circuit and the Free Build District are safe zones. Visit the Supply Shop, quest board and arcade before exploring the island.
5. Explore, gather, build, research, automate production, fight enemies and bosses, roll Auras, and develop your character.

The password is never saved in browser storage. The **Trust this device** option persists the Supabase authentication session on that device so a returning player can resume without typing the password each time. Uncheck it on shared devices; signing out removes the session.

## Game systems

- **3D world:** continuous height-field terrain, rolling hills, mountain ridges, beach and forest areas, 3D harbor, buildings, distinct-size trees, shrubs, rocks, ore deposits, machines, players and enemies. Three.js is pinned to version 0.161.0 and loaded as an ES module.
- **Three safe districts:** central Emerald Harbor with a merchant shop, notice board, lamps and wharf; a large upper-left Grand Prix circuit with item boxes; and an upper-right free-build district with a dedicated arcade building and open residential plots. Teleport between the three districts with a 30-second cooldown.
- **Large world:** 112 × 112 logical cells underpin an island that is rendered as continuous terrain. The cells are not shown as cubes or visible tile borders.
- **Combat:** enemy waves, tougher enemy progression, bosses, health, rewards and character progression.
- **Run skills:** each level-up presents three choices in a Survivor-style pick screen. Skills stack and can be upgraded repeatedly during a run. Dying resets run-only upgrades.
- **Permanent skill tree:** a separate branching tree with persistent upgrades that remain after a run ends.
- **Aura RNG:** always-available ROLL, AUTO and FAST controls in a collapsible in-game panel. Aura collections and equipment are separate from run-only skills.
- **Construction and automation:** foundations, walls, traps, workshops, conveyors, miners, furnaces, generators, boilers, solar panels, turrets, log cabins, villas, greenhouses, wind turbines, water pumps and arcade cabinets. Each asset has an individual physical footprint, height and ground anchor; no visible Minecraft-style grid is used. Research unlocks later eras and recipes.
- **Arcade:** typing competition with same-server progress sharing, CPU ping-pong, reaction test, memory sequence, target rush and coin flip. The race mode supports CPU racing and invitations to players on the same server.
- **Adaptive performance:** device CPU/memory and measured frame rate adjust terrain detail, foliage density, render resolution, shadow quality and view distance automatically.
- **Community:** server directory, presence, player locations, friend requests, direct messages, global chat, friend groups, clan chat, Discord-style community servers with persistent text and voice channels, and direct audio/video calls. Microphone and camera begin OFF and are only requested after pressing their toggles.

## Shared multiplayer model

The project uses Supabase Auth, Postgres Row Level Security, Realtime and Storage. Players in the same server use one server-scoped world snapshot. The elected active server member acts as the current world host: the host advances shared world simulation and validates queued build, gather, damage, repair, crafting, research and shop actions. Other players send authenticated action records; their user IDs are assigned by the database, not accepted from client payloads. Player positions are updated through an authenticated database RPC. Host changes are detected from active server membership, and world snapshots use revision checks to prevent stale writes from overwriting newer ones.

This is a **shared-world multiplayer implementation**, not yet a dedicated authoritative game server. It has not been end-to-end load-tested with multiple independent accounts in this release. A dedicated server simulation, stronger anti-cheat validation, and high-concurrency load testing remain future infrastructure work. For a functional multiplayer check, open two separate browsers/devices, create two accounts, join the same server, and test player presence, shared gathering, construction, combat and chat.

## Backend

This build is configured for the Supabase project already connected to the live site. The browser uses only the project's publishable key. The Supabase service-role key is used only by the deployed `username-auth` Edge Function and must never be placed in `index.html`, `online.js`, or another public file.

Files:

- `index.html` — game UI and gameplay systems.
- `world3d.js` — Three.js world renderer and per-asset physical-dimension manifest.
- `activities.js` — hub teleport, minimap, race events and arcade games.
- `assets/atlas-spec.json` — non-uniform sprite-atlas layout specification for future generated art.
- `online.js` / `online.css` — login, profiles, server directory, multiplayer, community servers, text channels and voice/video call UI.
- `supabase_schema.sql` — original database schema.
- `supabase_multiplayer_v0_6_0.sql` — shared-world and username-auth database additions.
- `supabase/migrations/20261203001929_fix_server_player_locations_join_permissions.sql` — server join/leave cleanup permission hotfix.
- `supabase/migrations/20261203170000_discord_chat_servers_voice_calls.sql` — community server, text/voice channel, and call signaling schema.
- `supabase/migrations/20261203190000_fix_chat_server_rls_recursion_and_atomic_creation.sql` — fixes recursive server-membership RLS and adds atomic server creation.
- `supabase/functions/username-auth/index.ts` — username authentication Edge Function source.

## Local use

Use a browser with WebGL and internet access. The Three.js module and Supabase SDK are loaded from pinned/known CDN package URLs. Opening the site over a local static web server is recommended for ES modules; the GitHub Pages site is already served over HTTPS.

## Version 0.8.0

- Expanded the playable world from 88 × 88 to 112 × 112 while keeping the continuous 3D terrain renderer.
- Added three safe districts: the central harbor, upper-left Grand Prix circuit and upper-right free-build / arcade district.
- Added 30-second hub teleport cooldown, race circuit with rotating item boxes and 3D cars, CPU race mode and same-server race invitations.
- Added six arcade mini-games, including typing competition and ping-pong.
- Added individually proportioned log cabins, villas, greenhouses, wind turbines, water pumps and arcade cabinets with production behavior.
- Added an asset-dimensions manifest with atlas keys so a future single sprite atlas can replace procedural meshes without changing each object's physical scale.
- Added automatic quality scaling based on device capability and measured frame rate.
- Preserved username/password login, trusted-device session persistence, shared-world multiplayer, Aura rolls, run skills, permanent skill tree and community features.

## v0.8.2 — Performance, UI alerts and site identity

- Preserved the existing game systems and visual assets while making the title/login/server UI the first priority during startup.
- The Three.js renderer is now loaded only when entering the island; its animation loop pauses while the title/login/network menu is open or the browser tab is hidden.
- Static building meshes are no longer traversed and repositioned every frame when their state has not changed. World terrain-signature checks are less frequent.
- The main game animation loop is dormant outside the active world, and the in-game 3D renderer pauses while non-world tabs are open.
- Supabase startup is deferred until the browser is idle, and server-directory results are briefly cached to avoid duplicate network requests during login.
- Replaced native browser alert dialogs with a custom Island's RNG notification dialog.
- Added official page title, description, social metadata, SVG favicon, and web app manifest.
- No gameplay feature, screen, activity, asset, or menu was intentionally removed.


## v0.9.2 — Social Frontier, Biomes & Industry Expansion

- Added a clear in-world **NETWORK / CHAT** entry that returns to the original friends, messaging, groups, clans and server UI. The social UI now offers **島へ戻る（ゲーム再開）** while a server session is active.
- Added DM in-app alerts that open the correct conversation, a saved on/off notification preference, optional browser notifications, and typing indicators for direct and group chats.
- Added emoji and sticker quick inserts, secure private image/video uploads, selected-file previews, and inline playback/viewing in DM and group messages (15 MB per file, up to six files per send).
- Groups can search accepted friends by username or Player ID, select several friends when creating a group, and add selected friends later. Group membership RLS was updated to permit the owner to see the member list while preserving accepted-friend-only invites.
- Fixed the clan chat panel layout: message history scrolls independently and the message composer stays visible.
- Kept the 2D island canvas visible until WebGL has completed a successful first frame. If WebGL rendering fails, the playable 2D world remains available; the 3D camera resizes/resumes when returning from network UI.
- Added regional biome colouring, a collapsible biome HUD, rainy/foggy/thunderstorm weather windows, and saved biome tags.
- Added Aura entries for the requested starter tiers: Common 1/2, Uncommon 1/5, Rare 1/15 and Epic 1/25, while keeping the existing high-rarity collection and special Challenged classes.
- Added new factory equipment and materials: sawmill, stone quarry, crusher, glassworks, foundry, chemical plant, electronics lab, battery bank, water wheel, drone port, observatory, advanced assembler, planks, gravel, glass, steel, polymer, circuits and batteries.
- Old local saves keep their existing resources, inventory, buildings, Auras and progress. New resource slots default to zero when loading older saves.


## v0.9.2 — Social / Touch / World Stability
- Fixed server entry so a server join is performed once, waits for realtime presence before gameplay, does not call the login-resume path recursively, and does not reset the player's existing inventory/buildings/research/Auras.
- Fixed text entry so the game keyboard handler no longer prevents Space in chat fields. The in-game side panels can be closed by clicking the active sidebar item or the return-to-island control.
- Reduced repeated 3D scene work and render frequency on weaker hardware while retaining all scene objects and models. Added two-finger pinch-to-zoom and guarded tile placement while the pinch gesture is active.
- Added a unified Messages hub with DM / Global / Group shortcuts. Added image/video sending and previews to Global and Clan chat as well as DM and Group chat; files are stored in a private bucket with membership-aware reads.
- Reworked chat layout for short screens and mobile browsers so message history scrolls independently and the composer remains reachable.
- Added a separate player display name while keeping the login username independent. Login username changes are verified server-side against the current password and have an explicit warning / acknowledgement step.
- Added typing indicators for DM, Group, Global and Clan channels.
- Existing saves, Auras, resources and construction data are preserved; the new profile and attachment fields have defaults for existing accounts.

 
## v0.9.2 — Full viewport and server stability repair

- All front-end pages now scroll inside a fixed viewport; the sidebar, server directory, account editor, friend list, DM, global/group/clan chat and message composers no longer rely on the browser page height.
- Chat history has its own scroll area; message input, attachment preview, and send controls remain in the page flow and fit narrow screens.
- Hidden file-control attributes were removed from the four chat attachment inputs so the 📎 labels can open the file picker reliably.
- Returning from an in-game sidebar panel restores the previous pause state. Escape and the fixed 「島へ戻る」 control both return to the world.
- The in-world network button now opens the main Frontier menu; the 「島へ戻る（ゲーム再開）」 button returns to the active world.
- Server joins now have a 15-second realtime connection timeout and clean up the pending channel/session on failure.
- Reduced repeated 3D actor, machine-animation and biome signature work, capped medium/low pixel ratio, disabled expensive shadows outside high quality, and reduced unnecessary redraw frequency. All world objects and factory models remain present.
- Database group RLS recursion fix and private chat media permissions are included in the current Supabase project migration.


## v0.9.2 — Full UI clipping recovery
- Reworked the online shell to fit the viewport while allowing the navigation rail and main page to scroll independently.
- Responsive page grids, server/player lists, headings, action rows, profile forms and chat composers now wrap instead of being cut off at narrow widths.
- The return-to-island control is moved out of the content flow and the page gains safe bottom space so it does not cover the final controls.
- In-game panels now scroll at the section level; large dialogs and RNG panels receive viewport-bound heights and their own scrolling.
- Repositioned the biome, run-skill, quick-stat and action overlays on small screens; the bottom hint is centered correctly instead of being pushed past the screen edge.
- All game menus, 3D visuals, effects, HUD functions, chat channels and progression controls are retained.


## v0.9.3 — Smooth 3D World & Always-Available Return

- The 3D renderer now uses a consistent **30 FPS target** instead of capping low/medium graphics at 20/25 FPS. The measured FPS is shown in the in-world camera dock.
- Added in-world **zoom in / zoom out / reset camera** controls, along with the existing mouse wheel and two-finger pinch zoom.
- Added graphics presets: **AUTO**, **PERFORMANCE**, **BALANCED**, and **QUALITY**. The selected mode is stored locally.
- Player/enemy actor updates now run closer to the 30 FPS simulation cadence; machine animations and activity-zone visuals refresh more frequently for smoother motion.
- Graphics resolution scales more aggressively on low-powered devices while retaining the existing 3D terrain, vegetation, buildings, enemies and machines.
- Added proper disposal of old 3D scene materials and geometries when biomes, structures, enemies or remote player models are rebuilt, reducing long-session memory growth.
- Added a persistent top-centre **FRONTIER MENU** button while in the world. It remains available over in-game sidebar pages; pressing it opens the original Frontier UI. The existing **島へ戻る** control returns to the active world.
- No save data is reset by these rendering and navigation changes.


## v0.9.4 — Grand Prix Multiplayer, TP and Expansion

- Rebuilt Grand Prix as a live four-car lobby. The first entrant becomes host; later players entering the district receive a 「レースに入りますか？」 prompt and can join with 「はい」. The lobby is discoverable by nearby players and by a join request when using the district TP.
- Host can start at any time. The remaining grid places are filled with CPU drivers, up to four cars total. Added three-lap progress, driver roster, live positions, item boxes, touch acceleration and 3D car models.
- The waiting lobby is now a compact overlay so the actual circuit remains visible. Closing a host lobby or race informs the other participants.
- Fixed the TP button's click path with a direct capture handler. TP now snaps the 3D camera to the destination and immediately syncs the player's server position.
- Server entry has a first-frame watchdog: if WebGL does not render, the playable 2D renderer is activated instead of leaving a blank green world.
- Reduced 3D terrain tessellation, vegetation density, circuit draw calls, shadows and default device pixel ratio; AUTO quality uses hysteresis while targeting a 30 FPS render cadence. Actual FPS still depends on the device.
- Added Coral, Fungal, Crystal and Volcanic biomes; Lucky and PIXEL//SHIFT TRNG Auras; biome-exclusive Challenged-class discoveries; petroleum, titanium and silica deposits; and six new production buildings plus reinforced architecture.
- New production loops include oil extraction/refining, titanium plating, hydroponics, concrete mixing and crystal resonance. New research nodes unlock their buildings.
- Existing account saves and previously stored resources/buildings/Auras remain intact. New resource fields are added with zero defaults.


## v0.9.9 — Stylized 3D and Lightweight Rendering

- Retuned the world toward a clear, colorful, low-poly survivor-game look: faceted tree canopies, fuller forests, ground flowers, textured terrain, softly patterned water, atmospheric sky gradients and contact shadows.
- Replaced repeated per-enemy meshes and separate HP bars with shared instanced batches for bodies, heads, eyes, limbs, wings, horns, health bars and ground shadows. The number of enemy draw calls is now largely fixed instead of growing with every enemy.
- Added shared material and box/cylinder geometry caches, reducing duplicate GPU resources across machines and buildings.
- Batched building contact shadows into a single instanced mesh and replaced per-lantern point lights with lightweight emissive halos.
- Improved default AUTO presentation: it starts at balanced quality, uses a higher render resolution, and steps down only after sustained low FPS. The existing 30 FPS render cap remains.
- Improved the 2D compatibility renderer: it traverses only the visible tile bounds in diagonal draw order instead of allocating and sorting the entire 112×112 map every frame.
- Existing gameplay systems, races, industry, multiplayer and saves remain in place. Visual performance has been improved structurally, but actual frame rate still needs to be measured on the target Chromebook/device.

## v0.10.0 — Standalone Gartic Phone

- Gartic Phone opens directly over the title / Frontier menu. It no longer loads or teleports the player into an island world, and does not require an active game server.
- Gartic Phone invitations can be accepted from the notification overlay without entering an island.
- Fixed the activity module's access to the game state, save, HUD and toast functions through an explicit bridge; activity notices use the custom Frontier notification UI.
- The activity panel is mounted as a viewport overlay so it remains visible above both the title menu and the in-island HUD.


## v0.11.0 — Community Servers & Voice
- Added Discord-style public chat servers with member roles, persistent text channels and voice channels.
- New servers automatically receive a general text channel and a voice channel. Server owners/admins can add channels.
- Added direct audio/video calls from DM. Incoming calls have answer/reject controls, and the audio/video controls are OFF by default until the user enables them.
- Added private Realtime authorization for voice-channel membership, accepted-friend DM call sessions and incoming call alerts.
- Increased chat history height to use more of the available screen and moved custom notifications to animated top-edge banners.
- Voice/video uses browser WebRTC with STUN discovery. No TURN relay service is configured in this release, so strict NAT/firewall networks may prevent peer-to-peer connection.


## v0.12.0 — Gartic Phone AI & Community Fixes
- Replaced the old emoji-based CPU mini-game with a built-in semantic drawing engine. It reads prompts for subjects, actions, props and settings, then draws characters and objects directly on a canvas. A second CPU writes an interpretation, another CPU draws that interpretation, and the player guesses the final picture before the full chain is revealed.
- The CPU drawing engine runs locally in the browser and needs no external AI key or API. It is a procedural semantic artist, not a hosted neural image-generation service.
- Improved private friend rooms with a 90-second turn clock, automatic timeout advancement, drawing eraser, undo, a larger color selection and improved image compression.
- Fixed the community server creation failure. The old RLS policies recursively queried each other; they now use restricted membership helper functions in a non-exposed schema. Server creation is a single database transaction that creates the server, owner membership and default #general / voice channels together.


## v0.12.0 — Performance-first 3D World
- Switched the default renderer profile to LIGHT. The Three.js renderer now uses a low-power WebGL context, no antialiasing, reduced pixel ratio, lower terrain subdivision and shorter view distance. AUTO no longer upgrades graphics quality during short high-FPS windows.
- Removed the silent 2D compatibility-canvas fallback. The game requires a ready Three.js render before entering the island; WebGL startup or context errors display a custom diagnostic instead of pretending the 2D canvas is the 3D world.
- Added a generated 5×5 game-art sprite atlas manifest and shared-texture renderer path for forest trees, ore deposits, flora and survivor enemies. 3D machine, conveyor, terrain, player and race-car meshes remain native Three.js geometry.
- Rebuilt enemy presentation as atlas billboards inside the 3D scene with instanced rendering, shadows and live HP bars, while retaining the original low-poly mesh fallback when the atlas file is unavailable.
- Improved race-car 3D details, spinning wheels, aero parts and the checkerboard starting strip. CPU Gartic Phone artwork can combine the generated atlas with its procedural illustration fallback.
- Kept the CPU drawing sequence, local browser rendering, 90-second friend turns and full drawing tools.
