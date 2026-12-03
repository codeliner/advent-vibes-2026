---
name: implement-projection-case
description: "Implement or change a projection case (information/<info>/projection/<event>/ with apply.ts, prepare.ts, state.ts) that updates an Information (read model) in the document store when an event occurs, from the Information element and Read Slices on prooph board, and unit test it. Use when asked to implement/extend a projection case ('project event X into information Y'), or when the Information schema or the Read Slices that query it change. prepare.ts is only needed if the event alone is not enough to update the information."
---

# Implement a projection case (`apply.ts`, `prepare.ts`, `state.ts`)

## Purpose

A projection case answers: "When event E happens, how does information I change?"
It lives in `information/<info>/projection/<event>/` and is registered in `events.ts` (generated, do not edit by hand).

- `apply.ts` = **pure, synchronous**. `(event, state) -> SessionTask[]`. Decides which document changes follow. No I/O.
- `prepare.ts` = **async, read-only**. `(event, services) -> State`. Loads what `apply` needs beyond the event.
- `state.ts` = type of what `prepare` returns.

Same concept as command handling: prepare = gather facts, apply = decide. **In most cases `prepare.ts` stays a no-op** (`return {}`) because the event payload plus event metadata (`event.createdAt`, `event.meta`) is enough. Only use prepare when the event cannot tell you enough (see "When is prepare needed").

## Hard rules

1. **Never create files by hand.** Generate with the codegen CLI, then fill in. `docs/cli.md` may be empty, use `npx app codegen --help`. Missing case:
   ```bash
   npx app codegen prjcase <Context> <Information> <Event>
   # e.g. npx app codegen prjcase TaskManagement TodoList TodoMarkedAsDone
   ```
   Check first what exists: `npx app list` and the `information/*/projection/*` folders. Never edit `events.ts` manually.
2. **`apply.ts` has no side effects**: no store access, no `Date.now()`, no randomness. Return `SessionTask[]` built with the factories from `@lib/multi-model-store/task-factories`. Time comes from `event.createdAt`.
3. **`prepare.ts` only reads.** Never writes, never returns tasks. Use `services.get<T>(KEY)` (not `services.resolve`).
4. **Schema comes from the Information element on the board.** Do not add/rename Information properties that the board does not define. If the board is silent or contradicts the Read Slices, ask the user (or raise a Hot Spot as in `implement-prepare` step 6) and stop.
5. **Do not modify events.** If the projection needs a property that the event does not have, that is an event change -> `implement-prepare` "Safe property addition check". Prefer deriving from event metadata or prepare first.
6. **Idempotent and replayable.** Projections can be re-run (rebuild, inline retry). Prefer `upsertDocument` over `insertDocument` when the document may already exist, `deleteDocument` is naturally idempotent. Same inputs must give the same tasks.
7. **Stay in your lane.** One case = one (information, event) pair. Do not implement other events' cases "while you're at it". Behaviour that belongs to another slice (e.g. "Updated Guest List" when capacity changes) -> `return []` with a comment naming the slice.
8. Never use `messageFactory()` inside apply/prepare (projections do not emit messages). Use it in tests to build events.

## Workflow

### 1. Resolve the Information and its Read Slices (read-only, scoped)

Follow `prooph-board-navigation`. From the Information element deeplink:

- `get_element` on the Information: `description` (YAML example, rules prose) and `details` (schema).
- `get_dependency_graph(element_id)`: sources = events feeding it, targets = UI that reads it.
- `get_chapter(..., slice_ids=[...])` for the slice it sits in **and every Read Slice that queries the same information** (search by name: `search_elements(query=<name>, element_type=information)`). Different Read Slices show different filters/views of the same information (e.g. `partySlot: waiting` -> waitlist, `checkedIn: true` -> checked-in list). They explain **why** each property exists and what queries the document layout must support.
- Read the event element (`description` / `details`) for what it carries.
- Read other slices that use the same event for compatible semantics.

Write down in your own words: what is one document, what identifies it, which properties are derived from which event property.

### 2. Inventory what exists in code

