---
name: implement-resolve
description: "Implement or change a query's resolve.ts (plus query.ts and the Information type) that answers a query from an Information (read model) in the document store, from the Read Slice (Rules + Examples) on prooph board, and unit test it. Use when asked to implement/extend a resolve function ('implement the read slice <name>'), or when the Rules/Examples of a Read Slice change. Read Slices project no events themselves: the data is written by projection cases (see implement-projection-case)."
---

# Implement a query resolver (`query.ts`, `resolve.ts`, `<info>.ts`)

Examples below use a neutral domain: a `Task` information (one document per task) and a query "Which tasks are open for a project?". Substitute the names from your board.

## Purpose

A Read Slice answers: "Given query Q, what does Information I look like right now?"
`resolve.ts` is called by the application's `resolve(query)` via the generated `queries.ts` registry as `resolve(query, services)`.

- `query.ts` = type of the query payload (the filter parameters).
- `resolve.ts` = **async, read-only**. Reads documents from the document store (or another service) and returns the Information.
- `<info>.ts` = the Information type (the return type of `resolve`), plus collection/id helpers when this information owns documents.

resolve makes **no writes**, emits **no events**, creates **no messages**.

## Hard rules

1. **Never create files by hand and never run `npx app codegen` yourself.** Boilerplate is normally generated before implementation starts. Check what exists: `npx app list`, `information/<info>/`, and `queries.ts`. If `query.ts`, `resolve.ts`, the Information type file or the `queries.ts` registration is missing: **STOP**, point out what is missing and ask the user whether and how it should be generated. Whether an information is generated with or without a projection depends on the event model: some queries read documents projected for another information and need no projection of their own, others are served by their own projection. Do not guess, do not invoke codegen without explicit instruction. Never edit `queries.ts` by hand. Only fill in generated skeletons.
2. **Read only.** No `session`, no task factories, no `EventStore` writes. Use `services.get<T>(KEY)` (never `services.resolve`).
3. **Schema comes from the board.** Return type = the Information as defined on the board (Information element `details`/`description`, Slice Rules and Examples). If the board is silent or Rules, Examples and Information contradict each other, ask the user and stop. Do not guess the shape.
4. **Let the store filter, sort, count, limit.** Use `Filter` classes and `findDocs(collection, filter, skip?, limit?, orderBy?)` / `countDocs`. Do not load a collection and filter/sort/count in JS.
5. **Never read data that is not projected.** If the Rules need a fact that no document holds, that is a missing projection case/property: tell the user which projection must be added (`implement-projection-case`). Do not replay events in resolve.
6. **Never inline collection names.** Import the `*_COLLECTION` constant from the information that owns the documents (e.g. `TASK_COLLECTION` from `information/task/task.ts`). Reading another information's collection is fine, redefining its schema is not: import its document type (`Task`).
7. **Do not change projections, events or commands** while implementing a Read Slice. Out of scope: say what follow-up is needed.
8. **Use `messageFactory().makeQuery(name, payload, meta)` for queries** (in tests). Never build `{name, payload}` literals.
9. An unknown entity (e.g. a project that does not exist) is **an empty answer, not an error**, unless the Rules say otherwise. Throw only for rules that explicitly say "reject".

## Workflow

### 1. Resolve the slice (read-only, scoped)

Follow the `prooph-board-navigation` skill. From the slice deeplink:

- `get_chapter(workspace_id, chapter_id, slice_ids=[sliceId])`.
- Read the slice `details`: **Rules** and **Examples** table (or GWT scenarios, see `slice-rules-examples` / `slice-scenarios`). Every Example row is one test.
- Read the Information element in the slice (`description`, `details`, YAML example): what is returned (array of names? object? count?).
- Follow deeplinks in the Rules to referenced elements (e.g. the `Task` information) with `get_element`: this tells you which collection and which properties the filter uses.
- Other Read Slices on the same data (`search_elements(query=<name>, element_type=information)`) help to see shared documents and query parameters. Do not implement them.

If the slice says "No event projected in this step", the data already exists, no projection work is expected.

Write down: query parameters, source collection, filter expression in words, what is returned per document, what an empty answer looks like.

### 2. Inventory what exists in code

- `information/<info>/query.ts`, `resolve.ts`, `<info>.ts` (usually still stubs: `return {}` / `{}` type). If they do not exist, stop (hard rule 1).
- `queries.ts`: confirm the query is registered (`"<Context>.<Info>": {resolve}`). If not, stop (hard rule 1).
- The document type and collection of the source, typically in `information/<source-info>/<source-info>.ts` (`<SOURCE>_COLLECTION`, document type, id helper, union types for status values).
- Existing resolvers as style reference: look at `information/*/resolve.ts` in the project. Typical patterns:
  - store-backed: `findDocs` + a filter + `asyncIteratorToArray(asyncMap(cursor, ([id, doc]) => doc.<prop>))`
  - service-backed (clock, config) without a store
  - trivial constant
- Store API (read, do not guess): `lib/document-store/document-store.ts` (`getDoc`, `findDocs`, `findPartialDocs`, `findDocIds`, `countDocs`), filters in `lib/document-store/filter/*` (`EqFilter`, `AnyOfFilter(prop, [..])`, `AndFilter(a, b, ...)`, `OrFilter(a, b, ...)`, `NotFilter`, `GteFilter`, `ExistsFilter`, ...). Check the constructor of a filter before using it.
- Helpers: `@lib/helpers/async-iterator-to-array`, `@lib/helpers/async-map`.
- Service keys live in the context's `services.ts` (e.g. `SERVICE_KEY_DOCUMENT_STORE`).

### 3. Define `query.ts`

