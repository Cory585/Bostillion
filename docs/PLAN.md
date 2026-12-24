# Bostillion: build plan

A daily rare-answer trivia game for Northeastern students and Boston. Seven prompts, 30 seconds each; the more obscure your correct answer, the more you score. Facts and sources are in [RESEARCH.md](RESEARCH.md).

## 1. What we're making

Rare-answer trivia is an open genre (Krillion, Cornillion for Cornell, Krillumbia for Columbia). We use the genre's format, with our own name, art, copy, tiers, code and question bank. No krill, ocean, depth meter, or Krillion tier names.

**Theme: Boston, top to bottom.** Every tier and mode is named after something locals recognize. The best answer of all is the Cop Slide, after the City Hall Plaza playground slide a police officer famously flew out of. The character is a generic cartoon cop, never a likeness of the real officer.

| Tier | Points | Why |
|---|---|---|
| Storrowed | 0 | You drove a moving truck into a low bridge. Missed or invalid |
| Duck Boat | 10 | The tourist answer |
| Dunks Regular | 25 | Everyone orders it |
| Sixth Man | 45 | Solid off the bench, Celtics style |
| Off the Monster | 70 | Loud, but not quite out of the park |
| Cop Slide | 100 | Top speed, no brakes. The rarest answers |

| Feature | Name |
|---|---|
| Daily game | The Daily Slide |
| Day total 0-150 / 151-300 / 301-450 / 451+ | Stuck at Park Street / Green Line Speed / Wicked Smaht / Raise the Banner |
| Streaks | Banners hung in your rafters |
| Archive | The Rafters |
| Weekly group boards | The Standings |
| Party mode | Triple Decker |

Maximum 700. On the results screen every answer sends the cop out of the slide and bouncing past one road sign per tier, one smoot (5 ft 7 in) per point. A Cop Slide answer clears them all.

**Names and marks:** team names and landmarks are fine as facts in prompts and answers. Use no team logos, uniforms, MBTA map art or Dunkin' branding. "Duck Boat", "Dunks" and "Monster" nod to real businesses, so get them checked before charging money or selling merch.

**What makes it more than a reskin**
- **Campus rivalries:** players optionally pick a college, residence hall and Greek chapter; groups compete weekly on average score.
- **Local content** that a general trivia game can't do.
- **Fairer judging:** a one-tap "that should count" appeal, targeting the genre's main complaint (valid answers rejected).

## 2. Game rules

- One Daily Slide for everyone, resetting at midnight America/New_York.
- Daily mix: 4 easy prompts anyone can answer, 2 that take some knowledge, then 1 that takes local or specialist knowledge. At least 2 are about Boston and 2 about Northeastern, and similar prompts are kept off the same day where possible.
- An unrecognized answer can be retried until time runs out. The first recognized answer locks in. If time runs out with a right answer typed but not sent, it counts; if it could mean several answers, it scores as the lowest.
- Matching: normalize case, punctuation and accents; then exact alias; then a tight typo tolerance. If a typo is close to two answers, ask "did you mean?" and never silently pick the rarer one.
- **Scoring is fixed before the day starts**, so 8 a.m. and 11 p.m. players get the same points. An editor sets the tier, helped by a familiarity signal (e.g. Wikipedia pageviews).
- Live player counts appear only in the recap ("4% said this") and are used to retune tiers before a prompt is reused.
- Accepted appeals add the answer and re-score affected players upward, never downward.
- Recap: score, percentile, all accepted answers by tier, a source link per prompt, and a spoiler-free emoji share.

## 3. Modes, in build order

1. **The Daily Slide:** no account needed.
2. **Streaks and stats:** stored on the device first, synced if the player signs in.
3. **Rivalries:** weekly boards by college, hall and chapter. Hide any group under 5 players. Affiliation is self-reported; optional school-email verification earns a badge.
4. **The Rafters:** archive of past days.
5. **Triple Decker (party mode):** 2-10 friends in a private room take turns on one prompt, no repeats, last one standing. Private rooms only, so there are no strangers to moderate.

## 4. Content: the real work

Code is the smaller half. Seven prompts a day is 49 a week.

- **Drafted: 331 prompts (38 days)** in `content/prompts/`: 129 Northeastern, 127 Boston, 75 wildcard. 156 are easy, 83 medium and 92 hard. All are drafts. 61 are backed by RESEARCH.md or a source checked while writing; the rest are from memory and need sources.
- **Launch gate: 210 checked prompts (30 days)**, then a standing buffer of at least 14 days.
- Rosters run out quickly (there are only so many dorms), so stretch them with constraints: "a residence hall named after a street", "a T stop named after a person".

**Pipeline:** idea -> build answer set from a primary source -> add aliases and nicknames -> set tiers -> second person checks -> playtest with 5+ students -> schedule. An LLM may suggest aliases or candidates; nothing ships without a source and human approval.

Each prompt stores: text, category, accepted answers, aliases, tiers, source URL, `verified_on`, `expires_on`. Anything that changes each semester (dining, clubs, chapters, coaches) must expire.

### Prompt files

