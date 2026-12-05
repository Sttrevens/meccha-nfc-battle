# Project tools

Run these commands from the repository root.

```sh
npm ci
npm run build
npm test
```

`build.js` assembles the offline HTML from `src/`, the three model families in `art/`, and the embedded audio. Regenerate the NFC writer after updating card data:

```sh
node tools/make-writer.js index.html nfc-writer.html
```

The browser tools use local Chrome. Set `CHROME_PATH` if its executable lives outside the standard macOS location.

```sh
node tools/run-checks.mjs index.html
node tools/print-cards.mjs index.html design/print
node tools/conformance.mjs index.html
```

The gameplay recorder also needs FFmpeg. Export a recording with `node tools/record.mjs index.html gameplay.mp4`.
