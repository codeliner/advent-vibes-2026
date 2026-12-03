---
name: implement-handle
description: "Implement or change a command's handle.ts (the decision function) from the Slice GWT scenarios and the command Rules on prooph board, and unit test it. handle.ts validates the command against the prepared State and returns events or a rejection. Requires that prepare.ts was implemented and tested first (or is deliberately a no-op because the command payload alone is enough to decide). Use when asked to implement/extend handle.ts, or when GWT Then-blocks or command Rules change."
---

# Implement `handle.ts` from Slice GWTs

## Purpose

`commands/<command>/handle.ts` is a **pure, synchronous decision function**: `(command, state) -> {events, reason?}` or a thrown error.

- prepare = "what is true right now?" (read, fold) -> see skill `implement-prepare`
- handle = "what do we do about it?" (validate, decide, emit events)

`handle.ts` never reads the event store, never calls services, never awaits. Everything it needs comes from `cmd.payload`, `cmd.meta` and `State`.

## Prerequisite gate (check first, before writing any code)

`prepare.ts` must be done before `handle.ts`. Verify one of:

1. **prepare.ts is implemented and tested**
   - `prepare.ts` is not the generated skeleton.
   - `prepare.test.ts` exists next to it, covers the GWT Givens, and passes (`npx vitest run <command dir>`).
   - Every fact `handle` needs for the GWT Then-blocks and the command Rules is a field in `state.ts`.
2. **prepare.ts is deliberately a no-op.** This is fine, and in fact the rule, when every decision can be made from the **command payload alone** (no GWT Given event influences the outcome, no Rule depends on history or other system state). In that case:
   - `prepare.ts` stays the minimal generated version (returns an empty/trivial State), `state.ts` stays empty/trivial.
   - No `prepare.test.ts` is needed. State in your report that the no-op was verified against the GWTs: list the scenarios and show that none depends on a Given event.
   - If a Given event DOES change the outcome, this is not a no-op case, go to 3.
3. **Otherwise: STOP.** Do not implement `handle.ts` against a State that does not exist yet. Tell the user that `implement-prepare` has to run first, and name the missing State facts.

Never "fix" a missing State fact by reading the event store from `handle.ts`, and never silently change `prepare.ts`/`state.ts` from this skill. If a gap is found, report it and hand back to `implement-prepare`.

## Hard rules

1. **Always use `messageFactory()`** to create events, always pass `cmd.meta` as the last argument so message metadata flows through the chain. Never write `{name, payload}` literals.
2. **No new event properties from here.** If a Then-block needs a property that the event type in `events/*.ts` does not have, that is an event change -> `implement-prepare` "Safe property addition check" (and Hot Spot + STOP if unclear). Do not edit around it.
3. **Do not copy timestamps into the payload.** Time of the event is the `createdAt` meta timestamp that `messageFactory()` sets. A GWT `at:`/`createdAt:` example prop is NOT a payload property unless the board event element defines it (check; ask if unsure).
4. **No side effects, no I/O, no randomness, no `Date.now()`.** Time comes from message meta (`cmd.meta.createdAt`) only.
5. **Never create files by hand.** The generated skeleton exists (`npx app list`, `docs/cli.md`). If it does not, generate it first. Only fill in `handle.ts` and add `handle.test.ts`.
6. **Do not change `prepare.ts`, `state.ts`, `payload.ts`** unless the user asks. Report needed changes instead.
7. **If the board gives no clear answer, put a Hot Spot on prooph board and STOP** (protocol in `implement-prepare` step 6). Do not guess a rule.

## Workflow

### 1. Resolve the slice (read-only, scoped)

Follow `prooph-board-navigation`. Given a slice deeplink:

- `get_chapter(workspace_id, chapter_id, slice_ids=[sliceId])`
- Read the slice `details` (GWTs), the **command element `details` (Rules)**, and the event elements (`description`/`details`).

If no link was given, ask. Do not fetch the URL.

### 2. Inventory what exists in code

Read: `payload.ts`, `state.ts`, `prepare.ts`, `prepare.test.ts` (if any), `handle.ts`, `events/*.ts` of the command. Look at a sibling `handle.ts` (e.g. `set-entry-rules`, `change-my-mind`) for the house style. Run the prerequisite gate now.

### 3. Build the decision table before coding

For every scenario and every bullet in the command's Rules:

| Scenario / Rule | State + payload (input) | Outcome: events / reason / thrown error |
|---|---|---|

Check that:

- Each GWT **Then** event is produced with exactly the Then payload (modulo `createdAt` meta).
- Each Rule is covered by a branch, even if no GWT exists for it. Rules without a GWT still get implemented and tested, but list them in the report as "Rule without scenario" so the user can add a GWT.
- Outcomes that are **not** defined by GWT or Rules (e.g. behaviour after a deadline) are NOT invented. List them as open points, raise a Hot Spot if they block correctness.

