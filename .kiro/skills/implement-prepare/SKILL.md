---
name: implement-prepare
description: "Implement or change a command's prepare.ts (plus payload.ts, state.ts and event types) from the Slice GWT scenarios and the Event Model on prooph board. prepare.ts replays recorded events into a State that handle.ts uses to decide. Use when asked to implement/extend prepare.ts, or when GWTs change the information a command needs. Includes the safety protocol for adding properties to existing events and for raising Hot Spots."
---

# Implement `prepare.ts` from Slice GWTs

## Purpose

`commands/<command>/prepare.ts` reads recorded events from the event store and replays (folds) them into a `State`.
`handle.ts` then decides from that `State` alone. `prepare.ts` makes **no decisions** and emits **no events**.

- prepare = "what is true right now?" (read, fold)
- handle = "what do we do about it?" (validate, decide, emit events)

If the GWTs require information that `State` cannot express, extend `State` and `prepare.ts`. Do not push event reading into `handle.ts`.

## Hard rules

1. **Never add a property to an existing event** (one already in the event store or already defined in `events/*.ts`) without completing the "Safe property addition check" below. A brand-new event is exempt.
2. **If no clear answer can be found on the board, put a Hot Spot on prooph board and STOP.** Do not guess, do not continue implementing, do not "just make it optional".
3. **Never create files by hand.** Use the codegen CLI (`docs/cli.md`, `npx app list`). Only fill in files that were generated and are empty/skeletal.
4. **Always use `messageFactory()`** for commands/events (also in tests). Never build `{name, payload}` literals.
5. **Do not rewrite recorded history.** Live data exists in `data/`. Old events must stay replayable.
6. Do not touch `handle.ts` beyond what is required to compile, unless the user asks. State the follow-up needed instead. If the State shape changes, `handle.ts` must at least compile (`npx tsc --noEmit`).

## Workflow

### 1. Resolve the slice (read-only, scoped)

Follow the `prooph-board-navigation` skill. Given a slice deeplink:

- `get_chapter(workspace_id, chapter_id, slice_ids=[sliceId])`
- Read the slice `details` (GWT scenarios) and the elements in the slice (command, events, UI).
- Read the **command's `details`** (Rules section) and the **event `description`/`details`** (property definitions, "Update Day N" notes).

If the user gave no link, ask for it. Do not fetch the URL itself.

### 2. Inventory what exists in code

```bash
npx app list
```
Then read: `payload.ts`, `state.ts`, `prepare.ts`, `handle.ts`, `events/*.ts` of the command, plus the event types it reads from other commands (e.g. `../set-entry-rules/events/entry-rules-set.ts`).

Check `src/domain/<context>/events.ts` for projections that consume the same events (changing an event affects them).

### 3. Derive what `State` must contain

Walk every scenario:

- **Given** = events that must be readable. Each Given event type must be loaded by `prepare.ts`.
- **When** = the command payload. Defines which properties identify the stream/filter (e.g. `party`, `person`).
- **Then** = the decision `handle.ts` must make. Ask "which facts does handle need to produce exactly this?" Those facts are the State.

Also read the command's **Rules** in `details` on the board. Each rule that depends on history (already signed in, capacity reached, closed, ...) needs a State field.

Write a small table before coding:

| Scenario | Given events used | State fields needed |
|---|---|---|

Prefer **derived facts** over raw lists (`takenSlots: number`, `existingSlot`) when `handle` only needs the fact. Keep raw collections only if handle needs them.

### 4. Fill `payload.ts` and event files (if empty)

- `payload.ts` empty -> fill it from the command's YAML example in the board and the GWT `When` blocks.
- `events/<event>.ts` empty -> fill from the event's board description and GWT `Then` blocks.
- Use the existing style: `NamedEvent<'Context.EventName', {...}>`.

Only add what the board defines. Properties in GWT YAML that the board element does not define are a **discrepancy**, treat them via the check below.

### 5. Safe property addition check (existing events)

Applies whenever a GWT or rule needs a property that is **not yet** in an existing event's `events/*.ts`, or any change to an existing property.

Do all of these:

1. **Board definition**: open the event element (`get_element`) and every other placement of the same event (`search_elements` by name/type `event`). Compare description YAML + details across chapters/slices. Is the property defined there? Is it marked optional (`prop?:`)? Is there an "Update Day N" / migration note?
2. **All GWTs using the event**: search other slices' details for the event name. Do all Given/Then usages agree with the new property?
3. **Dependency graph**: `get_dependency_graph(element_id)` to see which commands/information/automations consume the event.
4. **Code consumers**: `grep` the event name (`AdventVibes.<Event>`) in `src/` for projections (`information/*/projection`), automations, other `prepare.ts`.
5. **Recorded data**: `grep`/inspect `data/persistent-streams.json` for existing events of that name. Existing events will lack the new property.
6. **Decide**:
   - Safe = property is defined on the board **and** is optional or has a documented default **and** all consumers tolerate absence. Then add it as **optional** (`prop?: T`), export a default constant, and apply the default in `prepare.ts` (`e.payload.prop ?? DEFAULT`). Add a unit test with a legacy event lacking the property.
   - Not clearly safe, contradicting definitions, required property on an already-recorded event, or board silent -> **Hot Spot + STOP** (step 6).

