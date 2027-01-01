# Books and drawings of plans for things customers make (`q_carving_catalog`)

Collected overnight 2026-12-31 (`in_4090`). The PDFs went to the owner in chat and are not kept here; `prototypes/pattern-books/` rebuilds
them (`build.py` with `plans.tsv` for Internet Archive books, `measured.py` for Library of Congress drawings). Books were checked by sample
pages, not page by page.

**Rights:** the books were published in 1930 or before, so they are public domain in the United States; other countries differ, and company
names in them (Sears, Radford, Fitz) stay trademarks. The measured drawings are from the US government surveys HABS and HAER, which the
Library of Congress marks "no known restrictions" for US government images. This is not legal advice.

## Internet Archive books (identifiers in `plans.tsv`)

| Subject | Strong | Weak or background only |
|---|---|---|
| Mechanisms | 507 Mechanical Movements 1908; Hiscox 1903 and 1927 | |
| Clocks | escapements 1904 | the other three are mostly theory and repair text |
| Boats | Miniature Boat Building 1928; Boat Building 1911; Canoe and Boat Building 1889; Model Yachts 1880 | |
| Trains and engines | Model Steam Locomotives 1922; Model Locomotive 1904 (grey paper whitened after building); Model Engine Making 1888; Steam Turbines 1904; Model Making 1919 | |
| Planes and kites | Model Airplane News July and August 1929; 25 Kites 1929; kite books 1903 and 1909 | Book of Gliders 1930 (full-size gliders) |
| Bird houses | USDA bulletin 1914; Bird Houses and Kites 1920 | |
| Houses (for doll houses) | Sears 1911; Radford 1903 | A Book of House Plans 1912 |
| Toys and puzzles | American School Toys 1920 (full patterns); Advanced Toy Making 1922; Toy-Making 1915, 1916; amateurs 1889; tin can toys 1919; Puzzles Old and New 1893 | the 1915 wooden and mechanical toys is a re-typeset copy with small figures; electric toys 1914 is mostly wiring |
| Furniture and workshop | box furniture 1915; The American Boys' Workshop 1914; mission furniture parts 1 to 3 (part 2 is an original scan; 1 and 3 are re-typeset copies) | |
| Scroll sawing and lettering | Sorrento designs 1877 (silhouette patterns); ornamental alphabets 1862 | the fretwork books are mostly method, few patterns |
| Carriages and water wheels | Coach-makers' handbook 1875; Fitz water wheel catalog 1928 | |
| Sundials | | Ye Sundial Booke 1914: drawings of sundials with mottoes, no plans |

Left out after looking: *The Bird House Man* (a novel) and *Automata Old and New* (a lecture, no plans).

## Measured drawings (Library of Congress, HABS and HAER; the best source for models)

| Subject | Item ids (`loc.gov/pictures/item/<id>/`) |
|---|---|
| Schooners (hull lines, tables of offsets) | ca1506, wa0212, ny1621, ca1505, ca1521 |
| Lighthouses | nc0497, mi0348, fl0782, mi0225 |
| Covered bridges | ga0911, mn0622, pa3662, nh0177, ca1341, wi0814 |
| Carousel | md1366 |
| Mills, a depot, windmills | ar0051, nc0357, va0412, va0811, ct0096, oh0476, il0166 |
| Houses | wv0331, wv0332, al0904, tx0648, sc0726 |

There are far more of these than were taken (`measured.py find "words"` lists them; the site refuses fast requests, so wait and retry).

## Gaps

No book of doll house plans was found (the house books and survey houses stand in). Nothing on model cars, aircraft after 1930,
musical instruments or chess sets.