- `information/<info>/<info>.ts` (types, collection name constants, id helpers). If the Information type is only a stub, fill it from the board (step 4).
- Existing projections for the same information and for the same event: `information/*/projection/*/apply.ts`. Match their style (collection constants, id helper like `whoIsInId`, factories used).
- Event type(s): `commands/*/events/*.ts`.
- `events.ts`: confirm the case is registered (`information: "Context.Info"`, `inline`, `prepare`, `exec`).
- Document store/session API (read, do not guess):
  - `lib/multi-model-store/task-factories.ts`: `insertDocument`, `upsertDocument`, `updateDocument` (partial), `replaceDocument`, `deleteDocument`, `updateManyDocuments(filter)`, `deleteManyDocuments(filter)`.
  - `lib/multi-model-store/session.ts`: task types and execution order on commit (inserts, upserts, updates, updateMany, replaces, deletes, deleteMany; appends first). **Order within one kind is preserved, across kinds it is fixed**, so do not rely on "insert then update" interleaving.
  - `lib/document-store/document-store.ts` + `lib/document-store/filter/*` for `findDocs`/filters (needed in prepare or resolve).
    `findDocs(collection, filter, skip?, limit?, orderBy?)` sorts and limits **in the store**: `orderBy = [{prop: 'firstYesAt', sort: 'asc'}]`. `countDocs(collection, filter)` counts without loading.

### 3. Choose the storage design

- **One document per entity** (e.g. one `Guest` per party+person) when read slices filter/count by property. Do not store one big array that every apply must read-modify-write.
- Define in `<info>.ts`: `export const <INFO>_COLLECTION = '...'` and an id helper `<info>Id(...)`. Never inline collection names or id formats in apply files.
- Pick the task type per case:

| Situation | Task |
|---|---|
| Document must not exist yet (e.g. PartyStarted) | `insertDocument` |
| Document may exist or replay-safe is wanted | `upsertDocument` |
| Change some properties of an existing document, event has the new values | `updateDocument` (partial) |
| New value depends on old value (counter, merge) | prepare loads the doc, apply uses `replaceDocument` / `updateDocument` |
| Entity disappears | `deleteDocument` |
| Many documents by filter | `updateManyDocuments` / `deleteManyDocuments` |

Note: `updateDocument` on a missing document throws and rolls back the whole commit. Use upsert when the document might not exist.

### 4. Fill `<info>.ts` types (if stub)

Take the schema from the Information `details` and the YAML example. Properties shown in the example but missing in the schema (e.g. `checkedIn` in the example, absent in the TS type) are a **discrepancy**: ask the user which is right before adding. Keep types `readonly`. Document non-obvious fields (what the timestamp means, what a status value implies).

### 5. Decide: is `prepare.ts` needed?

**No prepare (default).** All facts for the tasks are in `event.payload`, `event.createdAt`, `event.meta`:
- insert/delete by id, partial update with values from the event, derived values like `firstYesAt = event.createdAt`.
- Leave generated `prepare.ts` as is (`return {}`) and `state.ts` empty.

**Prepare needed** when apply must know something the event does not carry:
- The currently stored document (read-modify-write: counters, "keep original firstYesAt", merge).
- Facts from other information/documents (e.g. party capacity to compute a slot).
- Facts only derivable from event history (e.g. everyone who signed in before the rules existed). Load with `EventStore.load` filtered by the identifying payload property, fold into State. Check whether an Information already holds the facts before replaying events.

If prepare is needed:
- Use `services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE)` (`getDoc`, `findDocs`) or `services.get<EventStore>(SERVICE_KEY_EVENT_STORE)`.
- **Let the store filter, sort and limit.** For "the first/oldest/latest X" use `findDocs(..., filter, 0, 1, [{prop, sort}])`, for "how many" use `countDocs`. Do not iterate all documents and compare/sort in JS.
- Return **derived facts**, not raw dumps. State is `readonly`, each non-obvious field documented (what empty/undefined means).
- Return early with an empty state when the event is not relevant for this case (e.g. a branch apply ignores), so no needless reads happen.
- No decisions about the information here beyond gathering and folding facts.

### 6. Implement `apply.ts`

