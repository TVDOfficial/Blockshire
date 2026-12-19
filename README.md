<p align="center"><img src="logo.svg" width="110" alt="Blockshire crest"></p>

# Blockshire

**Build a village. Grow a kingdom. Survive a living world.**

[![Play Blockshire](https://img.shields.io/badge/Play-Blockshire-527d3d?style=for-the-badge)](https://blockshire.vercel.app)

Blockshire is a browser-based, voxel-inspired 3D settlement management game. Begin with a single villager, establish a home, organise resource production, expand into surrounding territories and defend your growing civilisation against a dynamic world.

> **Development status:** Frontier — early playable prototype. The simulation and compatibility renderer are working; advanced GPU graphics and performance are still under development.

## Gameplay

- **Build and expand:** Place cottages, town halls, storage, wells, farms, mines, workshops, roads, bridges and defensive structures and street lanterns that illuminate the village after dusk. Purchase neighbouring territories using earned gold.
- **Manage a living population:** Assign villagers professions, gather resources, recruit settlers and equip guards. Workers visibly travel and perform tasks using obstacle-aware navigation.
- **Trade:** Wandering merchants enter from the world boundary, walk to a market or camp, offer trades, and depart. Repeat visits are separated by multi-day cooldowns.
- **Defend your kingdom:** Build walls, gates, archer towers and ballistas. Assign military professions, respond to raids and dragons, extinguish fires and repair damaged buildings. Guards and archers remain active during the night, while civilians return to their cottages or rest at camp.
- **Explore dimensions:** Unlock portals and travel between the Overworld, Nether and End.
- **Watch the world evolve:** Procedural terrain, deterministic scenery, staged wilderness tree regrowth without stumps, articulated characters with hand-attached tools, wandering sheep, cows, pigs and chickens, civilian sleep schedules, and day/night progression. The developed village footprint expands with construction and excludes new tree growth; woodcutters can gather from neighbouring forests.

## Management and construction

Click villagers to assign professions from the inspector. The workforce panel shows live role counts and filters. Buildings support level 2 and 3 upgrades with functional benefits. Blueprints reserve materials, show placement feedback and require an on-site builder; construction and upgrades use striped safety barriers. The Inspect tool identifies blocks, animals, resources and the supply chest. Traders have separate Sell (default) and Buy tabs. Click trees or deposits to assign a one-off harvesting job. Manual clearing on owned land and harvested resources in developed areas are permanent; wilderness resources regenerate. Tree farms provide managed, renewable timber inside the settlement.

## Land management

Use Expand land for the plot overview and claim adjacent territories. Green outlines mark owned borders. Click a building to move it (requires reconstruction, preserves level) or rotate it in 90-degree increments. Press R to rotate a blueprint before placing. Flatten copies a selected terrain height to clear, owned 3×3 land. Traders roam during visits; new villagers and merchants have persistent randomly generated identities. Animal eyes are front-facing only.

## First-person Field Kit

Choose **Walk around**, switch to **First person**, then open **Tools** (desktop: **T**). Choose **Inspect**, **Pickaxe** or **Torch** (desktop: **1**, **2** or **3**) and use the on-screen action button or **E**. Inspect can open the supply chest. The pickaxe previews one shallow cut on eligible owned ground and requires confirmation; **Undo** or **U** restores the latest untouched cut while the kit is open. Digging doesn't award resources. Up to three temporary torches provide light and go out when you leave Walk mode.

## Release version

The bottom of **Settings** shows the application version, separate from the save format. The version in `index.html` is the source of truth and also labels the game assets so new releases do not pick up cached copies.

Before **each push to main**, use a fresh copy of the remote tip and include the new version in the release commit:

```bash
git fetch origin main
node scripts/version.cjs bump patch   # use minor for features or major for breaking releases
node scripts/version.cjs check origin/main
node --test tests/version-rules.test.cjs
git add index.html
```

Pushes that change only Markdown notes (`docs/**/*.md` or root `*.md`) keep the current version and still pass the check; every other change needs a higher version.

The first versioned release is already set to **0.1.0**; on that release run `check` without bumping again. To resync asset URLs after an HTML merge, run `node scripts/version.cjs sync`. Use plain semantic versions (for example `0.1.9` → `0.1.10`), not zero-padded fields. Preview releases use the same preflight against the currently deployed baseline; a promotion reuses the version of the tested build.

Release tested Blockshire updates to `TVDOfficial/Blockshire`'s `main` branch with a non-forced push. Verify both the new commit on `main` and the version shown at the bottom of Settings on [blockshire.vercel.app](https://blockshire.vercel.app/). A successful push or a separate Preview link does not establish that the live game has updated.

GitHub Actions checks pull requests and pushes targeting main against the previous revision. This reports a bad push; it does not by itself stop hosting from deploying it. Keep the local check in the release workflow, and require the CI check in branch protection or hosting deployment rules if enforced blocking is needed.

## Getting started

No account, API key, server-side database or build step is required.

```bash
git clone https://github.com/TVDOfficial/Blockshire.git
cd Blockshire
python -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000) in Chrome or Edge with hardware acceleration enabled. A local HTTP server is recommended over opening files directly.

Start by assigning your first villager to woodcutting, then place a cottage. Recruit another settler once housing and resources allow. Use the **?** menu to explore the developed kingdom scenario and experiment with defensive systems. The scenario backs up your current village locally.

## Controls

| Input | Action |
| --- | --- |
| Left-click | Select an object or place a building |
| Left-click + drag | Orbit the camera |
| Right-click / middle-click + drag | Pan the camera |
| Scroll wheel | Zoom towards the cursor |
| WASD | Move the camera |
| Space | Pause or resume |
| Escape | Cancel placement |
| Home | Focus the settlement |
| Map | Aerial overview |
| Defence | Toggle defensive coverage |
| HD | Toggle higher-resolution rendering |

The people, inspector, construction and territory panels can be collapsed.

## Technical architecture

| Component | Technology |
| --- | --- |
| Interface | HTML, CSS, vanilla JavaScript |
| Primary rendering | Three.js r160.1, loaded from jsDelivr |
| Fallback rendering | Native WebGL2 and depth-tested Canvas compatibility |
| Simulation | Client-side resource, population, construction, navigation and event systems |
| Persistence | Browser localStorage (save key: `blockshire-save-v2`) |
| Hosting | Static web hosting / Vercel |

The Canvas renderer starts first so the world remains visible while the GPU renderer loads. The game upgrades to the advanced renderer when supported and falls back if initialisation or rendering fails. The compatibility renderer does not reproduce all GPU shader effects.

### Repository structure

```text
Blockshire/
├── index.html   # Game interface and styling
├── game.js      # Simulation, rendering, navigation and input
├── logo.svg     # Original voxel crest
├── favicon.svg  # Browser tab icon
├── README.md    # Project documentation
└── vercel.json  # Static hosting configuration
```

### Deployment

Import this repository into Vercel as an **Other** (static) project, using the repository root. No environment variables or application build step are needed. The production branch is `main`.

### Saves and troubleshooting

Progress is stored in the current browser and origin, not synchronised to a server. Moving from a local file to a hosted domain creates a separate save location. Clearing site data can remove saved progress. The developed kingdom scenario supports local backup and restore.

If the viewport fails to render, try an updated desktop browser with hardware acceleration enabled, or append `?cpu=1` to the URL to use Canvas compatibility mode. `?offline=1` skips the external Three.js import.

## Roadmap

- Improve water, material quality, lighting, animation and asset detail.
- Continue refining collision avoidance, navigation and simulation balance.
- Expand technology, biome variety, production chains and world events.
- Improve interface accessibility and large-kingdom performance.
- Explore cloud saves, multiplayer and player trading in later releases.

## Known limitations

Frontier is a single-player prototype with procedural assets, a client-side simulation and local saves. The advanced Three.js and WebGL2 renderers still need testing across GPU-enabled browsers; compatibility rendering has been tested in previous development iterations. Multiplayer and cloud synchronisation are not implemented.

## Feedback

Report bugs or suggest features through [GitHub Issues](https://github.com/TVDOfficial/Blockshire/issues). Include browser and OS, rendering mode, steps to reproduce and a screenshot where useful.

Blockshire is an independent voxel-inspired project and is not affiliated with Mojang or Microsoft.

## Village time

A normal day lasts 6.5 minutes (five minutes awake, 90 seconds at night). Sunrise 06:00, lanterns on at 19:00, bedtime 21:00. Manual or automatic night skipping requires all local civilians asleep and no active fires or enemies. Guards and archers remain on duty. Calendar upkeep and resource growth are preserved; construction does not advance instantly.

## Fishing, transport and technology

Build a fishing dock on a dry riverbank and assign a Fisher. HD mode adds jumping fish. Road signs are editable and display labels in the world. Two completed boat harbours on the same connected waterway allow explicit boat journeys and automatic fallback routes when walking is impossible. Redstone components require a town hall and five villagers; the powered mob grinder requires eight villagers and a blacksmith. Redstone is mined or collected at mines. Connect a lever via wire to lamps or the grinder. The grinder currently produces timed loot, not individually simulated hostile mobs.

## Households

Each cottage houses one household. Travellers walk in when a house is vacant (normally within two game days if accessible). Eligible unrelated adults pair and share a cottage, freeing another house. Couples may have two children; children mature after five game days and are assigned homes before immigrants. Adults eat two food daily, children one. No recruitment fee.

## Civic progression

Town Square population cap 6; upgrade to Town Hall (16), Grand Town Hall (32), Civic Palace (64). Each upgrade requires population, completed cottages and materials. Elect a mayor and individually enable five optional policies: idle jobs, food balance, paths, signs, repairs. Cottages house one adult at level 1, a couple at level 2, and two children as well at level 3. Population caps prevent new births and immigration but never remove existing residents. Upgraded buildings have visual improvements and inspector descriptions. Existing family households are retained.

## Kingdom progression and background simulation

Open Kingdom progression for the six permanent ranks. Population, plots, civic upgrades, industry, defences and royal buildings gate advancement. City rank unlocks additional settlement halls; residents and buildings are grouped by nearest hall, with optional local mayor job assignments and a shared treasury. Kingdom and Empire raise population limits to 150 and 300. Royal food and guard policies are opt-in. Raiders scale with rank. Normal speed and pause are the only speed controls. Background simulation is on by default; use ?dev=1 and Help > Developer settings to disable it. Hidden tabs use a simulation timer without rendering. Browser freezing/throttling may interrupt progress. Page hide saves the current world; no offline catch-up is applied.

## Clear village

Select an adult villager and choose Clear village to temporarily clear wild trees, stone, mineral deposits and bushes on claimed land. They use normal gathering animations and deliver supplies to storage. Farms, livestock and buildings are untouched. Cleared nodes do not regrow. The worker returns to the previous profession when finished or cancelled; cargo is delivered before cancelling. Blocked resources are retried and reported rather than silently skipped.

## Custom HUD layout

The HUD measures the actual header, footer, toolbars and notices to keep side panels clear. Use Layout to move the title, resources, clock, villagers, inspector, construction, minimap, camera toolbar and panel controls. Drag outlined widgets or focus a widget and use arrow keys. Done saves positions locally, with separate desktop and narrow-screen layouts. Reset layout restores defaults. Custom positions may overlap by choice; all widgets are clamped inside the viewport.

While placing or moving a rotatable blueprint, press R or click Rotate 90° in the placement controls. The 3D ghost, facing arrow and orientation update immediately; the chosen rotation is retained when built. Escape cancels. Symmetrical road tiles and wires do not show a rotation control.

## Audio

The soundtrack and effects are original procedural Web Audio compositions, with no external samples, paid services, or third-party music. Day/night and danger music, water ambience, wildlife, UI feedback, work, footsteps, construction, resource delivery and combat cues are generated locally. Audio starts on a user gesture. Settings (gear beside Help) control music and sound effects independently, with persistent volume sliders (35% music, 60% effects by default). Audio is muted while the tab is hidden. No audio assets need downloading or attribution.

### Real-time background mode

The hidden tab uses a dedicated worker heartbeat (with timer fallback) and runs simulation at normal speed without drawing. There is no accumulated simulation debt, and no accelerated catch-up on return. Callback delays over 1.5 seconds are treated as suspension and skipped. Browser freezing/discarding can still interrupt progress. Closing saves the game and does not accrue offline time.

### Responsive HUD and lighting

Widgets can be dragged directly by their handles (or panel headings); use Layout to reset. Resource counters and Settings are more readable; touch supports orbit, two-finger pan and pinch zoom. Small and landscape phone screens use scrollable controls. Lighting uses a shared time-of-day curve for Three.js, WebGL2 and canvas fallback, with darker blue moonlit nights, warm local lamps and dimmed water. The clock is not changed by the lighting system.

## Expanded world

World bounds are 144 × 144 blocks (81 claimable 16 × 16 territories), with original coordinates preserved. The minimap and expansion view cover the new bounds. Distant wilderness uses simpler tree geometry, while close detail is unchanged on camera rotation. Camera movement no longer disables reflections or lowers rendering resolution. Dynamic shadows update when geometry changes. Villager separation uses gentle sideways movement; narrow passages allow temporary overlap rather than deadlocking.

## Graphics settings

Settings > Graphics or the quality button opens persistent HD, Auto and Low presets and individual shadow, light-halo bloom, water and fish toggles. HD is default. Camera movement does not disable effects or lower resolution. Native WebGL2 caches static shadow maps and updates a separate moving actor depth map. Three.js updates shadows on geometry changes. CPU fallback does not support GPU shadows or reflective water.

## Workplace prerequisites

Specialist professions require completed buildings in their realm. Mine/farm/barracks support 2, 3, 4 staff at levels 1–3; fishing dock, animal pen, blacksmith, tower/ballista and well support 1, 2, 3. Staff are assigned to individual workplaces; the inspector shows occupancy and next-level capacity. Temporary clearing and manual gathering orders do not require a workplace and reserve the normal profession. Excess staff become Idle. Basic gathering and building remain unrestricted.

## Building placement grid and tools

Grid and Snap toggles appear during construction or relocation. Both default to on and save locally. Snap aligns odd-sized buildings to integer cell centres and even-sized buildings to half-integer centres. With snap off, multi-tile structures use quarter-block positioning; single-tile infrastructure remains aligned. Occupied terrain cells determine ownership, water and height validation: buildings can touch the edge of claimed land and span adjacent owned territories. Hammer, pickaxe, axe and hoe heads are turned 90 degrees around the shaft before the grip/shoulder animation.

## Recreation and roads

Village construction includes parks, benches, flower beds and fountains. Idle adults visit recreation sites and children choose reachable play areas near home. Bench visits reserve a spot; villagers rest beside benches. Roads use textured earth, cobble or quartz and automatically form matching steps on the lower road tile when connected to a higher road tile up to one block above. Children use stable destinations, builders use reachable approaches, and resource deliveries select accessible storage.

## Underground mines and logistics

Miners wear yellow hard hats with headlamps and work out of sight underground during daylight. Level 1 miners deliver each load themselves. Level 2 unlocks a 24-item animated minecart and one Hauler job; level 3 increases capacity to 40, adds a second Hauler and increases extraction speed. Without active haulers a miner collects the full cart. The mine inspector lists miners, underground occupants and haulers; click names to reassign. Job capacity is role-specific. Reassigning or sleeping releases underground state. Cart stock is saved with the mine.

## Performance and builder recovery

Static resources are rendered in 16 independently updated scenery chunks. Chest and construction changes no longer regenerate every tree. Grid routing uses a priority heap, cached edge checks and failed-route memoization. Builders retain idle routes, recover from blocked starting positions, probe one approach per retry and temporarily skip inaccessible jobs. The minimap terrain and unchanged HUD markup are cached. Diagnostics expose path search totals and maximum search duration.

## Raised foundations and livestock

Buildings may span unequal dry owned terrain; masonry fills the height difference without flattening neighbouring terrain. Herders reserve individual wild animals, approach from a safe offset, lead them by a visible rope, and escort them through a swinging gate into their assigned pen. Animal species are retained. Pen upgrades increase capacity, staffing and daily food production, with breeding at level 2 and faster breeding at level 3. Farm upgrades increase harvest yield and speed and add hay, barrels and covered storage. Every adult profession has a distinct outfit and appropriate tools. Existing upgrade benefits remain in place.

## Relocating the settlement centre

Select the town square or hall and choose Move. The whole centre (hall, supplies, lighting and plaza) relocates instantly for free, preserving government, rank, building level and population capacity. The normal placement grid, rotation and owned dry land checks apply. The original centre position remains the default for old saves until moved.
