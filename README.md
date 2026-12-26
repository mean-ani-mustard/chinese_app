# 读书

A reader for Chinese learners. Paste any Chinese text, tap a word to see its pinyin,
definitions and usage labels (idiom, literary, colloquial, bound form…), and save words together
with the sentence you found them in. Works with simplified and traditional characters.

- **Texts:** a library of the texts you paste, with titles.
- **Words:** your saved words, sorted into folders; a word can be in several folders.
- **Writing:** tap any character in the dictionary panel, your words or a drill's answer to watch it being
  written stroke by stroke, trace it, or write it from memory. The Writing page (under Practice) teaches
  the basic strokes and the rules of stroke order.
- **Practice:**
  - **Review:** spaced repetition with [FSRS](https://github.com/open-spaced-repetition/ts-fsrs),
    the scheduler Anki uses. Every saved word joins the review, comes back as one of the drills
    below, and is rated Hard, Good or Easy after a right answer (a wrong one counts as Again).
  - **Mix-ups:** whenever you pick one Chinese word for another, the pair is kept and drilled head
    to head until you get it right three times in a row.
  - **Drills:** telling look-alikes apart (characters sharing parts, words sharing a character,
    words typed with the same pinyin keys), quizzes on meaning, usage and pinyin, and tone drills
    by sight or by ear, with per-pair accuracy.
  - **Progress:** where your words stand, what's due this week, answers per day, accuracy per drill
    type, and each tone pair before and now.

The interface is in English or Georgian (the EN | ქა switch in the top bar); dictionary definitions stay
in English. The first visit follows the browser's language.

You can use it without an account: the dictionary and other data are static files, and your texts,
words and settings are stored in the browser's IndexedDB. Signing in (Google, or email and password)
keeps texts, words, folders, reviews and practice history in your account instead, synced live
across devices.
Whatever was saved on the device moves into the account at sign-in. Accounts run on Firebase: `npm run dev`
always uses the local Firebase emulators, and the built site uses the project in `.env.production`.

## Running it

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

To use accounts, also start the Firebase emulators in a second terminal (needs Java 11 or newer):

```bash
npm run emulators
```

They run a local, throwaway Firebase project called `demo-dushu`: any email works, Google sign-in shows
a fake account picker, and nothing is sent to Google. The emulator dashboard at http://127.0.0.1:4000
shows the accounts and the stored data. Data is saved to `emulator-data/` when the emulators stop.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload |
| `npm run emulators` | Start the local Firebase emulators for sign-in and sync |
| `npm test` | Run the automated tests (Node's built-in test runner) |
| `npm run build` | Type-check and build the production site into `dist/` |
| `npm run lint` | Run the linter (oxlint) |
| `npm run deploy` | Build the site and put it online, with the database rules |
| `npm run dict -- <cedict file> public/cedict.json` | Rebuild the dictionary from CC-CEDICT |
| `npm run frequency -- <jieba dict.txt> public/cedict.json public/word-frequency.json` | Rebuild word frequencies |
| `npm run strokes -- <hanzi-writer-data folder> public/strokes` | Rebuild the stroke order |
| `npm run characters -- <dictionary.txt> public/characters.json` | Rebuild the character parts |

## Putting it online

The site runs on Firebase Hosting, next to its accounts and data. Once, to set it up:

1. In the [Firebase console](https://console.firebase.google.com), create a project. The free Spark plan
   is enough, and it can't run up a bill.
2. Under Authentication → Sign-in method, turn on Google and Email/Password.
3. Under Firestore Database, create a database in production mode. Its location can't be changed later.
4. Under Project settings → Your apps, add a web app, and copy the values it shows into a file called
   `.env.production`:

   ```
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_APP_ID=
   ```

   These aren't secret (every visitor's browser gets them), so the file can be committed.
5. Add the project ID to `.firebaserc`, next to `default`: `"production": "your-project-id"`.
6. Sign in with `npx firebase login`.

Then, every time: `npm run deploy`. It stops if `.env.production` is incomplete or names a different project.

## Data sources and licenses

The app's own code has no license yet. Reviews are scheduled with
[ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT) and characters are drawn with
[Hanzi Writer](https://github.com/chanind/hanzi-writer) (MIT), both installed from npm. The data
files in `public/` come from four open projects, each under its own license; the full texts are
in [`LICENSES/`](LICENSES/).

| File | Source | License |
| --- | --- | --- |
| `public/cedict.json` | [CC-CEDICT](https://cc-cedict.org/wiki/), published by [MDBG](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `public/word-frequency.json` | `dict.txt` from [jieba](https://github.com/fxsjy/jieba), © 2013 Sun Junyi | MIT, see [`LICENSES/jieba-MIT.txt`](LICENSES/jieba-MIT.txt) |
| `public/characters.json` | `dictionary.txt` from [Make Me a Hanzi](https://github.com/skishore/makemeahanzi), derived from Unihan and CJKlib | LGPL-3.0-or-later, see [`LICENSES/makemeahanzi-LGPL.txt`](LICENSES/makemeahanzi-LGPL.txt) (with the Unicode notice) and [`LICENSES/GPL-3.0.txt`](LICENSES/GPL-3.0.txt) |
| `public/strokes/` | [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) 2.0.1, from Make Me a Hanzi and fonts by Arphic Technology | Arphic Public License, see [`LICENSES/arphic-public-license.txt`](LICENSES/arphic-public-license.txt) |

Each JSON file is a converted copy of its source, made by the matching script in `scripts/`, and
stays under the source's license. The app also credits all four in its footer.

### Updating the data

Download the source file, then run the matching command from the table above:

- CC-CEDICT: `cedict_1_0_ts_utf-8_mdbg.txt.gz` from the MDBG page linked above.
- jieba: `jieba/dict.txt` from the jieba repository. Rebuild the dictionary first, because word
  frequencies are only kept for words CC-CEDICT knows.
- Make Me a Hanzi: `dictionary.txt` from the Make Me a Hanzi repository.
- Stroke order: the unpacked `hanzi-writer-data` package from npm (`npm pack hanzi-writer-data`).

## How the code is organized

```
scripts/                         Turn each downloaded data file into a compact JSON file in public/, and check
                                 the setup before a deploy
src/
  main.tsx                       Entry point: mounts <App /> into index.html
  App.tsx                        App state: texts, saved words, folders, practice history, settings, current view
  types.ts                       Shared types
  index.css                      Theme colors, fonts, shared button, chip and tag styles
  i18n/
    i18n.ts                      Picks and fills in messages, plurals, numbers and dates
    en.ts, ka.ts                 Every interface text in English and Georgian, under the same keys
    georgian.ts                  Georgian dates and numbers, which Chrome has no data for
    context.ts                   useI18n() for components
  hooks/
    useStoredState.ts            useState that loads from and saves to IndexedDB
    useAccount.ts                Who is signed in; loads Firebase only when needed
    useCloudData.ts              Account data that updates live and saves only what changed
    useChineseVoice.ts           Whether the computer has a Chinese voice for listening drills
    useNow.ts                    The current time, refreshed every minute, for due counts
  lib/
    storage.ts                   A tiny key-value store on IndexedDB
    firebaseConfig.ts            Which Firebase project accounts use: local emulators or the real one
    firebase.ts                  Everything that talks to Firebase: sign-in, sync, moving device data
    dictionary.ts                Loads the dictionary, indexes both scripts, orders readings
    segment.ts                   Splits text into words (most-probable split using word frequencies)
    pinyin.ts                    Converts "zhong1 guo2" to "zhōng guó"
    definitions.ts               Extracts usage labels, measure words and cross-references
    characters.ts                Character parts: radicals and sound parts
    strokes.ts, strokeFiles.ts   Loads how a character is written, a small file at a time
    writingLessons.ts            The basic strokes and stroke-order rules on the Writing page
    speech.ts                    Text-to-speech with a Chinese voice
    review.ts                    Spaced repetition: grading a word, its next due date, stages
    practiceLog.ts               Answers per day, drill type and tone pair
    progress.ts                  The numbers on the Progress page: stages, forecast, streak, trends
    practice/                    Builds practice questions: look-alikes, quizzes, tones, mix-ups, pinyin checking
  components/
    Header.tsx                   Top bar with the Texts, Words and Practice tabs and the account button
    AccountDialog.tsx            Sign in, create an account, profile and sign out
    Avatar.tsx                   Profile picture or initial
    LibraryView.tsx              The list of saved texts
    PasteView.tsx                Adding or editing a text
    ReaderView.tsx               The tappable text, pinyin modes, keyboard navigation
    WordPanel.tsx                Dictionary panel for the tapped word: save, reading, folders
    SavedWordsView.tsx           Saved words with their sentences, filtered by folder
    FolderChips.tsx              Toggle a word's folders, or create one
    DefinitionText.tsx           Renders a definition with its cross-references
    practice/                    The Practice page, review and drill sessions, questions, tone-pair grid,
                                 and the Progress page with its charts
    writing/                     Tappable characters, the stroke-by-stroke window and the Writing page
tests/                           Automated tests, run with npm test
LICENSES/                        License texts for the data files
firebase.json, .firebaserc       Firebase setup: hosting, and the emulators' demo-dushu project
firestore.rules                  Security rules: each account can only read and write its own data
```
