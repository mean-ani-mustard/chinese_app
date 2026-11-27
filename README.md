# 读书

A reader for advanced Chinese learners. Paste any Chinese text, tap a word to see its pinyin,
definitions, and usage labels (idiom, literary, colloquial, bound form…), and save words together
with the sentence you found them in. Works with simplified and traditional characters.

Everything runs in the browser: the dictionary is a static file and your text, saved words, and
settings live in `localStorage`. There is no server or account.

## Running it

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload |
| `npm run build` | Type-check and build the production site into `dist/` |
| `npm run lint` | Run the linter (oxlint) |
| `npm run dict -- <cedict file> public/cedict.json` | Rebuild the dictionary from a CC-CEDICT download |

## Updating the dictionary

The dictionary is [CC-CEDICT](https://cc-cedict.org/wiki/), published by MDBG under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). To refresh it, download
`cedict_1_0_ts_utf-8_mdbg.txt.gz` from the
[MDBG CC-CEDICT page](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) and run:

```bash
npm run dict -- path/to/cedict_1_0_ts_utf-8_mdbg.txt.gz public/cedict.json
```

## How the code is organized

```
scripts/build-dictionary.mjs   CC-CEDICT text file → compact public/cedict.json
src/
  main.tsx                     Entry point: mounts <App /> into index.html
  App.tsx                      App state: text, saved words, settings, current view
  types.ts                     Shared types
  index.css                    Theme colors, fonts, shared button and tag styles
  hooks/usePersistentState.ts  useState that is saved to localStorage
  lib/
    dictionary.ts              Loads the dictionary and indexes it by simplified and traditional form
    segment.ts                 Splits text into words (bidirectional maximum matching)
    pinyin.ts                  Converts "zhong1 guo2" to "zhōng guó"
    definitions.ts             Extracts usage labels, measure words, and cross-references
  components/
    Header.tsx                 Top bar with the Read and Saved words tabs
    PasteView.tsx              Text box for pasting a new text
    ReaderView.tsx             The tappable text, pinyin modes, keyboard navigation
    WordPanel.tsx              Dictionary panel for the tapped word
    SavedWordsView.tsx         The saved word list with example sentences
    DefinitionText.tsx         Renders a definition with its cross-references
```