- Only parameters the Rules need. `readonly`. A scoped query has e.g. `project: string`; a query without parameters stays `{}` (keep the generated comment-only type).
- Keep parameter names identical to the payload property names used by events/documents so filters read naturally.
- Do not add optional parameters "for later".

### 4. Define the Information type in `<info>.ts`

- Take it from the board. Examples: list of titles -> `export type OpenTasks = string[];`, single record -> `readonly` object type.
- Replace the generated placeholder (`{} /* Define readonly type ... */`). Document non-obvious meaning in a short comment.
- This information is a **view**, not a stored collection: no collection constant unless this information owns documents written by its own projection cases.
- Keep object types `readonly`. Arrays follow the existing style (`string[]`).

### 5. Implement `resolve.ts`

```ts
export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<OpenTasks> {
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);

  // Open means: not done and not cancelled (see Rules)
  const cursor = await ds.findDocs<Task>(
    TASK_COLLECTION,
    new AndFilter(
      new EqFilter('project', query.payload.project),
      new AnyOfFilter('status', ['todo', 'inProgress'])
    )
  );

  return asyncIteratorToArray(asyncMap(cursor, ([id, task]) => task.title));
}
```

- Keep the **filter literal and close to the Rules sentence**. A comment quotes the rule in domain terms, not mechanics.
- Use the typed generic `findDocs<Task>` so the compiler checks property use. Use constants/union members rather than free strings when possible.
- Counting questions -> `countDocs`. Existence/single doc -> `getDoc`. Sorted/limited -> `orderBy` + `limit`. Only the ids -> `findDocIds`. Only some properties -> `findPartialDocs`.
- "Order does not matter" in the Rules means: do not sort, and tests must not rely on order (compare sorted, or `expect.arrayContaining` + length). If order **does** matter, sort in the store with `orderBy`.
- Check that the filter prop names exist on the document type (a typo in `'status'` silently returns nothing).
- No try/catch that swallows store errors. Let them propagate.

### 6. Test (required)

Colocate `resolve.test.ts` next to `resolve.ts` (vitest). Seed the document store directly with the documents the projection would have written, then call `resolve`. This keeps the Read Slice test independent of projection logic.

```ts
const ds = new InMemoryDocumentStore(new NoOpFilesystem());
await ds.addDoc(TASK_COLLECTION, taskId('p1', 't1'), {title: 'Write docs', project: 'p1', status: 'todo'});

const services: ServiceRegistry = {
  get: <T>(name: string) => {
    if (name === SERVICE_KEY_DOCUMENT_STORE) return ds as unknown as T;
    throw new Error(`Unknown service ${name}`);
  },
  set: () => {},
};
const query = messageFactory().makeQuery<Payload>('<Context>.OpenTasks', {project: 'p1'}, {});
expect(await resolve(query, services)).toEqual([...]);
```

- Do not use the `services.ts` singleton (it is backed by `data/*.json`). Use `InMemoryDocumentStore(new NoOpFilesystem())` and a stub `ServiceRegistry`.
- Build the query with `messageFactory().makeQuery` after `initializeMessageFactory(clock, uuidGen)` in `beforeEach`. Copy the clock / uuid-generator setup from an existing test in the project (e.g. `information/*/projection/*/projection.test.ts`).
- Check the real `addDoc` signature in `lib/document-store/in-memory-document-store.ts` / `document-store.ts` before seeding.

Cover at least:
- **One test per row of the Examples table** (same wording as the "Situation" column in the test name).
- Each value of the filtered property that must be included **and** each that must be excluded (e.g. every member of a status union).
- Isolation: documents of another entity (other project, tenant, ...) are not returned.
- Empty collection / unknown entity -> empty answer.
- Independence from properties the Rules call irrelevant.
- Order-insensitive assertions when the Rules say order does not matter.

Optional but recommended once per new query: an end-to-end test that wires the real projection cases (`InMemoryMultiModelStore`, `beginSession`, `pushTasks`, `commitSession`) and then resolves. Only if the user asks, because it couples the test to other slices.

### 7. Verify

```bash
npx tsc --noEmit
npx vitest run <information dir>
npx vitest run
```

Optional smoke test, **only after asking the user** (reads `data/`, harmless but live data):
```bash
npx app resolve <ContextName.QueryName> '<json-payload>'
```
Never run `npx app handle ...` for a Read Slice.

## Final report (keep short)

- Query payload and Information type (and what changed from the stub).
- Source collection and filter in one sentence, mapped to the Rules.
- Rules/Example rows covered by tests; anything the board left open (and what you asked).
- Missing projection data/properties found, if any (follow-up for `implement-projection-case`).
- `tsc` and test results; what was not verified (live data in `data/`, `npx app resolve` smoke test).

## Anti-patterns

- Hand-creating `query.ts`/`resolve.ts` or editing `queries.ts`.
- Running `npx app codegen` on your own initiative, or guessing with/without projection, when boilerplate is missing (stop and ask instead).
- Loading all documents and filtering/sorting/counting in JS instead of using filters, `orderBy`, `limit`, `countDocs`.
- Replaying events or reading the event store in resolve instead of reading the projected documents.
- Writing to the store, using session tasks or creating events/commands in resolve.
- Inlining collection names or id formats instead of constants/helpers.
- Redefining another information's document shape locally instead of importing it.
- Returning `{}` / leaving the stub type in place, or inventing a return shape the board does not define.
- Throwing for unknown entities/empty results when the Rules say the answer is empty.
- Adding query parameters, sorting or pagination that the Rules do not ask for.
- Tests that go through the `services.ts` singleton and write/read `data/`, that only test the happy path, or that assert order when order does not matter.
- Changing projections/events to make the Read Slice work without telling the user.