One prompt per block. `=` separates aliases, `;` separates answers, and the number is the tier:

```
@bos-duckling | m | Name one of the eight ducklings from Make Way for Ducklings
10: Quack; Jack
100: Ouack
```

Flags: `r` research-backed, `m` from memory, `v` changes often, `o` open-ended, `p` people (a last name alone counts), `e` easy for anyone, `h` hard without local or specialist knowledge. `node scripts/build-content.js` checks for duplicates and mistakes; add `--write` to produce `content/prompts.json`. The checker finds formatting errors, not wrong facts.

Use at most three open-ended prompts a day: they are the funniest and the easiest to join in, but the hardest to judge fairly.

Source, `verified_on` and `expires_on` get added as each prompt is checked. Check volatile ones first (dining, clubs, chapters, food).

### Content rules

- **Professors:** only people with a public profile (e.g. on the Wikipedia list), only for professional facts. No ratings, rumors, looks, or "worst professor" prompts. Remove on request.
- **Greek life:** chapter names, councils and public events only. No stereotypes, rankings of reputation, hazing, or individual members.
- **Students:** never an answer unless they are a public figure, such as a varsity athlete, and then only for that.
- No jokes about tragedies, crime, or neighborhood stereotypes.

## 5. Technical design

| Piece | Choice | Why |
|---|---|---|
| App | Next.js + TypeScript | One codebase for game, API and admin |
| Data | Postgres (Supabase) | Relational content; includes sign-in |
| Hosting | Vercel | Simple deploys and preview links |
| Party rooms | PartyKit / Durable Objects | One live process per room; added in phase 5 only |
| Tests | Vitest, Playwright | Matcher logic, full-game flow |

**Main tables:** `prompts`, `answers`, `aliases`, `daily_games`, `plays`, `play_answers`, `appeals`, `players`, `groups`, `group_members`.

**Rules that shape the code**
- The server owns the clock, matching and score. The browser never receives the answer list or future prompts before the recap.
- One scored play per device or account per day. This deters casual cheating; it won't stop someone using a second browser, so boards use group averages and flag outliers.
- Matching is a pure, heavily tested module: `match(input, prompt) -> hit | ambiguous | miss`.
- Rate-limit guesses and appeals. Log unrecognized guesses: that log is the best source of missing answers.
- Collect little: random device ID, answers, optional group and email. Publish a privacy page and a delete button.

**Layout**

```
app/            game, recap, archive, boards, admin
lib/game/       match, score, share, clock (pure functions + tests)
lib/db/         schema and queries
content/        prompt text files, built to JSON and imported to the DB
scripts/        build-content (done), import-content, refresh-mbta
docs/           PLAN.md, RESEARCH.md
```

Keeping prompts in the repo gives review and history for free. The repo is public by choice, so a determined player can look up answers. For now the daily schedule is public too, in `content/games.json`, because the site has no server. Once there is one, keep the schedule out of the repo so nobody can tell which prompts are next.

**Design:** mobile first; playable one-handed with the keyboard open; high contrast; reduced-motion support; never color alone for tiers; an untimed practice option for accessibility.

## 6. Phases

Each phase ends with something usable.

| Phase | Build | Done when |
|---|---|---|
| 0. Prove it's fun | 14 prompts, bare page, matcher, scoring | 10 students play; most want tomorrow's; rejected-valid-answer rate measured |
| 1. The Daily Slide | Server clock, database, daily reset, recap, share, content validator, admin queue | A full week runs unattended with test users |
| 2. Look and feel | The cop, the slide, motion, sound, accessibility | Works on a small iPhone and Android; accessibility pass |
| 3. Beta | Appeals, stats, streaks, analytics, privacy page | 50+ testers; under 5% of guesses wrongly rejected; 210 prompts ready |
| 4. Launch + rivalries | Groups, weekly boards, optional sign-in | Load test passes; permission question settled |
| 5. Expand | Archive, party mode, other Boston schools | Chosen from actual usage |

Content work runs alongside every phase from phase 0.

**Launch:** seed through residence halls, clubs and chapters, since rivalries give each group a reason to share. Start of a semester beats finals. Pitch The Huntington News.

**Measure:** next-day return, 7-day return, completion rate, share rate, wrongly rejected guesses. If next-day return is weak in beta, fix prompts before adding modes.

## 7. Risks

| Risk | Response |
|---|---|
| University name and marks: Northeastern says community members need permission to use its name or logo for projects and websites | Ask Marketing and Communications before launch. No husky, Paws, seal or logo; add "not affiliated with Northeastern University" |
| Content runs dry | 210-prompt gate, 14-day buffer, player submissions |
| Facts go stale | `expires_on` blocks scheduling |
| Too close to Krillion | Own theme, tiers, art, copy and questions; never copy their prompts or answers |
| MBTA data terms | Read the developer license before importing; no T logo |
| Too inside-baseball | At least 4 broadly playable prompts a day |

## 8. Decisions

**Made:** Northeastern first. Boston theme and names. Prompts stay in this public repo.

**Open:** who fact-checks prompts, and whether it stays free (this plan assumes free, no ads).