```ts
export default function apply(event: EntryRulesSet, state: State): SessionTask[] {
  // 1. branches that belong to other slices / are not relevant -> []
  if (event.payload.oldCapacity !== undefined) {
    return [];
  }

  // 2. derive values (pure)
  // 3. return tasks
  return [
    upsertDocument<Guest>(GUEST_COLLECTION, guestId(party, person), {...})
  ];
}
```

- Use the typed document generic (`upsertDocument<Guest>(...)`) so the compiler checks the schema.
- Comments explain domain meaning ("abandoned: signed in, then changed their mind, firstYesAt must survive"), not mechanics.
- If order matters (e.g. who gets slots first), make it explicit in apply (sort by a defined key) instead of trusting the order of State.
- Returning `[]` is a valid outcome.

### 7. Test (required)

Colocate a test next to the case (`projection.test.ts` or `apply.test.ts`, vitest). Test **the whole case**: seed -> prepare -> apply -> assert tasks. For pure no-prepare cases, call `apply(event, {})` directly.

Helpers:
- `makeSeededEventStore(stream, events, SERVICE_KEY_EVENT_STORE)` from `@lib/event-store/testing/event-store-seeder` for event-store reads (in-memory, `NoOpFilesystem`, never touches `data/`).
- If prepare reads the document store, build `new InMemoryDocumentStore(new NoOpFilesystem())`, seed with `addDoc`, and pass a stub `ServiceRegistry` (`get` returns it for `SERVICE_KEY_DOCUMENT_STORE`). Do not use the `services.ts` singleton (it is backed by `data/*.json`).
- Build events only via `messageFactory()` after `initializeMessageFactory(clock, uuidGen)`. Use a **ticking clock** if ordering by `createdAt` matters, re-initialise it in `beforeEach` so values are stable. Assert against the created events' `createdAt`, not hard-coded strings.
- Assert tasks with the type guards from `@lib/multi-model-store/session` (`isUpsertDocumentTask`, ...) and check `collectionName`, `docId`, `doc`.

Cover at least:
- One test per scenario/example on the board for this Information + event (every Read Slice relevant to the property you set).
- Each branch of apply (including `[]` branches).
- Boundaries (capacity exactly reached, zero guests, empty history).
- Identity/isolation: events of another party/entity do not leak in.
- Replay: same input -> equal tasks.
- Undo/comeback events if the history contains them (sign-out then sign-in).
- If apply writes to the **commit** (optional but recommended for a new collection): one integration test with `InMemoryMultiModelStore(new InMemoryEventStore(new NoOpFilesystem()), new InMemoryDocumentStore(new NoOpFilesystem()))`, `beginSession`, `pushTasks`, `commitSession`, then `getDoc`. This proves tasks are accepted by the store (e.g. no update on a missing document).

### 8. Verify

```bash
npx tsc --noEmit
npx vitest run <case dir>
npx vitest run
```

Do not run `npx app handle ...` as a smoke test unless the user agrees: it writes to `data/`.

## Final report (keep short)

- Information/documents: collection, id, schema changes (and any discrepancy asked about).
- For the case: prepare needed? Why / why not. Task type chosen and why.
- Branches deliberately left to other slices (name them).
- Test and `tsc` results; what was not verified (live data in `data/`, other cases' interplay, runtime wiring via `events.ts`).

## Anti-patterns

- Loading all matching documents in prepare to find the min/max/first/count by hand instead of `orderBy` + `limit` / `countDocs`.
- Hand-creating projection files or editing `events.ts`.
- Reading stores or calling `Date.now()` in `apply.ts`.
- Writing in `prepare.ts` or returning tasks from it.
- Implementing `prepare.ts` "just in case" when the event carries everything.
- Replaying the whole event history in prepare when a stored document/information already has the fact.
- One big array document updated by read-modify-write when read slices filter by property.
- `insertDocument` where the document may exist (breaks replay), `updateDocument` where it may not exist (rolls back the commit).
- Inlining collection names / id formats instead of constants and id helpers.
- Adding Information properties the board does not define, or ignoring a discrepancy between YAML example and schema.
- Implementing behaviour that belongs to another slice (changed capacity, check-in) in this case.
- Tests that only check the happy path, or that use the `services.ts` singleton and write to `data/`.
