# Sketch: customize and quote (`in_3525`)

**The AI's sketch of the human's ideas. Not a decision; nothing built.** "In the app" is from reading file headers, not from running it.

**Pitch:** let your customers customize it and price it themselves.

## 1. The seller designs (the editor as it is)

## 2. The seller sets up the page

```
 Make a customer page: "Desk name plate"
 What may the buyer change?          Limits
  [x] Name on the front   (text)     1-14 letters
  [x] Width               (size)     120-240 mm
  [x] Colour              (choice)   black, white, oak
  [ ] Wall thickness                 (locked)
 Price
  material 0.03 /g   machine 2.00 /h   labour 4.00   screws 0.05 each
  marketplace fees 10%   margin 40%
 [ Try the extremes ]   [ Publish ]
```

"Try the extremes" rebuilds the smallest, largest and longest choices and refuses to publish if one fails.

## 3. The buyer chooses (no modelling tools)

```
 +----------------------------+  Name    [ SAM_______ ]
 |                            |  Width   [----o-----] 180 mm
 |     live 3D view           |  Colour  (o) black ( ) white ( ) oak
 |     (turn and zoom only)   |
 +----------------------------+  Price   18.40     [ Order ]
```

## 4. The seller gets the order

```
 Order 1042  SAM, 180 mm, black          paid 18.40
  files:  plate.3mf  (this exact version)
  parts:  2 x M3 socket head, 2 x M3 nut
  material: 64 g PLA black        cost 7.10   margin 11.30
```

## What the app has, and what is missing

| Need | Today | Missing |
|---|---|---|
| Sizes that drive the model | named parameters and formulas | marking which ones a buyer sees, with limits |
| Names, colours, style choices | text tool; body colours | text, colour and choice as parameters |
| Rebuild in a browser | the kernel runs there | a small view-and-choose page |
| Volume for material cost | volume is already worked out | price setup; print time |
| Hardware count | M3 to M8 screws and nuts | a parts list; bought parts and suppliers |
| Print file | STL, 3MF, STEP export | made automatically per order |
| Fit for the printer | clearance fits | a saved value per printer (reopens an earlier decision) |
| Accounts, hosting, orders, payment | planned, not built | all of it |
| Shop connection | none | link first, embed and webhooks later |

## Smallest version to test

A link to one page: the buyer changes text, size and colour, sees a price, and presses "send my choices". The seller takes payment in the shop they already have. No accounts for buyers, no payment, no stock.

## Open questions

- Where does the model rebuild: the buyer's browser (cheap, can expose the design) or our server (protects it, costs more)?
- Who sets print time: the seller's figure per size, or a slicer on the server?
- Is the page part of the $5 or a module (`dec_modules_model`)?
- Do sellers want it? Show the drawings above to a few before building.
