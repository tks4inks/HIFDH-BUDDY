# Safha Recall (HIFDH-BUDDY)

Daily Quran revision for huffadh, two facing mushaf pages at a time.

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/tks4inks/HIFDH-BUDDY)

It covers the whole Quran, pages 1 to 604: 302 two-page batches, 60 ten-page piles, 30 juz piles, 87,504 flashcards and about 281,000 possible quiz questions. Each two pages also list words to know, Ibn Kathir's sections and the ayahs that have a report on why they were revealed.

## Quiz

Topics: recite, pages, meaning, uncommon words, grammar, tajwid, verse length, tafsir and story. Answer by choosing, speaking or typing, in Arabic or English. Speech to text is the browser's own (Chrome, Edge, Safari, Samsung Internet; Firefox has it off by default), and `site/speech.js` compares it with the answer as you speak. It checks words, not pronunciation.

### Optional AI check

Spoken meanings are compared by key words. An AI can judge the ones that did not match. It is off by default because it uses your Netlify credits. To turn it on:

1. Deploy from this repository (the zip has no functions).
2. In Netlify, open Project configuration, Environment variables, and add `AI_CHECK` with the value `on`. Then redeploy.

On Netlify's credit plans the AI Gateway supplies the key. To use your own, set `ANTHROPIC_API_KEY` in the same place. Never put a key in this repository. `AI_MODEL` changes the model (default `claude-opus-5-5`). Each visitor is limited to 15 checks a minute.

## Run it

The app is a static site with no build step. Netlify publishes the `site` folder (see `netlify.toml`). Locally: `python3 -m http.server -d site` and open http://localhost:8000.

## What is where

- `site/` the app. `cards.js` makes the flashcards and quizzes, `speech.js` listens and compares, `app.js` the screens, `pages/` the mushaf photos, `data/` the text and the position of each ayah on its page.
- `netlify/functions/check.mjs` the optional AI check.
- `content/` the page stories. `prose-*.txt` is the flowing telling people read. `stories-*.txt` holds a short line for the same ayahs, used by the flashcards and quiz. Edit these, then rebuild. Each story's ranges must cover every ayah of its two pages once, and both files must use the same ranges. `piles.txt` holds the hizb and juz summaries.
- `tools/` the scripts that made `site/data` from the source PDFs. Their input paths point at temporary folders, so set those before running them.

## Sources

- Page photos and page breaks: Madinah mushaf, King Fahd Complex (604 pages, newer print).
- Translation (Abdullah Yusuf Ali) and transliteration: Quran411 side-by-side PDF.
- Tafsir Ibn Kathir, abridged English edition: section titles in the cards. Full text opens from [spa5k/tafsir_api](https://github.com/spa5k/tafsir_api).
- Reasons for revelation: al-Wahidi, Asbab al-Nuzul, in English, opened from the same online copy. It holds strong and weak reports together.
- Arabic text: [quran-text](https://github.com/quran-ws/quran-text), CC BY 4.0. Font: KFGQPC HAFS Uthmanic Script, unmodified. Interface fonts: Alegreya and Alegreya Sans, OFL.

- Uncommon words: al-Muyassar fi Gharib al-Qur'an, from the same tafsir copy. English per word: [@kmaslesa/holy-quran-word-by-word-full-data](https://www.npmjs.com/package/@kmaslesa/holy-quran-word-by-word-full-data).
- Grammar: [Quranic Arabic Corpus](http://corpus.quran.com) v0.4, Copyright (C) 2011 Kais Dukes, GNU GPL, through [mustafa0x/quran-morphology](https://github.com/mustafa0x/quran-morphology). The tags in `site/data/w` are derived from it.
- Tajwid: [quran-tajweed](https://github.com/quran-ws/quran-tajweed) rules, CC BY 4.0. Adapted: stored by word, and يا أيها counted as munfasil only.

The page stories are retellings based on the ayahs and Ibn Kathir's tafsir. They are not a translation or a tafsir. Have a teacher check them before wide use. The look-alike list was made by comparing wording by computer.
