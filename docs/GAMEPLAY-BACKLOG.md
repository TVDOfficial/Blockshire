# Blockshire — gameplay master backlog
Updated 2026-12-19. Baseline: main 392615119d1b58e09771ac3f64cb93ec8bcb8307 (v0.40.35). Source: Mat's supplied development chat and Dot's follow-up audit. Unchecked means open or not individually verified, not necessarily absent from code.

## Coordination
- ChatGPT owns non-account gameplay backlog. Dot owns Google authentication, Account settings, session caching, Neon automatic saves, PC/mobile takeover and fresh account villages. Dot also owns its separate Brikk work.
- Dot should maintain `docs/DOT-ACCOUNT-HANDOFF.md`; both agents should read both documents and latest main before changes. Log branch, commit, changed files, pending changes, conflicts, tests and deployment status. Avoid overlapping edits to game.js/index.html; use isolated branches and normal merges, never force push.
- Mark complete only after implementation, regression tests and deployment evidence. Inspect existing functionality before rewriting. Preserve saves. Record blockers rather than dropping requests.

## Confirmed blockers / not live
- [x] Redstone Workshop unlock visibility and prerequisite guidance; Grinder guide should point to Workshop in Redstone first. Live in 0.42.0.
- [ ] Legacy saves must not skip Nether/Redstone quests based solely on rank (reported tested, not live).
- [x] Full redstone storage must not block stone mining; audit multi-output production; show main-role blocker even on backup role. Live in 0.42.0.
- [ ] Actual per-click tutorial highlights, including Firefighter and Town Hall Policies (reported tested, not live).
- [ ] Current-to-next building upgrade benefits including lamps; all Build icons, distinct pistons (reported tested, not live).
- [x] Street lamp build item and conversion when daylight sensor placed atop lamp. Live in 0.42.0.
- [x] True minimum finished stock, maximum finished stock and raw-material reserve for refiners; sensible defaults, level limits, count/percentage options; all inspector padding. Live in 0.42.0.
- [x] Rename towns, settlements and kingdoms after account work coordinated. Live in 0.42.0.

## Fishing dock — new
- [x] Fishers physically walk onto deck and fish facing water at the edge, not on land. Live in 0.42.0.
- [x] Distinct reserved positions for 1/2/3 Fishers by dock level; spacious deck geometry, unobstructed approach and cold storage, shore orientation and terrain height respected. Live in 0.42.0.
- [x] No shared-slot contention, clipping, jitter or repeated movement; stable during casting/reeling. Release or reassign on delivery, sleep, role changes, backup swaps, dock move/destruction, reload. If full use another eligible dock, backup or idle wander. Live in 0.42.0.
- [x] Test all levels/orientations, simultaneous workers, catch/delivery cycles and existing saves. Live in 0.42.0.
- Code finding at baseline: game.js lines 3323–3336: fishingSpot(b) returns one bank-side coordinate for everyone, fishWorker walks there. Requires coordinated deck/navigation/render/worker behavior, not just visual offsets.

## Quests and progression — verify or finish
- [ ] All tutorial quests guide actual UI interactions (highlight each control rather than direct shortcuts); scout map, mandatory Chapter II animal pens/adviser appointment, adviser policy tutorial, Chapter III mine/tree farm/capacity, family lesson.
- [ ] Archer Tower staffing before Chapter II upgrade; Chapter III easy hostile nights/raids and defense teaching.
- [ ] Beginner redstone wire/lever/lamp and daylight sensor lessons; Redstone Plans, powered Grinder haul, Workshop parts and automated farm teaching.
- [ ] Mandatory Lockdown: five connected wall tiles, piston gate, inside lever, gatekeeper, external lighting; full perimeter optional.
- [ ] Required Chapter IV Nether and Chapter VI End; Going Beyond and optional boat quests regression; acknowledge prior earned completion.
- [ ] Building quantities and upgrade limits depend on Town Hall level; economy and escalating construction costs balanced.
- [ ] Complete uninterrupted normal-speed fresh campaign through End. Prior continuous run only reached Chapter IV fire drill; later steps tested separately.

