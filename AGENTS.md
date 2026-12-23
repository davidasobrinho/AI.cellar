# Cave Sobri (private-sommelier)

A private cellar app for Portuguese wine: bottles, drinking windows, cellar value and an AI sommelier. An early prototype David builds for himself and his family. Never describe it as a finished or public product.

Project context, decisions and next steps live in David's Claude OS: `Projects/Private Sommelier/Context.md`. Read it before product decisions.

## Run

- `npm run dev` starts the app. `npm run dev -- --mode offline` keeps the cellar in the browser, with no sign-in and no Firebase.
- `npm test` runs the checks (`src/lib/*.test.ts`). `npm run lint` and `npm run build` must pass before a change is done.
- Copy `.env.example` to `.env.local` for Firebase. A build without `VITE_APPCHECK_SITE_KEY` has no working AI.

## Rules

- **Code for rules, AI for language and judgement.** Drinking windows (`src/lib/windows.ts`), prices and cellar value are worked out in code. The model reads labels and recommends.
- Every AI request goes through `src/lib/ai.ts`, which handles retries, fallbacks and plain-language errors. Do not call the model from anywhere else.
- The AI runs on Google's paid billing (Vertex AI). Ask David before anything that makes many model calls, with the rough cost.
- A cellar is visible only to its signed-in members (`firestore.rules`). Never weaken those rules.
- Never commit keys, `.env.local`, or photos and data from David's cellar. Wine data lives in the private repo `private-sommelier-data`.
- Changes go through a branch and a pull request. Hosting is Firebase (`ai-cellar.web.app`); deploy only when David asks.

## Where things are

| Path | What |
|---|---|
| `src/App.tsx`, `src/components/` | The screens |
| `src/lib/ai.ts` | The one door to the model |
| `src/lib/sommelier.ts`, `taste.ts` | The AI sommelier and taste profile |
| `src/lib/scan.ts` | Reading bottles from label photos |
| `src/lib/windows.ts` | Drinking windows from rules of thumb |
| `src/lib/store.ts`, `firebase.ts` | Saving cellars, local or in Firebase |
| `firestore.rules`, `firebase.json` | Access rules and hosting |