A new property that is **required** can never be added to an event that already exists in recorded data.

### 6. Hot Spot protocol (unclear -> stop)

When no clear answer exists:

1. Add a `hotspot` element on prooph board, in the slice of the affected command/event (`add_element` with `type: "hotspot"`; check the `guidelines` tool for lane rules). Name it short and concrete, e.g. `Is partySlot optional on Guest Signed In?`.
2. In its description state: the question, which event/property, what you found (links to the elements/slices via deeplinks), the options, and the risk (e.g. "events already recorded without this property").
3. Optionally add a slice comment (`add_slice_comment`, `is_task=true`) pointing to the Hot Spot.
4. **Stop.** Do not edit code for the unclear part. Report to the user: what is blocked, the Hot Spot deeplink, what was already done and is safe.

Work that is independent of the unclear part may stay, but say so explicitly.

### 7. Implement `prepare.ts`

Pattern (match the existing files):

```ts
export default async function prepare(cmd: Command<Payload>, services: ServiceRegistry): Promise<State> {
  const es = services.get<EventStore>(SERVICE_KEY_EVENT_STORE);

  const events = await es.load<EventA | EventB | EventC>(
    'advent_vibes_stream',
    { 'party': { evtProp: "payload", val: cmd.payload.party, op: MatchOperator.EQ } }
  );

  // fold in recorded order
  for await (const e of events) { ... }

  return state;
}
```

Guidelines:

- Load **all** event types the GWT Givens use, filtered by the identifying payload property. Extend the generic union accordingly.
- Replay in order. Later events override or undo earlier ones (sign-out removes a guest, rules change replaces capacity).
- When an undo event carries less information than the original (e.g. `GuestSignedOut` has only `person`), track per-entity state in a `Map` and derive aggregates **after** the loop. Do not decrement counters blindly.
- Apply defaults for optional/legacy properties (`?? DEFAULT`).
- Never trust that the filter excludes unrelated events of other entities; compare ids when the State is entity-specific (e.g. `e.payload.person === cmd.payload.person`).
- No side effects, no writes, no `contextModule.resolve` unless an information projection is explicitly the better source (see AGENTS.md section 4).
- Use `services.get<T>()`, not `services.resolve()`.
- Keep `state.ts` documented: one comment per non-obvious field (what null/undefined means).
- Relative imports as in the surrounding files.

### 8. Test with unit tests (required)

Colocate `prepare.test.ts` next to `prepare.ts`. Use vitest and the shared helper:

```ts
import {makeSeededEventStore} from '@lib/event-store/testing/event-store-seeder';
const {services} = await makeSeededEventStore(STREAM, [events...], SERVICE_KEY_EVENT_STORE);
const state = await prepare(cmd, services);
```

- In-memory store with `NoOpFilesystem`: no disk access, never touches `data/`.
- `beforeAll(() => initializeMessageFactory(fixedClock, counterUuidGenerator))`, then create events via `messageFactory().makeNamedEvent<...>()`.
- **One test per GWT scenario** (Given events seeded -> assert State). Name tests after the scenario titles.
- Extra tests: undo events (sign-out), identity (another person's events), **legacy events without new optional properties**, empty stream / party not started.
- Assert on State, not on handle's output. Testing `handle.ts` is a separate step.

### 9. Verify

```bash
npx tsc --noEmit
npx vitest run
```
Both must pass. If `handle.ts` no longer compiles because State changed, make the minimal compile fix or report it, as agreed with the user.

## Final report (keep short)

- State fields added/changed and which scenario needs each.
- Events/payloads filled or changed, and for each changed existing event: the result of the safe-addition check.
- Hot Spots raised (deeplinks), what is blocked.
- Test and `tsc` results; what was not verified (e.g. projections, live data).

## Anti-patterns

- Adding a required property to an existing event.
- Adding a property only because a GWT example shows it, without checking the event element on the board.
- Continuing after a Hot Spot was raised for the same question.
- Putting business decisions (capacity checks, rejections) in `prepare.ts`.
- Counting with `++/--` when undo events lack the original details.
- Hand-written event/command objects instead of `messageFactory()`.
- Tests that use `services.ts` stores or write to `data/`.