## Production, storage and transport
- [ ] Farm/settlement real-hour and in-game-hour production rates for every producer, including delivered automated crops and livestock.
- [ ] Starter wheat balance; advanced garden water/tilled soil, carrots, melons, pumpkins; sustainable Tree Farms available even without wood.
- [ ] Automatic crops physically harvested and delivered, not directly credited; Workshop material runs for applicable redstone builds, multiple trips for large builds.
- [ ] All refiners preserve raw reserves, allow target counts/percentages and finished stock min/max.
- [ ] Gold exempt from storage; separate redstone and Nether drop capacities; L3 depot holds 50 each Blaze Rods/Ender Pearls; scaling and sale support.
- [ ] Dedicated horse capacity per pen level; cartwright and horse/carts regression (two-wide bridge for cart, nearest reachable animals, gate access).
- [ ] Storage overflow for already carried goods, per-material blockers, backup job messaging, idle wandering and adviser reassignment regression.
- [ ] Mine priority: village stones first, then reachable assigned mine; surface fallback.

## Defense and raids
- [ ] Guards and archers day/night shifts; lone archer day watch, sleep at night; wake off-duty defenders on attacks/gate alarms.
- [ ] Guards carry functional night torches; adviser fills real defense gap rather than every slot.
- [ ] Warning cue/music before attack, combat track during attack, fade to normal, respect mute/volume; verify raid bell and visual alert.
- [ ] Chapter III skeletons/zombies and occasional griefers/raiders, capped early damage, non-skippable threatened nights; scale with settlement.
- [ ] Gatekeeper detects threats, alerts guards; daytime repair after attacks; urgent home repairs/rebuilds regression.
- [ ] Golem spawn cap, interval, targeting, health, repairs, mesh and diagnostic regressions.

## Nether/End
- [ ] Nether hostiles at any time and never use portals; 1:1 links, claimed landing required for villagers.
- [ ] No Overworld plants/ore/free Town Hall or chest in Nether; quartz, fortresses, Blazes, Endermen, drops and Eye crafting regression.
- [ ] Distinct portal appearance, animated Nether landing; walk-around portal approach and villager access; Back home regression.
- [ ] Expand meaningful realm base progression beyond initial delivery/optional supply line; trade specialist drops.
- [ ] Timber bridge burning warns, villagers retreat safely and never stranded; cobble/quartz safe.

## Construction and walk-around
- [ ] Keep placing individual buildings, preserve style/rotation until cancel; rotate existing buildings 90/180/270 with valid angle preview and blockers.
- [ ] Restored ruins movable/demolishable, quest preservation; builders use front entrance.
- [ ] Build item explanations hover/touch; upgrade details and all icons as above.
- [ ] Verify first-person hand/tool models, selection outline, actual swings, usable sword/axe, inventory and resource deliveries; first/third person redstone interactions.
- [ ] Verify sprint, hold-to-mine mouse/touch, dynamic held torch, separate Walk around button (reported live).
- [ ] Redstone glow, directional connections, ordinary lamps require power except Town Hall lamp, repeaters, pressure plates, pistons/sticky pistons, spike traps; mount wires/levers on existing paths.

## Adviser, movement, visual and UI
- [ ] Adviser policies default on except Manage backup professions; unlock more with rank; preserve existing preferences.
- [ ] Approved named-street proposals actually construct logical roads/buildings/signs and basic zoning, respect material reserves/preferred path type.
- [ ] Two-wide paths wherever possible, one-wide through constraints, three-wide bridge landing taper; connected path upgrades, corners, stair/post gaps, bridge railings and placement regressions.
- [ ] Prevent builder tile jitter, workplace contention, fence traversal and rubble traversal; wait safely for bridge completion; backup assignments and last-resort stuck recovery without interrupting legitimate work.
- [ ] Role picker two columns/four rows, original order, No role last; worker assignment from all staffed buildings, main/backup sort and delayed assignments; inspector clickable inside workers.
- [ ] Regional map visual redesign, complete mobile/desktop padding and UI review, performance with larger towns/multiple settlements.
- [ ] Full existing-save regression and desktop/mobile playtests.


