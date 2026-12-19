# Space: AI chat assistant. Product: Parley
Viewport: 1440x900 desktop web.
Screen: one open conversation.

- Left sidebar: New chat button, a search field, Projects: "Kitchen renovation", "Grant application". Today: "Sourdough hydration math" (the open one). Yesterday: "Explain SQL window functions", "Birthday toast for Dad". Previous 7 days: "Trip to Lisbon in March", "Fix my resume summary". Bottom: account "Ana Ruiz", plan "Plus".
- Top bar: model picker showing "Parley 4" (options Parley 4, Parley 4 Mini, Parley Reason), a Share button.
- Conversation:
  - User: "I want a 75% hydration loaf with 500g flour total. I use a 100% hydration starter at 20% of the flour. How much water do I add?"
  - Assistant answer, with headings and a table:
    "Count the starter's flour and water in the totals."
    Table: Ingredient | Grams. Total flour 500. Total water (75%) 375. Starter (20% of flour) 100, which holds 50 flour + 50 water. Flour to add 450. Water to add 325. Salt (2%) 10.
    "So add **325 g water** to 450 g flour and your 100 g starter."
    A short code block, language python: 
    ```
    flour, hyd, starter = 500, 0.75, 100
    water_to_add = flour * hyd - starter / 2   # 325.0
    ```
    Under the answer: actions Copy, Regenerate, thumbs up, thumbs down, and "Sources: none".
  - User: "And if I bump it to 80%?"
  - Assistant (shorter): "Total water becomes 400 g, so add **350 g** water. Expect a slacker dough; give it one extra set of folds."
- Composer at the bottom: placeholder "Message Parley", attach button, a "Search the web" toggle (off), voice button, send button. Small line under it: "Parley can make mistakes. Check important info."
