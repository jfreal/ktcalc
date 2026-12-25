# Changelog

## December 2026 - Abilities and matchup data checked against the official rules

Compared with the team rules on warhammer-community.com, up to the 2 December 2026 update.

- **Close Assault** now triggers on two or more *fails*: discard one to retain another as a normal. It used to trigger on two or more *successes*, which overstated it. Four dice at 3+, damage 3/3, into a 4+ save: 5.89 average before, 4.91 now (4.05 without the ploy).
- **Feel No Pain** only rolls for a hit of 3 or more damage, on Shoot and Fight, with or without Saintly Relics. Weapons doing 1 or 2 damage are no longer reduced, and neither is Curse of Rot's 1 damage.
- **Dueller**: each normal success can now parry a crit (not against Brutal). It used to give crit parries a second cancel instead.
- **Murderous Entrance** follows your first strike of any kind, and spends a normal before a crit. It used to need a crit strike, and spent another crit first.
- **Waaagh** is gone from the Fight dropdown. The current ploy gives Balanced, which is already in Reroll; old links that used Waaagh load with Balanced.
- **Just a Scratch**: the version that can ignore a crit is now labelled `JaS 2021 (Any)`. The current rule is `JaS (Normals)`.
- **Saintly Relics** wording: one attack dice per turning point, with each Round its own turning point. The numbers are unchanged.
- **Matchup data**: corrected 40 weapon profiles and 18 operatives (saves, wounds, a move), removed one deleted profile, and fixed every Krak grenade (Saturate, not Heavy). Chaos Cult's Sickening Aura no longer worsens ranged shots, because it now needs control range. The matchup table and its tournament check are regenerated.
- Old share links that name Dueller2021 or MurderousEntrance2021 still load.

## December 2026 - Fight strike order simulates both dice when the enemy holds a crit

- When a fighter holds both a crit and a normal, the Fight engine now simulates crit-first and norm-first against the enemy's actual strategy even if the enemy still has a crit. Crit-first stays on a tie. Default 3/4 Max Dmg, 1 crit + 1 normal on 7 wounds into 1 crit + 2 normals on 10, used to strike the crit first and leave the enemy on 6; leading with the normal leaves them on 3.

## December 2026 - Feel No Pain does not roll for Devastating a save already blocked

- Devastating is not damage from an attack dice. A critical save that blocks the die still leaves the Devastating damage, and Feel No Pain no longer shaves that leftover. A crit that lands with Critical Dmg of at least 1 still gets one roll, which subtracts 1 from that die (Critical Dmg plus Devastating). Saintly Relics still ignore only the attack damage; the Devastating that remains does not keep a Feel No Pain roll.

## November 2026 - Purity Seal and Indomitus match the published two-fail trigger

- The January 2026 Angels of Death PDF (same wording in April 2025) says both **Purity Seals** and **Indomitus** fire "if you roll two or more fails". The calculator already did that. The hovers no longer claim the official rule is two unmodified 1s, or that the benefit is slightly overstated.

## November 2026 - Accurate weighs saves and Piercing on a shoot

- **Accurate no longer keeps a normal a save will wipe.** How many Accurate dice to retain is still decided before the roll. On a shoot that choice is now expected damage after the defender's saves, cover, and Piercing Crits, the same score Punishing, Severe, Rending, and Mystic Scry already use. One die at BS 4+, Accurate 1, damage 3/5, and Piercing Crits 2, into three dice at 3+ with one cover save, used to report 0: the retained normal does not turn Piercing on, and the cover cancels it. Rolling is a crit on a 6 (damage 5, about 0.83), and the one defence die Piercing leaves cannot cancel that crit.
- Fights, and shots with no defender to score, still rank by pre-save damage. Feel No Pain and Saintly Relics stay out of the score.

## November 2026 - Clearer result names

- **Kill Chance is now Operative Incapacitated.** On phones it shows as `Op Incap`.
- **Injury Chance is now Left Injured.** It counts only results where the target is below half wounds and still alive, so a high incapacitated chance leaves a small Left Injured chance. The new name makes that clear.
- The Fight results say `Incapacitated:` instead of `DeathChance:`. The Comparison Matrix title and its combined column say `Incapacitated %` and `Incap%` instead of `Kill %`.

