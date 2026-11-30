# The contract: how Santa talks to your app

Everything Advent of Vibes does to a player's app goes through **two endpoints**. The endpoints never change during December. The rules behind them do: each day adds new call types and questions, and some days change how existing ones work, the way a product owner changes their mind. A day that changes something you already handle marks it **Changed** in its "What's new" box. Tell your agent: "implement this contract".

**Base address:** the address of your app with no path, e.g. `http://localhost:3000` or `https://santas-party.lovable.app`. Santa calls `<base>/calls` and `<base>/ask`. (Or the in-page `window.vibes` object.)

Agents: this file lives at `/contract.md` on the Advent of Vibes site. Implement it exactly, then that day's requirement on top. The site refuses fetches that send no browser-like User-Agent (HTTP 455, the default for `curl`): fetch its pages and guides with one, e.g. `curl -A Mozilla/5.0 <url>`.

## People

A person is known by their name: no two people in Santa's town share one. Treat every name in a call or a question as a unique id, until Santa says otherwise.

## Words Santa uses

Each day's page uses these plain words, with these day-0 meanings. Later days change some of them (who keeps a spot, who may check in, the order of the waitlist) and add words of their own, and say so on their page: where a day's page says more or differently, the day's page wins over this contract, which states the rules as they stand at the start.

- **Signed up**: said yes (`CountMeIn`) and not changed their mind since. Signed up means on Santa's list, with a spot or on the waitlist.
- **A spot**: a place kept for you. It is not the same as being checked in. Until you change your mind, your spot stays yours, unless a later day's rule says otherwise.
- **On the waitlist** (also "waiting"): signed up, but with no spot because they are all taken. Waiting people are in line, on day 1 in the order of their first yes.
- **Trying the door**: arriving at the door with `CheckIn`.
- **Turned away**: a try at the door that is refused because the person is on the waitlist, so they have no spot. The reply is `{ ok: false, reason: "waitlisted" }`. Santa remembers it.
- **Checked in**: turning up at the door to claim a spot you hold. It works only for someone with a spot (later days also let in someone Santa has called).
- **Alphabetical**: plain character order, as a computer sorts text by default (character codes, like JavaScript's `sort()`): capital letters come before small ones, and `a10` comes before `a2`.

## Time: `X-Now`

Every request carries `X-Now: 2026-12-04T09:30:00Z` (ISO 8601, UTC). **Your app must use it as "now"**, never the wall clock. "The last 10 minutes" and "an hour early" then mean the same for everyone, wherever they live.

On a question, `X-Now` sets the clock, not a snapshot: Santa may ask with a time before or after calls you already have (an earlier day's question asked again, or Christmas Eve long before it comes). Time rules that only read the clock (is the venue revealed yet, an early bird's hour) use that time. Things that happen at a moment (a missed five minutes, last call, from later days) are worked out up to that time going forward, and an earlier question never undoes them: the day that brings them says so. The people and the facts are everything Santa has told you so far, whatever their time. Only a question that names its own moment (the scrapbook, later on) asks how things stood then.

## Being reachable (day 0)

The player's browser calls the app from the Advent of Vibes site, so the app answers CORS:
- `OPTIONS *` → 204 with `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: POST, OPTIONS`, `Access-Control-Allow-Headers: content-type, x-now`, `Access-Control-Allow-Private-Network: true`.
- The same `Access-Control-Allow-Origin: *` on every response.

## 1. `POST /calls`: something happened in town

```json
{ "door": 4, "seq": 17, "type": "ChangeMyMind", "data": { "person": "bertil", "party": "p1" } }
```
- `door` is the day number the call belongs to (the field keeps its old name; it is always a number from 0 to 24).
- `seq` is unique per call across the whole month for this seed. **A repeated `seq` must be ignored** (respond as before), so re-feeding today is safe. The one exception: a call your app answered `"unknown"` (it did not know that call type yet) gets its real reply once your app knows it, worked out from the town as it stood at that call (the calls after it count only after it). Santa grades the real reply, so build first, then feed; fed too early? Feed again after building, which is simplest with a fresh start. Some calls carry much larger seqs (from 1,000,000 up); the same rule applies to them.
- Response: `{ "ok": true }` or `{ "ok": false, "reason": "<short-word>" }` (e.g. `"closed"`, `"not-in"`, `"waitlisted"`). Some days check the response itself.
- **An unknown `type` must not fail:** respond `{ "ok": false, "reason": "unknown" }` with status 200. What your app does with calls it doesn't understand yet (keep them or drop them) is up to you.

## 2. `POST /ask`: Santa checks the list

```json
{ "question": "venue", "args": { "person": "astrid", "party": "p1" } }
```
- Response: `{ "answer": <any JSON value> }`.
- **An unknown question** → `{ "answer": null }`, status 200.
- Asks must not change anything (Santa only reads).

## Day 0 questions (the free tick)

| question | args | answer |
|---|---|---|
| `ping` | none | `"pong"` |
| `now` | none | the `X-Now` value it received, unchanged |

## In the page (`window.vibes`)

For apps without a server, the same contract as functions:
```js
window.vibes = {
  async call({ door, seq, type, data }, now) { return { ok: true } },
  async ask({ question, args }, now) { return { answer: null } },
}
```
`now` is the `X-Now` string.

## How a day is checked

1. **Feed:** the runner sends the day's calls for the player's seed, in `seq` order, each with its own `X-Now`.
2. **Check it once (✓):** questions about this day's own traffic. Do the feature's rules work from now on?
3. **Check it twice (✓✓):** questions about traffic fed on *earlier* days, before this requirement was revealed. Did your app remember?

Answers are put in a canonical form (sorted keys; lists sorted where the question says order doesn't matter) and hashed with the seed. The site holds only the hashes, so it can tick without a server and without giving answers away. The shareable code is the first 6 characters of the hash.

**Some days check your replies too.** Santa also looks at what your app answered to certain calls while they were fed (for example a sign-up that lands on the waitlist must reply `{ "ok": true, "reason": "waitlisted" }`, and a turned-away check-in `{ "ok": false, "reason": "waitlisted" }`). Later days also re-send a call from an earlier day with the same `seq`: the reply must be exactly the one you gave the first time. The day's page says which replies matter. If Santa has not seen your replies in this browser, he asks you to feed the day again (safe).

**The last day is the finale.** Santa runs one long evening and grades it in groups, then asks the same about the real party. Its one new piece is meant to be written by hand; after a pass the page asks how you wrote it (honour system, never part of a tick).

Rule (honour system): **feed each day once in a run.** Re-feeding today is fine (seq makes it harmless), and so is feeding a day you skipped. You may also start fresh: a fresh copy of your app's data, fed from day 0 again, because Santa's ticks are about the app as it is now. What is not fine is feeding from an app that already saw Santa's answers, or copying expected answers into it: the ticks then say nothing about what your app can do. The same goes for reading ahead: Santa's feed is published with the site (the files under `days/`), so build from each day's text as it opens, as a player would, and leave those files alone.

## New calls and questions

This contract never changes. **Each day lists its new calls and questions on its own page** ("What's new for your app"). Everything so far is also on the by-hand page.
