# Bostillion

Rare-answer trivia for Northeastern students and Boston. Seven prompts, 25 seconds each. The more obscure your answer, the farther the cop flies out of the slide.

## Run it

Needs Node 22.12 or newer. There is nothing to install.

```
npm start        # then open http://localhost:4173
npm test
npm run build    # after editing content/prompts/*.txt
```

`http://localhost:4173/?game=5` opens a particular test game (1 to 20).

This is a test version: it runs entirely in the browser, so the answers are visible to anyone who looks. The full plan is in [docs/PLAN.md](docs/PLAN.md).

Not affiliated with Northeastern University.