## October 2026 - Curse of Rot fixes

- **Curse of Rot is no longer offered on the Shoot defender.** The ploy is used when a Plague Marine is shooting or fighting, not when it is being shot. Old share links that set it on a defender load without it.
- **Curse of Rot damage no longer depends on the weapon's hits.** The defender always rolls its defence dice, but a Shoot that scored no hits used to skip that roll, so a 0/0 weapon (or a shot that missed) dealt no curse damage. The one remaining link is Piercing Crits: a retained crit removes defence dice, so there are fewer chances to roll a 3. Example: a sure-miss shot against three defence dice now averages 0.5 curse damage (three dice, one in six each a 3), the same as a shot that hits.

## October 2026 - Injured fighters in multi-round fights

- **Fight with Rounds above 1 now applies the Injured rule.** A fighter that starts a round below half its starting wounds rolls with its WS worsened by 1 (no worse than 6+). Before, a fighter wounded in round 1 kept hitting as if unhurt, so damage after two rounds came out as about double round 1's.
- Example: WS 4+, 1 attack, 10 wounds, taking a 6-damage crit each round. Round 2 now hits on 5+, so its expected damage over two rounds is 1/2 + 1/3 of a hit, not 1.
- Exactly half wounds is not injured. Round 1 is unchanged. Shoot is unchanged (an injured defender's saves are not affected).

## October 2026 - Curse of Rot

- Added the Plague Marines firefight ploy **Curse of Rot**. Tick it on the Plague Marine: the Shoot attacker or defender (advanced checkbox on the attacker), or a Fight fighter (advanced).
- Each 3 the enemy rolls is a fail it can't re-roll. On Shoot, a Plague Marine attacker adds 1 damage per defence-dice 3 (Feel No Pain applies to each); a Plague Marine defender turns the attacker's 3s into fails. On Fight, the other fighter takes 1 damage per 3 before any strike.
- Exact on Shoot: the engine splits off the 3s and re-rolls only the other dice with a fresh D6. Tests check it against brute-force enumeration for no re-roll, Ones, Relentless, Balanced, and Double Balanced.
- Share links carry it as `curse`.
- Clicking a checkbox's text now ticks it (Shoot and Fight ability boxes, and the Advanced toggles). Before, only the box itself responded.

## September 2026 - Cloudflare Workers deploy, cut over from Netlify

- The site deploys to Cloudflare Workers static assets on every push to main, with a Preview URL on each pull request. Cloudflare serves ktcalc.com (cut over from Netlify on 2026-09-30). Netlify is paused and kept only as the rollback; see `CLOUDFLARE_CUTOVER.md`. No change to the app itself.

## September 2026 - Severe and Rending are optional

- **Severe and Rending are no longer forced.** Both rules say "you can". One die at BS 2+, normal 5, crit 3, and no saves used to turn every success into a crit for 2.5 expected damage; leaving the normals alone is 3.83. Two normals under Severe became 1 crit + 1 normal (8) instead of 10. One crit and one normal under Rending became two crits (6) instead of 8.
- The dice step now scores take against decline through the same damage ranking Punishing uses, including Devastating and, on a shoot, expected damage after saves, cover, and Piercing Crits. The decline is kept only when it is strictly better; ties still convert. When Severe does fire, that line still blocks Rending.
- Fights and callers with no defender still rank by pre-save damage (a critical save counting as two normal saves on defence).

## September 2026 - Mystic Scry and Punishing weigh saves and Piercing

- **Mystic Scry and Punishing no longer pick the higher raw-damage line when a defender is in the shoot.** One rolled normal and one fail at 3/4 damage used to keep two normals (raw 6 beats a crit's 4). Against one cover save and Piercing Crits 1, the cover blocks one of those normals (3 through) while the crit removes the cover die and 4 gets through. Punishing's take-versus-decline choice used the same blind score, so it could lock a normal that a save made worse than declining.
- On a shoot, each candidate is scored with the shot's own damage resolution against that defender's saves, cover, and Piercing. Defence dice, fights, and callers with no defender still rank by raw damage (a critical save counting as two normal saves on defence). Accurate's pre-roll choice is unchanged. Feel No Pain is still not weighed.
- The in-app notes and the retained-dice rules page now say so.

## September 2026 - Notes panels match the controls

- Fight and Shoot Notes are now built from the same control lists the cards render, so a starred or geared rule cannot be missing from the panel (or listed when it is not a control).
- Fight Notes now include Punishing, Duelist, both Just a Scratch boxes, Half Damage, NormsToCrits, FailsToNorms, and Feel No Pain. Close Assault and Waaagh are no longer their own Fight notes: they are values of the Niche Ability dropdown, and that note now describes them.
- Shoot Notes now include Punishing, FailsToNorms, and Indomitus. Punishing stays under Basic, because the attacker checkbox is always visible. The Average Damage note is unchanged; it explains the results figure, not a control.
- Defender Just a Scratch hovers use the same note text as the Notes panel.

## September 2026 - Durable removed

- Durable no longer takes 1 damage off the first critical hit, so the calculator no longer models it. The Fight calculator's Durable checkbox is gone, and neither Shoot nor Fight applies the reduction.
- Share links that still carry Durable (`dur`) load without it. Every other ability in the link is unchanged.

## September 2026 - Fight Feel No Pain thresholds match Shoot

- Limited the Fight calculator's Feel No Pain options to 4+, 5+, and 6+ (plus off), matching the shooting defender and `rules/COMBAT_RULES.md`. Previously Fight also offered 2+ and 3+.
- Share links that still carry a Fight Feel No Pain of 2+ or 3+ now decode as off. 4+, 5+, and 6+ are unchanged.

## July 2026 - Optional rules are now optional (Punishing, Accurate), and a Fight lookahead RNG fix

- **Punishing is no longer forced.** The rule is "you *can* retain one of your fails as a normal success", and taking it isn't always right: the norm it produces is retained, so it can't be promoted afterwards. With 1 crit, 1 fail, Rending and FailsToNorms 1, taking it scored 7 damage where declining scores 8 (FailsToNorms leaves the fail *promotable*, Rending promotes it). Enabling an optional ability could therefore *lower* reported damage. The engine now resolves both lines and keeps the better, the same way Mystic Scry already scored a "decline"; ties keep the retention, so every roll where nothing else wants the fail is unchanged.
- **Accurate is now "retain up to x".** Retaining fewer dice is legal and sometimes better: a retained norm is locked, while rolling that dice can produce a critical success or a promotable norm. One die at 2+ with a spare norm→crit promotion is worth 3.33 damage rolled against a retained norm's 3.00, so the old always-retain-the-maximum behavior understated Accurate profiles. Both engines now evaluate every legal count and keep the best, with ties keeping the maximum. The Fight engine decides once per fighter profile (cached) rather than per simulated roll, because the real choice is made before rolling.
- All of these decisions are made in the dice step, before any damage is inflicted — matching the rule that dice are retained and modified up front, never adapted once shooting or a combat starts resolving.
- **Fight: lookaheads are now proper estimates.** `calcDieChoice` cloned both fighters *with* the live rng for its MaxDmgToEnemy/MinDmgToSelf comparison, so throwaway simulations pulled Feel No Pain and Saintly Relics rolls out of the real per-round streams — partially defeating the Common Random Numbers work from the previous release. Simply clearing the rng (as the two sibling lookaheads did) fixed that but introduced a second problem: `applyDmg` skips prevention entirely without an rng, so the estimate compared damage the defender would in fact have prevented.
- All three lookaheads now use `FighterState.asEstimate()`, which carries no rng and applies Feel No Pain and Saintly Relics as their **expected** values rather than rolling them. That keeps the real streams intact, still accounts for prevention, and — unlike rolling against a fixed seed — is smooth in its inputs, so a decision only flips when the underlying trade-off flips. The seeded-roll variant was tried first and measurably reintroduced the jitter CRN exists to remove: it broke the crit-damage monotonicity guard, raising a fighter's own death chance by 0.04pp when that fighter's own critical damage went up. Estimate wounds are fractional, which is fine as they are only ever compared.
- Markdown links between the in-app rules pages now navigate through the router instead of forcing a full page reload; external links keep their new-tab attributes. Added the new rules page to `sitemap.xml` and `llms.txt`.
- Corrected a changelog claim from the previous entry: the Severe/retained-norm ordering *preserves* the 2-crit result rather than newly producing it.

## July 2026 - A dice can only be retained once (cover saves vs NormsToCrits)

- Fixed: **NormsToCrits** could promote a **cover save** to a critical save. A cover save is retained as a normal success without ever being rolled, and a dice can only be retained *once*, so a rule worded "retain one of your normal successes as a critical success instead" can't touch it — the die is already locked in as a normal. Reported as coming up often with Aeldari Exodite defence rules.
- The same retained-once limit now applies to every already-retained normal success, on both sides of the attack: **cover saves**, **Accurate** attack dice, and the **Punishing** fail retention ("retain one of your fails as a normal success instead of discarding it"). None of them can be promoted by NormsToCrits, by **Rending**, or by the norm→crit half of **Mystic Scry**. Previously only Rending-vs-Accurate was handled; the restriction now lives in one place in `applyPostRollModifications`, so the exact Shoot engine and the Monte Carlo Fight engine both honor it.
- Rules worded as *changing* a success rather than retaining one — **Severe** ("change one of your normal successes to a critical success") and the KT2021 **Waaagh** ploy — still apply to an already-retained dice, and now deliberately spend a retained norm first so the rolled ones stay available for the retain-style promotions that follow. This preference is what keeps the new restriction from over-applying: with a rolled norm plus a cover/Accurate norm, Severe and one NormsToCrits still reach 2 crits, exactly as before this change. (Taking the rolled norm instead would have left the retained one unpromotable and regressed that case to 1 crit + 1 norm.)
- The **FailsToNorms** input is unchanged: it is treated as a *change* effect, so its norms remain promotable. The in-app note now says so, and flags that Punishing — the retain-worded version — only fits rules sharing its conditions (needs a crit, off against Obscured).
- Mystic Scry's fail→norm option now hands Rending a *retained* norm, so it no longer double-counts that die as promotable.
- Updated the in-app notes (Cover Saves, NormsToCrits, FailsToNorms, Accurate, Rending, Severe, Punishing) and `rules/COMBAT_RULES.md` / `rules/WEAPON_RULES.md`.
- Tests: the two Shoot tests that asserted the old cover-save promotion were corrected, and coverage was added across all three layers — Shoot damage probabilities (cover vs rolled saves, and a mixed pool where only the rolled save promotes), the shared post-roll step (Accurate/cover, Punishing, Punishing + Rending, more promotions than rollable norms, Mystic Scry, and the Severe/Waaagh ordering), and the Monte Carlo Fight engine (deterministic single-roll cases asserting exact crit/norm counts). Each was checked against a mutated engine to confirm it fails without the fix.

## July 2026 - Fight: stable results via Common Random Numbers

- Fixed a Monte Carlo artifact where changing one fighter's stat could nudge **unrelated** result numbers the "wrong" way — e.g. raising a fighter's own critical damage slightly *increasing* that fighter's own death chance. This was sampling noise, not a rules bug: the Fight engine ran on a single RNG stream shared across both fighters and all 15,000 simulations, so any input change that shifted how many random draws a simulation consumed (Feel No Pain and Saintly Relics roll per damaging strike, and strike/parry decisions depend on the profiles) desynchronized the dice of every later simulation, reshuffling the whole sample.
- The engine now uses **Common Random Numbers**: each simulation (and each round within it) draws from independent, per-purpose streams (guy1 dice, guy2 dice, guy1 defense rolls, guy2 defense rolls), seeded from `(seed, simIndex, round, stream)`. Because streams are re-seeded per `(simulation, round)`, a change in one round's draw count no longer bleeds into later rounds or simulations; and because each stream is seeded independently of the *other* fighter, two scenarios that differ in a single stat reuse identical dice everywhere the change doesn't reach. Comparisons now reflect the real effect instead of resampling noise — in particular, the reported scenario (raising FighterB's own critical damage) no longer shows FighterB's own death chance drifting upward.
- `calcRemainingWoundPairProbs` now takes a numeric `seed` instead of a prebuilt RNG function. Added a regression test asserting crit-damage monotonicity for the reported scenario.

## June 2026 - Fight: strike norm-first to deny a normal parry

- The Fight engine now considers striking a **normal before a crit** when the chooser holds both and the enemy has **no crits**. A normal parry can cancel only a normal (it can't touch a crit), so striking the normal first forces it through before the enemy can parry it, while the crit stays unparryable — pushing more damage past a parrying defender.
- The order is chosen by `preferredStrikeChoice`, which **simulates both lines** against the enemy's actual strategy and keeps the better one. This avoids over-applying the trick: in a death-race against a *striking* enemy, front-loading the bigger die (crit-first) still wins, so crit-first stays the default and is kept on ties.
- The Shock short-circuit no longer forces crit-first for a mixed crit+norm hand under the Strike/Max-Dmg/Min-Dmg strategies — it now defers to `preferredStrikeChoice`, so the norm-first parry-denial still applies and Shock's norm-cancel just lands on the later crit instead.
- The forced-strike exits (enemy has no successes, Shock) now route through a shared `strategyStrike` helper so the die order is chosen consistently. This fixes an order-sensitivity miss against an exhausted defender with **Just a Scratch**: crit-first wasted the crit on the first-strike negation, so the engine now strikes norm-first there to land the crit. The lethal-strike rule still strikes crit-first to land the killing blow.
- Because the decision runs through the real resolution path, first-strike effects (Hammerhand, Just a Scratch, Durable, Murderous Entrance) are accounted for automatically.
- Fixed a latent bug exposed by these lookahead simulations: `handleDuelist` had no "already spent" flag, so every nested `resolveFight` (the strike-vs-parry lookahead and the new strike-order lookahead) re-granted Duelist's once-per-fight free parry, corrupting the estimate for Duelist fighters. Added `FighterState.hasDuelistParried` and gated the parry on it.
- Documented the full melee resolution (strike/parry alternation, what a parry can cancel, the decision logic, and hand-verifiable scenarios) in `rules/FIGHT_RULES.md`.
- Added regression tests under *"calcDieChoice, norm-first to deny a normal parry"*.

## June 2026 - Mystic Scry Buff Attack Ability

- Added **Mystic Scry Buff** as an advanced attacker/fighter option on both the Shoot and Fight calculators.
- Rule: in the Roll Attack Dice step, retain one of your fails as a normal success, OR one of your normal successes as a critical success. Attack only. In-game: the "Mystic Scry" ability.
- Choice rule: for each roll the calculator resolves both options (fail→norm and norm→crit) through the remaining post-roll steps — notably Rending — and keeps whichever produces the most damage. This captures the Rending interactions a fixed rule gets wrong: seeding the first crit so Rending can fire (`{0c,2n}` → `{2c,0n}`), and adding a norm so Rending still has one to promote (`{1c,1n,1f}` → `{2c,1n}`) rather than spending the buff on a crit Rending can't build on. Falls back to whichever single option a roll makes available.
- Wired through the shared `applyPostRollModifications` (so both the exact Shoot engine and the Monte Carlo Fight engine honor it) by passing the attacker's `normDmg` and `critDmg + Devastating` so the choice is damage-driven.
- Limitation: the choice does not weigh defender saves or Piercing (Px), matching the attack-only, damage-first heuristics used elsewhere in the engine.
- Mystic Scry Buff is part of shareable URL state for both attackers and fighters; older share links (without the field) decode as off.
- Listed Mystic Scry Buff in the in-app Notes panels on both the Shoot and Fight calculators.
- Added a `/notes/mystic-scry-buff` explainer page (linked from the footer) walking through the choice math and the Rending interaction — why seeding a crit (when you have none) and feeding Rending a norm (when you already have a crit) are opposite-but-correct picks with the same weapon.
- Added unit tests covering both preferences, the availability fallbacks, and the damage-tie break toward the crit.

## June 2026 - Saintly Relics Defensive Ability

- Added Saintly Relics as an advanced defender/fighter option on both the Shoot and Fight calculators, with two modes: **1D6** (normal) and **2D6** (the operative is INSPIRING).
- Rule: whenever an attack dice would inflict damage, roll the relic dice; if any result is a 6, ignore all of that attack dice's damage. At most one attack dice is ignored per action.
- Caps: at most one attack dice ignored per action and two per battle. The Shoot engine enforces the per-battle cap exactly across multiple Rounds (a capped convolution that tracks ignores spent), instead of letting every round ignore independently.
- Targeting: both engines aim the ignore at the highest-damage hit (crits before norms). Shoot computes this exactly; Fight spends the ignore on a strike only when no larger strike is still pending from that attacker.
- Feel No Pain: composes with relics, and a crit's un-ignorable MWx residual still gets its FNP roll.
- Limitation (in the in-app note and `rules/COMBAT_RULES.md`): mortal (MWx) damage is never ignored, matching Just a Scratch.
- Relics mode is part of shareable URL state for both defenders and fighters; older share links (without the field) decode as "off".
- Added unit tests for the exact per-scenario relic expansion and the shoot distribution, plus a Monte Carlo fight test confirming more relic dice leave the holder with more expected wounds.

## June 2026 - Unified Visual System + Side-by-Side Situations

- Introduced a single container vocabulary: a `Panel` component (dark title bar over a bordered body) now wraps every section across the Shoot and Fight calculators, replacing the previous mix of Bootstrap `.border rounded` boxes, the comparison matrix's local card, and the footer's gradient card.
- Removed the thick colored `border-left` "side-stripe" accents from the comparison matrix cards (kept the 2px internal save-group dividers, which are legitimate table rules).
- Centralized colors in `src/theme.ts`. Muted text tokens now meet WCAG AA contrast; the failing `#999` cells (~2.8:1 on white) were replaced with an AA-compliant tone.
- Retoned the footer "Alternative Tools" block from a cream/gold gradient card to the app's dark panel style.
- Made the layout responsive: Situation 1/2 (and Fighter A/B) sit side by side on desktop (≥992px) and stack on narrower screens; wide tables scroll instead of clipping. Replaced the fixed `fit-content` containers with fluid, capped-width centered containers.
- Added `PRODUCT.md` capturing the product register, users, brand personality, and design principles that guided this pass.

## June 2026 - Feel No Pain Threshold Options on Shooting Defense

- Limited the shooting Defender's Feel No Pain (FNP) threshold options to 4+, 5+, and 6+ (plus off); previously 2+ and 3+ were also selectable.
- Clarified FNP behavior in the in-app note: just before damage is resolved, roll one die per surviving hit; each roll at or above the threshold reduces that hit's damage by 1 (minimum 0). Even MWx damage can be prevented.
- Documented FNP in `rules/COMBAT_RULES.md` under Defender Abilities and in the attack sequence.

## May 2026 - Px-branch Defender Fixes + Lethal/Relentless Explainer

- Fixed: when attacker Piercing Crits (Px) is greater than Piercing (APx) and the attacker rolls at least one crit, the defender's reduced-dice save roll was silently dropping `defender.abilities` (including Indomitus), dropping `defender.normsToCrits`, and mis-routing `defender.normsToCrits` into the `failsToNorms` positional slot of the dice-prob calculation. All defender parameters now propagate correctly into the Px branch.
- Fixed: `ObscuredTarget` (a defender-side flag that modifies the *attacker's* dice) was leaking into the defender's own save-dice calculation, where the shared post-roll modification function would discard save successes. ObscuredTarget is now stripped from the ability set used for defender saves in both Px and non-Px branches.
- Clarified the Indomitus and PuritySeal tooltips/comments: the strict KT2024 rule requires two unmodified 1s, but the calculator triggers on any 2 failed dice. The benefit is slightly overstated on rolls where fails include non-1 values (e.g. 2s on a 3+ stat).
- Added a `/notes/lethal-relentless` page (linked from the footer) walking through why kill chance can rise as BS gets worse with Lethal + Relentless. Covers the per-die crit-probability math, the kill-tail vs average-damage distinction, the Indomitus amplification (with caveats for setups with more defender dice or cover saves), and the BS 6+ crit-clamp edge case.
- Added `public/_redirects` so direct visits and refreshes of `/notes/lethal-relentless` (and any future client-side route) resolve to `index.html` instead of 404 on Netlify.
- Added regression tests for the Px-branch defender save path: one for `failsToNorms` propagation, one for ObscuredTarget no-bleed.

## March 2026 - KT2024 Fight UI Cleanup

- Renamed Stun2021 to Shock (same effect: first crit strike discards 1 opponent norm; APL decrement removed)
- Removed AutoCrits from fight UI (no longer in KT2024 fight rules; replaced by Severe)
- Converted all boolean ability dropdowns (X/✔) to checkboxes for cleaner UI
- Fixed unused variable lint errors (fromNumericKey, rollD6, classifyDie)
- Feel No Pain now rolls once per surviving hit (reduces that hit's damage by 1) instead of once per damage point. Damage distributions for FNP defenders will shift accordingly.

## March 2026 - Fight Defensive Abilities

- Added Feel No Pain (FNP) to fight calculator: for each point of damage from a strike, roll a die; on a result >= the FNP threshold, that damage is prevented. Options: 4+, 5+, 6+
- Added Half Damage First Strike: first strike damage against the defender is halved (rounded up) to a minimum of 2. JustAScratch takes priority; Hammerhand bonus applies before halving

## February 2026 - Defender Abilities Update

- Moved Obscured checkbox to Defender section (was in Attacker advanced params)
- Moved Just a Scratch (JaS) checkboxes to Defender section (was in advanced params)
- Added JaS (Normals): cancels one normal hit only (cannot ignore crits)
- Renamed to JaS (Crits) and JaS (Normals) with updated tooltips
- Obscured now correctly reads from defender model in calculations
- Removed Durable2021 from defender advanced params
- Adjusted Defender panel width to 150px

## January 2026 - Rending + Accurate Fix

- Fixed: Rending cannot upgrade normals retained from Accurate (only rolled normals can be upgraded)

## December 2025 - UI Improvements

- Limited Accurate to max of 3 (matching game rules)
- Limited Cover Saves (normal and crit) to max of 3 (matching defense dice count)
- Kill chance tables now truncate when all scenarios reach 0%, showing summary row for remaining wounds
- Added GitHub link footer with open source contribution message

## December 2025 - CeaselessPlusBalanced & Severe Rule Fixes

- Added CeaselessPlusBalanced: combined reroll that applies Ceaseless first, then Balanced on an unrerolled fail
- Fixed: Balanced can only target fails that weren't rerolled by Ceaseless (no double reroll rule)
- Fixed: All rerolls only target fails (optimal play - rerolling norms/crits can make results worse)
- Fixed: Severe rule now correctly blocks Punishing and Rending (Devastating and Piercing Crits still work)
- Moved Punishing from Advanced controls to main checkbox for easier access
- Removed EliteModerate2021 and EliteExtreme2021 (Kasrkin Elite points no longer relevant)
- Added Scenario Comparison Matrix: compare S1 vs S2 average damage and kill chances across all saves and wounds
- Added URL sharing: share calculator configurations via URL parameters
- Added S1&S2 Combo results table
- Fixed injury calculation (damage > half wounds)

## December 2025 - Kill Team 2024 Edition Updates

- Defense dice fixed at 3 for all operatives
- Removed invulnerable saves (not in KT2024)
- Added Ceaseless reroll ability (reroll all dice of one result)
- Updated Punishing rule implementation

## November 2025 - Initial KT2024 Support

- Updated calculator for Kill Team 2024 rules
- Added new weapon rules: Severe, Punishing, Shock
- Updated combat resolution sequence
