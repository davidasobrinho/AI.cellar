# Wine cellar app

**Reads a wine label from a photo, keeps your cellar, and recommends from the wines you own and like.** In the app it's called Cave Sobri.

<img src="docs/cellar.png" alt="Three screens with sample wines: the cellar, the drinking timeline and dark mode">

*Sample wines.*

## The problem

Which bottle should I open tonight, and which am I about to leave too long? General wine advice doesn't know what's in my cellar or what I like.

## What AI does, and what code does

| AI (Gemini) | Code |
|---|---|
| Reads a bottle from photos of its labels | Keeps what you typed if AI reads something different |
| Suggests what to open, order or buy | Estimates when each bottle is good to drink |
| Looks up today's price, with its source | Adds up bottles and value |
| | Retries, switches model or stops when AI is slow or down |

## Result

- In use for my own cellar.
- AI calls failed often on a weak phone signal. Now every failure ends in a clear message, your photo and text are kept, and each case has a test.
- Not measured yet: how often the sommelier's advice is right.

## Next

An agent that suggests one buy a month within a budget, and explains why. I decide.

<details>
<summary>What works today</summary>

- Sign in with Google. Cellars are saved in Firebase and can be shared.
- Add, edit and remove bottles, in one or more cellars.
- A drinking window for each bottle, as a list and a timeline, and the bottles not to miss.
- Open a bottle and rate it from one to five stars, with a note.
- Cellar value and price stickers.
- Read one or several bottles from a photo.
- The sommelier: at home, at a restaurant or buying, with market prices.

</details>

## Run it

```bash
npm install
npm run dev
```

With no settings, the cellar stays in your browser with no sign-in, and Settings can add ten sample wines. AI features need Firebase: copy `.env.example` to `.env.local`. Tests: `npm test`.
