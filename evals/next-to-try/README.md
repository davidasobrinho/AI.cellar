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
