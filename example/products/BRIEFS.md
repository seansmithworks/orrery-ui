# Three example products: the brief

One brief per product, used for both builds: `<name>/App.tsx` is built with the Orrery kit, `plain/<name>/App.tsx` is the control, built from the same brief and the same `data.ts` with React and plain CSS over the brand's color, type and spacing variables, and no kit. The products, names and content are invented. Copy is final: use it as written.

Both builds: work with a pointer, touch and the keyboard; every control has a visible focus and a 44px hit area; text meets AA; light and dark both work (`data-theme` on `<html>`); nothing scrolls sideways at 320px; motion respects reduced motion.

## Skerrow: book a bunk on a night ferry (phone first, 390 by 844, shown in dark)

A person stands on a quay and wants a bed on tonight's boat. References looked at: Flighty (a status headline over a map, one card of facts), Finnlines' cabin list (outside or inside, beds, deck).

1. **Crossings.** Title "Haldness to Sandrøy", line "Overnight, bed included". A drawn chart of the crossing between the two coasts, with tonight's route. Day choices from `DAYS`. The three sailings from `SHIPS`: the ship's flag, name, note, "21:30 to 08:45", "from €64". Pressing one opens its cabins.
2. **Cabin.** Title "Choose your cabin", line "Kittiwake, D deck". The deck plan: bow up, 5 rows of 4 cabins by letter; the outer two have a sea view; taken ones cannot be picked. Picking one shows its letter, its beds, where it lies, "Sea view" or "Inside", its price, and a button "Book cabin H". That opens a confirmation: title "Book cabin H on Kittiwake?", crossing, cabin, total, and the choices "Keep looking" and "Book for €92".
3. **Pass.** Title "You are on the 21:30". The cabin spelled as a stack of three square signal flags, each with its letter and meaning: ship, "D deck", "Cabin H". "Check-in closes 21:00", arrival, price. A "Change cabin" button. Before booking, this screen says "No crossing booked yet" and offers "See tonight's crossings".

The three screens are also reachable from a bottom bar: Crossings, Cabin, Pass. Flags are the real international code flags for the letters.

## Germane: count today's seed trays (desktop first, 1440 by 900, shown in light)

A technician in a seed vault counts seedlings, tray by tray. References looked at: Linear's issue list (one line per item, status word, quiet sidebar), a genebank's viability test manual (replicates, normal and abnormal seedlings, a test ends when a pass mark is reached).

- **Sidebar.** Germane; Germination (current, with the number due), Vault, Collections, Reports; footer "Mara Quill, Room 2".
- **Header.** Title "3 trays to count today" (live), line "Thursday 24 December, Room 2 at 20 °C", button "Count next tray".
- **Views.** All, Count today, Growing, Finished, each with how many.
- **List.** One line per lot from `LOTS`: Latin name in italics with the common name, lot number, "Day 14", percent up with a small trend, status word. The open lot is marked. Sortable by percent up.
- **Open lot.** The four dishes of 25 seeds drawn as they stand (up, abnormal, not up yet); the percent up, large, against the 85% pass mark; the running total by day as a chart; the counts so far, where a corrected count shows the old number struck through; and a label block: Latin name, collector, place, collected.
- **Counting.** "Count tray" opens a dialog titled "Count Papaver rhoeas, day 14": "Normal seedlings today", "Abnormal today", how many seeds are left after this, an error when the two add up to more than are left. Saving updates the dishes, the chart, the list, the title and the number in the sidebar. A tray counted today can be corrected.

On a phone the open lot comes after the list and the sidebar becomes a menu.

## Cotterpin: a chat that fixes a skipping chain (phone and desktop, 390 and 1280, shown in light)

A rider asks why the chain skips. The helper asks two questions, then gives a verdict, a parts list and the steps. References looked at: ChatGPT's inline cards (one job per card, two actions at most, nothing scrolls inside a card), Park Tool's chain wear page (the limits).

- **Header.** Cotterpin, line "Bicycle repairs, one step at a time", button "Start over".
- **Opening.** The rider's and the helper's first messages from `OPENING`. Under the helper's, a panel with a drawing of a chain laid along a ruler that shows the last pin sitting past 12, the question "How far past 12 is it?" and the three answers from `STRETCH`.
- **Second question.** "How many gears are at the back?" and the two answers from `GEARS`.
- **Verdict.** From `verdict()`: the wear as one huge number ("0.52%") with "Your limit is 0.5%", the title and body, then the parts with prices, each of which can be ticked "I have this", and the total to buy, live. Then a button "Start the repair".
- **Repair.** The steps, each of which can be ticked, and how many are done.
- **Composer.** Always there. Free text gets a reply from `SMALL_TALK`. Replies arrive word by word, can be stopped, and arrive at once under reduced motion.
