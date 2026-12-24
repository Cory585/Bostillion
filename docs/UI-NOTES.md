# Interface notes

From playing Krillion's daily game in a phone-sized browser on 2026-12-24. Sound was not checked. We borrow how it feels, not its art, copy or code.

| What Krillion does | Why it works | Our version |
|---|---|---|
| The whole world scrolls down as you score | The score feels like a place | You travel through Boston, from City Hall Plaza toward the Zakim, day into night |
| Your typed answer becomes an object that sinks past marked tier lines | Suspense: will it keep going? | A cop shoots out of the slide and bounces past one road sign per tier, each a higher note |
| Depth, score and 7 progress squares never leave the screen | You always know where you stand | Smoot counter and 7 dots that take each answer's tier color |
| The prompt shows for 3 seconds before the clock starts | Reading isn't punished | Same, on a highway exit sign |
| 30-second dial plus a shrinking bar | Readable at a glance | Crosswalk countdown plus a bar; ticks and turns red for the last 5 |
| A wrong guess gets a short message and you retry | Keeps momentum | Same, plus "Which one?" when a typo fits two answers |
| Each tier has a name, color and one-line joke, then waits for a tap | Time to enjoy it | Same idea, with our tiers, plus how many of the possible answers were rarer (never which) |
| Running out of time just says nothing landed | | A moving truck loses its roof under a low bridge |
| Results: score curve, percentile, chart, answers per prompt | Reason to compare and share | Rank, a map of the trip with each answer as a road sign, emoji share, every accepted answer by tier. Percentile needs a server |

Ours adds an untimed option, reduced-motion support, and a list of rejected guesses that testers can send back.

## Leaving and coming back

- Progress is saved on the device after every answer, wrong guess and new prompt. A refresh offers to resume at the next unanswered prompt; on the results screen it shows the results again.
- **A right answer left in the box counts.** When time runs out, whatever is typed is checked once. A match scores as usual and the reveal says "At the buzzer!"; if it could mean several answers, the lowest counts. A refresh clears the box.
- **The clock never stops for a refresh.** The time a prompt runs out is saved when it appears (3 seconds to read, then 30). Come back sooner and you get what is left; come back later and that prompt is Storrowed. Leaving the page is treated the same as looking away from it.
- "Play without the clock" is fixed when a game starts, so refreshing can't switch the clock off.
- There is one try at each daily game, so leaving one keeps it until midnight in Boston. Quitting a practice game throws it away. Both ask first, and the clock keeps running behind the question.
- A finished daily game adds to the streak once. The streak, like everything else, is only on that device.
- If the prompts in a saved game have changed, or `?game=` asks for a different game, the save is ignored.

## Autofill

`complete()` in `match.js` offers to finish a word or phrase, or fix its spelling, by button or keyboard (Up and Down choose, Tab fills in). It fills the box and leaves sending to the player. To avoid handing out answers it needs:

- at least 3 letters, and half of the answer (70% if it would add a whole word: "museum of fine" is enough, "north" for North End is not)
- at least 2 letters and half of the last word, once it is started: "robert c" doesn't list the Roberts
- no more than 1 typo from 5 letters, 2 from 8 or 3 from 12, none in a word under 4 letters, and none at all if the guess is a correct start of some answer; a wrong first letter only from 6 letters with nothing else wrong
- if it starts from a later word ("fine arts"), at least 5 letters, half the answer, only one answer containing it, and not a word that ends more than two names in the bank, such as "island"
- something that isn't already a complete name in the bank (from 5 letters)

For people it only finishes the last name, so it never shows which Roosevelt is worth more. It never shows points.

## Results map

`web/js/trip.js` places everything and `web/js/map.js` draws it. The road ends at the next landmark after your score, so a short trip still fills the map. Signs closer than 48 px are nudged apart, and misses park beside the road where they happened. It is a made-up road, not a real map and not the MBTA's.

## Layouts

`fit()` in `game.js` sets classes on `#app`: `short` (under 520 px tall), `tiny` (under 340, keyboard up on a small phone) and `wide` (short and at least 640 across, a sideways phone). It also tells the scene how much of the top and bottom is covered, through `scene.frame()`.