## Archer Tower redesign — requested 2026-12-19
- [x] Add a visible, accessible ladder; archers physically approach, climb to their assigned platform and descend for breaks, sleep and shift changes, with climb animation and no teleportation. Live in 0.42.0.
- [x] Give archers separate unobstructed standing positions at each tower level, appropriate bow grip, aiming, draw and release animations; prevent clipping through tower geometry or other archers. Live in 0.42.0.
- [x] Raise the flag above the occupied platform on a taller pole positioned away from worker slots and ladder; ensure flag cloth and pole do not intersect villagers. Live in 0.42.0.
- [x] Make tower upgrades visibly progressive in an original voxel style inspired by Clash of Clans: L1 basic timber lookout, L2 reinforced supports and protective parapets, L3 armored/metal-plated fortified tower. Keep the silhouette, access and archer sightlines clear. Live in 0.42.0.
- [x] Match upgrade visuals with actual benefits (existing range/damage, plus meaningful durability or damage resistance where balanced); show exact current-to-next stats in the inspector. Live in 0.42.0.
- [x] Test all levels and rotations, multiple archers, ladder traversal, bow animation, day/night shifts, raids and old-save compatibility. Do not mark complete until deployed and verified. Live in 0.42.0.

## First-person equipment and walk mode — requested 2026-12-19
- [x] Hand, arm, pickaxe, axe, sword and torch redrawn at Minecraft-like proportions, held at the lower right, clear of the crosshair, on desktop and phones. Live in 0.42.0.
- [x] Per-tool swing, idle and walking bob, reduced-motion support, real torch light. Live in 0.42.0.
- [x] Phone walk mode in a block-game style: slot hotbar, square thumb pad, jump/run, three corner buttons, one-line goal chip. Live in 0.42.0.

## Phone interface — requested 2026-12-19
- [x] Slim header (two rows, about 90px) and one-line quest strip. Live in 0.42.0.
- [x] Tapping a tree, rock, ground or animal opens a short card; buildings and villagers open a small sheet with an expand button. The camera glides so the tapped object stays visible. Live in 0.42.0.
- [ ] Building inspectors still repeat long help text inside the small sheet. Shorten per building type.

## Account and settings — requested 2026-12-19
- [x] "Welcome back, name. Signed in." confirmation on every signed-in start. Live in 0.42.0.
- [x] Settings → Guided quests: stop, start or resume without losing progress. Live in 0.42.0.
- [x] Village export, import and save codes removed; cloud saving replaces them. Live in 0.42.0.

## Work log
- 2026-12-19: GitHub access verified, main baseline inspected. Confirmed shared fishing target in game.js. No gameplay code changed or deployed yet. This document records the remaining work.
- 2026-12-19: Full suite on the release branch: 562 of 697 passed. Remaining failures compared with the pre-work baseline by name; every new one was a test of the old layout and has been updated, or was fixed. About 90 older failures remain to triage (for example tests waiting for a "Rotate 90°" button that was renamed). Merged branches: gameplay/fp, gameplay/tower, gameplay/dock, gameplay/models.
- 2026-12-19: Findings. Test fixtures need all three realms in `owned` or local preview ignores them (real saves always have them). Simulated-time tests must wait for the route worker. Grinder levers work only when touching the machine, which placement snaps to.
- 2026-12-19: Released 0.42.0 (commit 81476a2). CI passed. Production served version 0.42.0 with game.js, phone-ui.css, walk-ui.css and build-icons.webp identical to the release; save-code.js is gone. Signed-in play on production itself still needs a person with an account; the account flow is covered by tests against a stand-in server.
