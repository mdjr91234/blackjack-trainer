# Blackjack Trainer (offline PWA)

Drills the strategy in `Blackjack Basic Strategy Chart (3_2, H17, Surrender).xlsx`.
No server, no dependencies, no network after first load.

- **PC:** double-click `app/index.html` (keys: H S D P R to answer, Right arrow/Enter/Space = next).
- **iPhone:** host the `app/` folder anywhere over HTTPS (e.g. GitHub Pages), open in Safari once,
  Share > Add to Home Screen. After that it runs fully offline (service worker caches everything).
- **Change the strategy:** edit the xlsx, run `py build_data.py` (regenerates `app/strategy.js`).
  If you change files, bump `V` in `app/sw.js` so phones refresh the cache.
- `node test_app.js` sanity-checks the extracted charts.

Count -> chart: TC 0..+2 = basic; +3/+4 = +3; +5/+6 = +5; +7 = +7; +8/+9 = +8; +10 up = +10;
-1 = -1; -2/-3 = -2; -4/-5 = -4; -6 and below = -6.

## Count drill
Each question shows the **running count before the round** and the **decks remaining**, plus every seat's cards
(your seat on the left, then the players after you, wrapping round to first base; dealer upcard and your hand count too). Add the cards you see
to the running count, divide by decks remaining, and pick the chart that matches that true count.
The running count is derived per question (it does not carry over). After answering, the feedback shows the count
math and a zoomed section of the chart for that hand. "Show true count as a hint" in Settings reveals the TC.
