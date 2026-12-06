# The Poetry Nook

A warm, pink corner for reading, keeping, and writing poems. Built with plain
HTML, CSS, and JavaScript only — no framework, no build step, no accounts.

## Open it

Double-click `index.html`, or serve the folder and open it in a browser:

```
cd poetry-nook
python3 -m http.server 8080
```

then visit `http://localhost:8080`.

## What's inside

| File | What it does |
| --- | --- |
| `index.html` | The page: three sections — Discover, My Poems, Saved |
| `styles.css` | The warm pink theme, layout, and responsive rules |
| `app.js` | Poem loading, saving, writing, editing, deleting |
| `images/` | The illustration shown beside the reader |

## How the three sections work

- **Discover** pulls one random poem at a time from [PoetryDB](https://poetrydb.org),
  a free open poetry source. "Another poem" fetches a fresh one.
- **Save this poem** keeps the poem you're reading in your **Saved** shelf.
- **My Poems** is your writing table: write a title and lines, save it, then
  edit or remove it later.

## Where your poems live

Everything you write and every poem you save is stored in this browser's
`localStorage` under two keys:

- `the-poetry-nook.favorites.v1` — poems you saved from the reading shelf
- `the-poetry-nook.written.v1` — poems you wrote yourself

Nothing is sent to a server and nothing is shared. Your poems stay on the
device and in the browser you used to write them, so they survive closing the
tab but not clearing your browser data.

## Notes

- The random-poem feature needs an internet connection; the rest works offline.
- To move your poems to another browser, copy the two `localStorage` keys
  above (DevTools → Application → Local Storage).
