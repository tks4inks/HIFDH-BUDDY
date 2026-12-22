# Safha Recall (HIFDH-BUDDY)

Daily Quran revision for huffadh, two facing mushaf pages at a time.

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/tks4inks/HIFDH-BUDDY)

This sample covers juz 1 to 5 (pages 1–102) and juz 27 to 30 (pages 521–604): 93 two-page batches, 18 ten-page piles, 9 juz piles and 20,369 flashcards.

## Run it

It is a static site with no build step. Netlify publishes the `site` folder (see `netlify.toml`). Locally: `python3 -m http.server -d site` and open http://localhost:8000.

## What is where

- `site/` the app. `cards.js` makes the flashcards and quizzes, `app.js` the screens, `pages/` the mushaf photos, `data/` the text and the position of each ayah on its page.
- `content/` theme stories. Edit these, then rebuild. `stories-2.txt` also holds drafts for batches 52–100, which are not in the sample and still need checking against the page breaks of this mushaf.
- `tools/` the scripts that made `site/data` from the source PDFs. Their input paths point at temporary folders, so set those before running them.

## Sources

- Page photos and page breaks: Madinah mushaf, King Fahd Complex (604 pages, newer print).
- Translation (Abdullah Yusuf Ali) and transliteration: Quran411 side-by-side PDF.
- Tafsir Ibn Kathir, abridged English edition: section titles in the cards. Full text opens from [spa5k/tafsir_api](https://github.com/spa5k/tafsir_api).
- Arabic text: [quran-text](https://github.com/quran-ws/quran-text), CC BY 4.0. Font: KFGQPC HAFS Uthmanic Script, unmodified. Interface fonts: Alegreya and Alegreya Sans, OFL.

The theme stories are short retellings, not a tafsir. Have a teacher check them before wide use. The look-alike list was made by comparing wording by computer.
