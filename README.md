# Bostillion

A daily trivia game for Northeastern students and Boston, where the rarest right answer wins.

**[Play today's game](https://cory585.github.io/Bostillion/)**

## How to play

You get seven prompts, such as "Name an Orange Line stop", and 30 seconds for each. Wrong guesses are free. The rarer your answer, the farther the cop flies out of the slide:

| Points | Tier | |
|---|---|---|
| 100 | Cop Slide | 🚨 |
| 70 | Off the Monster | ⚾ |
| 45 | Sixth Man | 🏀 |
| 25 | Dunks Regular | 🍩 |
| 10 | Duck Boat | 🦆 |
| 0 | Storrowed (no right answer in time) | 🚚 |

Everyone gets the same game, and a new one starts at midnight in Boston.

## Run it locally

You need Node 22.12 or newer. There is nothing to install.

```
npm start    # then open http://localhost:4173
npm test
```

Add `?game=5` to the address to play a particular game as practice. The public site only allows games that have already come up.

## Add or fix prompts

Prompts are in `content/prompts/`, one file per category:

```
@bos-cup-year | m | Name a year the Bruins won the Stanley Cup
10: 2011
25: 1972
```

- The first line is an id, flags and the question. The flags are explained at the top of `northeastern.txt`.
- Each line after that is a point value and its answers, separated by `;`. Use `=` for other spellings: `Dunkin=Dunkin Donuts=Dunks`.

Then run `npm run build` and `npm test`, and commit the generated files too.

Add `e` to the flags if anyone could answer, or `h` if it takes local or specialist knowledge. Each day has 4 easy prompts, 2 in between and 1 hard one, in that order, with at least 2 about Boston and 2 about Northeastern. Every new set of 7 makes one more day. If you change a prompt's level, the build swaps it out of days where it no longer fits. New days go at the end, so the existing schedule doesn't change. After the last game, the schedule starts over.

## Project layout

| Path | What's there |
|---|---|
| `web/` | The game: plain HTML, CSS and JavaScript |
| `content/` | Prompts, and the schedule in `games.json` |
| `scripts/` | Prompt checker, build and local server |
| `test/` | Tests |
| `docs/` | [Plan](docs/PLAN.md), [research](docs/RESEARCH.md) and [design notes](docs/UI-NOTES.md) |

Pushing to `main` runs the tests, then publishes `web/` to GitHub Pages. There is no server, so answers and upcoming games are visible to anyone who looks through the files.

---

Not affiliated with Northeastern University. Fonts are under the SIL Open Font License; see `web/fonts/`.
