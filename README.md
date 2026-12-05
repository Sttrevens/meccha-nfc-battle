# MECHA NFC BATTLE

Harry Xin’s student project pairs physical NFC cards with a turn-based mech game. Collect cards, mix and match parts in the hangar, then take your build into battle.

[![A phone revealing a mech part after a card tap](media/film-cover.jpg)](https://github.com/Sttrevens/meccha-nfc-battle/releases/download/final/mecha-nfc-battle-final.mp4)

[Final film](https://github.com/Sttrevens/meccha-nfc-battle/releases/download/final/mecha-nfc-battle-final.mp4) · [Editable film and media](https://github.com/Sttrevens/meccha-nfc-battle/releases/download/final/mecha-nfc-battle-film-source.zip) · [Print-ready cards](design/print/cards-print-69x94mm.pdf)

## Play

[Download the project](https://github.com/Sttrevens/meccha-nfc-battle/archive/refs/tags/final.zip) and open `index.html` in a browser. On the Scan screen, choose **Random Card** or pick a part from the deck. Equip it and select **Sortie** to fight.

The [iPhone project](ios/) includes an offline build and a Core NFC build option. Card artwork and print files are in [`design/`](design/). Models and sound assets are in [`art/`](art/).

## Build

```sh
npm ci
npm run build
npm test
```

Film narration by Harry Xin. Game audio credits and licence details are in [Audio sources](art/audio/SOURCES.md).
