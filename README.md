# What is reproducible in a gastruloid?

A re-reading of Triandafillou et al., *eLife* 2026 ([doi:10.7554/eLife.109268](https://doi.org/10.7554/eLife.109268)):
twenty-six mouse gastruloids imaged by seqFISH, 131,112 nuclei. The paper says the arrangement of cell types is
reproducible. This site checks it against the authors' own deposit, one chapter per claim, each beside a live map you
can pan, zoom and question.

Live: https://mycellome.github.io/gastruloid/

| Path | What |
|---|---|
| `/` | the cover: the short answer and each chapter's verdict |
| `axis/` · `mixing/` · `radius/` · `exposure/` · `endothelium/` · `all/` | the chapters, each with its live canvas in `canvas/` |
| `ledger/` | every claim checked, with its number |
| `data/cellome/<gastruloid>/` | each gastruloid's cells (a cellome package), read by the maps with HTTP Range |

A built site with no build step here: the pages, the canvases (rx-graphic readers, their plugins inside) and the data.
Any static host that answers Range requests serves it.

Licence: [LICENSE.md](LICENSE.md).
