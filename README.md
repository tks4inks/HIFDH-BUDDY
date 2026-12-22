# Safha Recall (HIFDH-BUDDY)

Daily Quran revision for huffadh, two facing mushaf pages at a time.

It covers the whole Quran, pages 1 to 604: 302 two-page batches, 60 ten-page piles, 30 juz piles, 87,504 flashcards and about 281,000 possible quiz questions. Each two pages also list words to know, Ibn Kathir's sections and the ayahs that have a report on why they were revealed.

## The daily path

A first visit asks two things, where someone is revising and how long each day, then opens the first step. Today splits the daily goal into steps of about five minutes: recite the covered pages, recall with flashcards, understand the story, test yourself (`site/steps.js`). A step ends at the first natural stop after its time. It can be finished early or left and picked up again. The Recall step serves due cards first, including those of older pages, then new ones with the kinds taking turns. Every full deck, quiz, page and pile stays open at any time, and all practice counts.

Meeting the daily goal is the one finish line. It marks today's pages as revised if they were opened that day, and the next day moves on. Pages chosen after the goal was met wait for the next day.

Card kinds, quiz topics and the way of answering are behind an Options button, which remembers the last choice outside the steps.

## Accounts, leaderboards and streaks

People can practise without an account. With one (Google or any email address) their streak, goal and card progress follow them to every device, and they appear on the leaderboards: everyone, their country, and private groups joined by link or code.

### Turn it on

This needs a deploy from this repository on one of Netlify's credit-based plans (every new Netlify account has one). The zip has no accounts.

1. In Netlify, add a new project from this GitHub repository, or link an existing project to it under **Project configuration > Developer settings > Continuous deployment > Repository > Manage repository**. Do not use a "Deploy to Netlify" button: it makes a copy of the repository, and the site then never gets updates from this one. Netlify creates the database and its tables by itself from `netlify/database/migrations`.
2. Open `https://app.netlify.com/projects/YOUR-PROJECT-NAME/identity` and select **Enable Identity**. In the menus it is **Identity**, which some accounts show under **Project configuration**.
3. Under **Identity > Registration > External providers**, select **Add provider**, then Google. The default setting works at once, but Google then names "Netlify Identity" on its sign-in screen. To show your own name, enter your own Google client ID and secret there.
4. Leave registration on **Open**, and leave email confirmation on. Without confirmation anyone could register with your address and get the email list.
5. Under **Project configuration > Environment variables**, add `ADMIN_EMAILS` with your own email address (several with commas), then redeploy.

Sign in with that address and the **You** page shows **Download the email list** (CSV, with who agreed to receive email) and lets you remove names from the public leaderboards. All accounts are also listed in Netlify under **Identity > Users**.

Set `DATABASE_URL` to use another Postgres instead of Netlify Database. Apply the migration there yourself.

### Group room

Every private group has a room under **Groups**: rounds to play together, the chat and the group's leaderboard on one screen.

The game is a round: a board of five topics, with 15 or 25 tiles from the pages and topics a member picks (today's two pages, ten or a juz). A round stays open for 1, 3 or 7 days, and up to five can be open at once, so friends play in their own time and place. Each player's clock starts when the question and its page photo are on their own screen and stops when they tap, so a slow network costs nothing. The shortest right answer earns the whole tile, the next 80%, 60%, 50% and 40%, whoever played first, and points settle as later players finish. Recall tiles are recited from memory and judged by each person, for full points without a prize for speed, so nobody is rewarded for rushing the Quran. A player sees an answer and the others' times only after answering. Times are measured on the player's device, so this trusts friends to play fair. Round points decide the round only; practice time and right answers count towards the daily goal and the leaderboards as usual. The rules are in `netlify/lib/game.mjs`, the screen in `site/game.js`.

The chat is open to members only. It stays on screen while people revise, does not count as practice time, and keeps the last 200 messages for up to 30 days. People can delete their own messages, and the person who made the group can delete any. Chat and game are stored in Netlify Blobs (`netlify/lib/chat.mjs`), not in the database, because a database that stays awake uses credits. New messages and scores show within about 5 seconds while the room or the chat is open. There are no push notifications.

### Rules

`site/rules.js` holds them for app and server. A day gives 10 points a minute up to 30 minutes, 1 for a card and 3 for a right answer up to 200, and 50 for meeting the goal. A streak counts days on which the goal was met; every seven earn a rest day (two at most) that covers a missed day. Weeks start on Monday, UTC. Time counts only while a page, card or quiz is open and in use. The server caps what a device can report, but practice is measured on the person's own device, so someone determined could still cheat.

### For the phone app

`site/practice.js` keeps `window.safhaPractice` (`{date, seconds, goalSeconds, met}`) up to date and fires `safha:practice` with the same object. A lower goal starts the next day. Set `window.safhaConfig = {api, openUrl}` before `app.js` loads to sign in through the phone's browser.

### Tests

`npm test` checks the rules. With `TEST_DATABASE_URL` set to an empty Postgres that may be wiped, it also tests the server.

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

- `site/` the app. `cards.js` makes the flashcards and quizzes, `speech.js` listens and compares, `app.js` the screens, `steps.js` the daily path, `accounts.js` sign-in, leaderboards and the You page, `practice.js` practice time and streak, `pages/` the mushaf photos, `data/` the text and the position of each ayah on its page.
- `mobile/` the Android and iPhone apps, with the daily alarm and phone lock. See [mobile/README.md](mobile/README.md). `site/native.js` links the pages to them and does nothing in a browser.
- `netlify/functions/check.mjs` the optional AI check. `app.mjs` and `netlify/lib/api.mjs` the accounts server.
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
