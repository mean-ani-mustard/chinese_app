# 读书

A reader for advanced Chinese learners. Paste any Chinese text, tap a word to see its pinyin,
definitions and usage labels (idiom, literary, colloquial, bound form…), and save words together
with the sentence you found them in. Works with simplified and traditional characters.

- **Texts:** a library of the texts you paste, with titles.
- **Words:** your saved words, sorted into folders; a word can be in several folders.
- **Practice:** drills for telling look-alikes apart (characters sharing parts, words sharing a
  character, words typed with the same pinyin keys), quizzes on meaning, usage and pinyin, and tone
  drills by sight or by ear, with per-pair accuracy.

Everything runs in the browser. The dictionary and other data are static files, and your texts,
words and settings are stored in the browser's IndexedDB. There is no server or account yet.

## Running it

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload |
| `npm test` | Run the automated tests (Node's built-in test runner) |
| `npm run build` | Type-check and build the production site into `dist/` |
| `npm run lint` | Run the linter (oxlint) |
| `npm run dict -- <cedict file> public/cedict.json` | Rebuild the dictionary from CC-CEDICT |
| `npm run frequency -- <jieba dict.txt> public/cedict.json public/word-frequency.json` | Rebuild word frequencies |
| `npm run characters -- <dictionary.txt> public/characters.json` | Rebuild the character parts |

## Data sources and licenses

The app's own code has no license yet. The data files in `public/` come from three open projects,
each under its own license; the full texts are in [`LICENSES/`](LICENSES/).

| File | Source | License |
| --- | --- | --- |
| `public/cedict.json` | [CC-CEDICT](https://cc-cedict.org/wiki/), published by [MDBG](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `public/word-frequency.json` | `dict.txt` from [jieba](https://github.com/fxsjy/jieba), © 2013 Sun Junyi | MIT, see [`LICENSES/jieba-MIT.txt`](LICENSES/jieba-MIT.txt) |
| `public/characters.json` | `dictionary.txt` from [Make Me a Hanzi](https://github.com/skishore/makemeahanzi), derived from Unihan and CJKlib | LGPL-3.0-or-later, see [`LICENSES/makemeahanzi-LGPL.txt`](LICENSES/makemeahanzi-LGPL.txt) (with the Unicode notice) and [`LICENSES/GPL-3.0.txt`](LICENSES/GPL-3.0.txt) |

Each JSON file is a converted copy of its source, made by the matching script in `scripts/`, and
stays under the source's license. The app also credits all three in its footer.

### Updating the data

Download the source file, then run the matching command from the table above:

- CC-CEDICT: `cedict_1_0_ts_utf-8_mdbg.txt.gz` from the MDBG page linked above.
- jieba: `jieba/dict.txt` from the jieba repository. Rebuild the dictionary first, because word
  frequencies are only kept for words CC-CEDICT knows.
- Make Me a Hanzi: `dictionary.txt` from the Make Me a Hanzi repository.

## How the code is organized

```
scripts/                         Turn each downloaded data file into a compact JSON file in public/
src/
  main.tsx                       Entry point: mounts <App /> into index.html
  App.tsx                        App state: texts, saved words, folders, settings, current view
  types.ts                       Shared types
  index.css                      Theme colors, fonts, shared button, chip and tag styles
  hooks/
    useStoredState.ts            useState that loads from and saves to IndexedDB
    useChineseVoice.ts           Whether the computer has a Chinese voice for listening drills
  lib/
    storage.ts                   A tiny key-value store on IndexedDB
    dictionary.ts                Loads the dictionary, indexes both scripts, orders readings
    segment.ts                   Splits text into words (most-probable split using word frequencies)
    pinyin.ts                    Converts "zhong1 guo2" to "zhōng guó"
    definitions.ts               Extracts usage labels, measure words and cross-references
    characters.ts                Character parts: radicals and sound parts
    speech.ts                    Text-to-speech with a Chinese voice
    practice/                    Builds practice questions: look-alikes, quizzes, tones, pinyin checking
  components/
    Header.tsx                   Top bar with the Texts, Words and Practice tabs
    LibraryView.tsx              The list of saved texts
    PasteView.tsx                Adding or editing a text
    ReaderView.tsx               The tappable text, pinyin modes, keyboard navigation
    WordPanel.tsx                Dictionary panel for the tapped word: save, reading, folders
    SavedWordsView.tsx           Saved words with their sentences, filtered by folder
    FolderChips.tsx              Toggle a word's folders, or create one
    DefinitionText.tsx           Renders a definition with its cross-references
    practice/                    The Practice page, a practice session, questions, tone-pair grid
tests/                           Automated tests, run with npm test
LICENSES/                        License texts for the data files
```
