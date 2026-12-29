# Book Web

See the small, unexpected details your books have in common.

- `npm install` once
- `npm test` for the automated checks
- `npm run build` to make `site/index.html`, the whole app in one file

There is no server, no AI and no key. Books are looked up in [Open Library](https://openlibrary.org) from the
reader's browser, and saved in that browser.

- `lib/terms.ts` decides when two wordings mean the same thing
- `lib/suggest.ts` and `lib/words.ts` spot details in a book's listing
- `lib/connections.ts` does the matching and ranking
- `lib/store.ts` saves books
- `lib/goodreads.ts` reads a Goodreads export
- `lib/show.ts` picks which books to draw when there are hundreds
- `lib/sample.ts` holds the invented sample books
- `components/` has the screens

Any change pushed to `main` rebuilds `index.html`, which GitHub Pages serves.
