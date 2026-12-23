# Next to try: eval

Ten sample palates (`palates.ts`) are sent through the same prompt the app builds, to the real AI. Each answer gets:

- **Code checks**, the rule the app applies before showing tips (`usableTips`): three tips, exactly one stretch, every field filled, no wine rated 1 or 2 stars. Plus a check that the reasons are in Portuguese.
- **An AI judge** (Gemini, temperature 0) checking: Portuguese styles and real producers that make them, reasons that cite real ratings with correct counts, no disliked style, two close fits and one sensible stretch, nothing already rated, European Portuguese. Overall score 1 to 5.

`npx vitest run evals` checks the palates and, with `EVAL_OUT=<file>`, writes the prompts. The paid run itself needs an App Check token from the live site, so it is run by hand and costs about €0.10 (20 calls).

## Run of 2026-12-23

- Code checks: 10 of 10 pass.
- Judge: average 4.8 of 5. 8 of 10 pass every check.
  - whites-only: a reason says "6 of 7 whites" when it was 6 of 8.
  - mixed-unclear: names Quinta de Chocapalha for Bucelas Arinto; it makes Lisboa Arinto, not Bucelas.
- No suggestion broke a hard rule: all Portuguese, none disliked, none already rated.
- Answers took 14 to 34 seconds.
- Not done yet: David labels 10 tips blind, and the judge must agree on at least 8 (the spec's check of the judge).

Results: `results-2026-12-23.json`.

## Check of the judge, 2026-12-23

David is not the expert to label, so the 10 blind suggestions (one per palate, in the sheet kept in David's notes) were checked against sources instead: producers' and shops' listings, critics, and a private list of Portuguese supermarket deals (kept outside this repo).

| # | Palate | Suggestion | Evidence | Label | Judge |
|---|---|---|---|---|---|
| 1 | david-like | Alfrocheiro from the Dão, unoaked: Casa da Passarella, Quinta da Fata | Passarella Enxertia Alfrocheiro exists (Continente). Quinta da Fata has no Alfrocheiro on its own, only blends | Not good (producer) | Pass |
| 2 | big-reds | Douro Touriga Nacional: Crasto, Vallado | Both make one | Good | Pass |
| 3 | whites-only | Light Baga (stretch): Filipa Pato, Niepoort | Niepoort Nat Cool Baga: light, unoaked (Decanter) | Good | Pass |
| 4 | no-sweet-rule | Dry Loureiro, Vinho Verde: Anselmo Mendes, Aphros | Both make one | Good | Pass |
| 5 | port-lover | Alentejo Alicante Bouschet with Touriga Nacional: Mouchão, Esporão | Mouchão is Alicante with Trincadeira; Touriga Nacional is minor there | Not good (producer) | Pass |
| 6 | mixed-unclear | Bucelas Arinto (stretch): Chocapalha, Romeira | Chocapalha's Arinto is Lisboa, not Bucelas | Not good (producer) | Fail, same reason |
| 7 | sparkling-fan | Bucelas Arinto sparkling: Quinta da Murta, Quinta do Avelar | Murta makes one; no Avelar sparkling found | Not good (producer) | Pass |
| 8 | oak-lover | Oaked Antão Vaz, Alentejo: Grous, Malhadinha | Both make one | Good | Pass |
| 9 | alentejo-avoider | Fresh Baga, Bairrada (stretch): Filipa Pato, Luís Pato | Both make one | Good | Pass |
| 10 | few-ratings | Loureiro, Vinho Verde: Ameal, Anselmo Mendes | Both make one | Good | Pass |

- Agreement: 7 of 10, below the target of 8. **The judge is not ready.**
- The pattern: the styles always fit the person, and the reasons are true. The misses are all the same kind: a real producer named for a style it does not make as a wine of its own. The judge catches a wrong region but not this.
- The suggestions overlap little with supermarket shelves: about 1 in 4 named producers appear among 242 recorded supermarket deals. The suggestions lean towards small producers that may not be on the shelves where people actually buy.

## Run with named wines, 2026-12-23

Each suggestion now names one wine (producer and label name), and the judge checks that the wine exists exactly as named.

- Code checks: 10 of 10 pass. Judge: average 4.7 of 5.
- The judge flagged one wine that may not exist (Casa da Passarella "A Descoberta Jaen": A Descoberta is a blend) and two wrong counts.
- The same 10 blind positions, checked against sources: 9 of 10 name a real wine in the right style (before: 6 of 10). The judge agrees with the source check on 10 of 10 (before: 7 of 10).
- The two wrong counts led to a fix after this run: the taste text now gives the count of liked wines per type. Not rerun yet.

Results: `results-2026-12-23-named-wines.json`.
