# The picture catalogue

**⋯ → Catalogue** (`dec_picture_catalogue`): pictures to scan from, and **Add to catalogue**: choose a picture, drag four corners round it,
turn it, make the paper white, name it, say what it is for and its style. The list is narrowed by purpose, type, style and repeats. A catalogue picture can be zoomed and moved (`ui/viewer.ts`), and it or a
marked part of it is given to Image to sketch or Impression, downloaded, or added as a picture of its own. Inspiration pictures are only looked at. The pictures that come with the app are in
`app/public/catalogue/` (written by an export, see `docs/catalog/recipe.md`); pictures added here are kept in this browser only.
The folders inside are the app's layers (`tools/check_layers.py`); only `main.ts` may import from here.

Each item keeps the file as given and its recipe (`shared/item.ts`), so a better cleaning step can be run on it again.

## Taking it out

Delete this folder and `app/public/catalogue/`; in `main.ts` the `createCatalog` lines, the `catalogue` row branch and drop lines; the row in `interaction/appmenu.ts`;
`"catalog"` in `tools/check_layers.py`. Keep `compiler/straighten.ts` (Impression uses it).
