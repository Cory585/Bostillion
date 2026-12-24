# Bostillion

Rare-answer trivia for Northeastern students and Boston. Seven prompts, 25 seconds each. The more obscure your answer, the farther the cop flies out of the slide.

**Play:** https://cory585.github.io/Bostillion/. There is a new game every day at midnight in Boston, the same for everyone.

## Run it

Needs Node 22.12 or newer. There is nothing to install.

```
npm start        # then open http://localhost:4173
npm test
npm run build    # after editing content/prompts/*.txt
```

`http://localhost:4173/?game=5` opens a particular game as practice. On the public site this only works for games that have already come up.

## Daily games

`content/games.json` lists the prompts for each day, starting from `FIRST_DAY` in `web/js/daily.js`. After the last game it starts again from the first. New prompts become new games at the end, so adding them never changes a day that is already scheduled. Each game needs 3 Northeastern, 3 Boston and 1 wildcard prompt.

Pushing to `main` runs the tests and then publishes `web/` to GitHub Pages.

The game runs entirely in the browser, so today's answers and future games are visible to anyone who looks. The full plan is in [docs/PLAN.md](docs/PLAN.md).

Not affiliated with Northeastern University.