### 4. Choose the outcome style

Follow what the existing handlers and the board Rules do:

| Board Rule says | handle.ts does |
|---|---|
| `{ok: false, reason: "x"}` / precondition violated | `throw new Error('x')` (use the board's reason string verbatim, kebab-case) |
| `{ok: true}` with events | `return {events: [...]}` |
| `{ok: true, reason: "x"}` with events (e.g. waitlisted) | `return {reason: 'x', events: [...]}` |
| `{ok: true, reason: "x"}` and nothing to do (e.g. already) | `return {reason: 'x', events: []}` |
| Nothing to do, no reason | `return {events: []}` |

Return type is `ReturnType<HandleFn>` (`{events: Event[], reason?: string}`). Validate all inputs **before** creating any event. Reject first, decide second, build events last.

### 5. Implement

Pattern:

```ts
export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {
  // 1. reject (throw) on violated preconditions
  if (!state.party) {
    throw new Error('party-not-started');
  }

  // 2. no-op / idempotent outcomes
  if (state.existingSlot !== undefined) {
    return {reason: 'already', events: []};
  }

  // 3. decide
  const partySlot = ...;

  // 4. emit
  return {
    events: [
      messageFactory().makeNamedEvent<GuestSignedIn>(
        "AdventVibes.GuestSignedIn",
        {party: cmd.payload.party, person: cmd.payload.person, partySlot},
        cmd.meta
      )
    ]
  };
}
```

Guidelines:

- Use identifiers from `State` when the state is the source of truth (`state.party`), from `cmd.payload` otherwise. Be consistent with sibling handlers.
- Use `PartySlot`-style union types/constants exported by the event files, not string literals scattered around.
- One comment per decision branch saying **why** (domain meaning), not what.
- Keep it flat: early returns/throws, no nested if-pyramids.
- No business decisions that belong in State derivation (e.g. counting events). If handle needs a loop over history, the State is wrong -> back to `implement-prepare`.
- Legacy/optional properties are normalised in `prepare.ts`; handle sees clean State.

### 6. Test (required): `handle.test.ts`

Colocate `handle.test.ts` next to `handle.ts`. Vitest. Handle is pure, so call it directly with a hand-built `State`; no event store needed.

```ts
beforeAll(() => initializeMessageFactory(new FixedClock(), new CounterUuidGenerator()));

const cmd = messageFactory().makeCommand<Payload>('AdventVibes.CountMeIn', {party: 'p1', person: 'astrid'}, {});
const state: State = {...};
const result = handle(cmd, state);
```

- **One test per GWT scenario**, named after the scenario title. Build the State a correct `prepare` would produce from the Givens. Assert `result.events` (name + payload) and `result.reason`.
- **One test per Rule** that has no scenario (rejection via `expect(() => handle(...)).toThrow('reason')`, no-op outcomes with `events: []`).
- Boundary tests: last free seat, exactly-at-limit, each existing-state variant (`it.each`).
- Assert event name via `NamedEvent` name string and `payload` with `toEqual`. Assert `cmd.meta` propagation if the meta is non-empty.
- Optional but recommended when prepare exists: one **integration test** that seeds events with `makeSeededEventStore`, runs `prepare` then `handle`, to prove State shape and decision fit together. Never write to `data/`.

Do not re-test prepare's folding in `handle.test.ts`.

### 7. Verify

```bash
npx tsc --noEmit
npx vitest run <command dir>
npx vitest run
```

All must pass. Optionally smoke-test against the filesystem DB only with the user's consent (it writes to `data/`):

```bash
npx app handle <ContextName.CommandName> '<json-payload>'
```

## Final report (keep short)

- Prerequisite gate result: prepare tested / deliberately no-op (with reason).
- Decision table summary: scenario/rule -> outcome.
- Rules implemented without a GWT; behaviour left undefined (open points); Hot Spots raised (deeplinks).
- Tests and `tsc` results; what was not verified (projections, live data, dispatcher mapping of `reason` to `ok`).

## Anti-patterns

- Implementing handle before prepare is done/tested (or before verifying it can be a no-op).
- Reading the event store, calling services or `contextModule.resolve` from handle.
- Hand-written event objects instead of `messageFactory()`; forgetting `cmd.meta`.
- Adding an `at`/timestamp payload prop that the board does not define instead of using `createdAt` meta.
- Inventing behaviour for cases neither GWTs nor Rules define (e.g. deadlines).
- Returning `{events: []}` silently where the Rules define a reason, or throwing where the Rules define `ok: true`.
- Counting/looping over history in handle (belongs in State).
- Tests that only cover the happy path, or that re-test prepare.
- Editing `prepare.ts`/`state.ts` from this skill to make handle easier.
