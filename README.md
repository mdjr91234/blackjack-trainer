# Blackjack Trainer (offline PWA)

Drills the strategy in `Blackjack Basic Strategy Chart (3_2, H17, Surrender).xlsx`.
No server, no dependencies, no network after first load.

- **PC:** double-click `index.html` (keys: H S D P R to answer, Enter/Space = next).
- **iPhone:** host the `app/` folder anywhere over HTTPS (e.g. GitHub Pages), open in Safari once,
  Share > Add to Home Screen. After that it runs fully offline (service worker caches everything).
- **Change the strategy:** edit the xlsx, run `py build_data.py` (regenerates `strategy.js`).
  If you change files, bump `V` in `app/sw.js` so phones refresh the cache.
- `node test_app.js` sanity-checks the extracted charts.

Count -> chart: TC 0..+2 = basic; +3/+4 = +3; +5/+6 = +5; +7 = +7; +8/+9 = +8; +10 up = +10;
-1 = -1; -2/-3 = -2; -4/-5 = -4; -6 and below = -6.
