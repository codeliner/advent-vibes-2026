import {describe, it, expect, beforeAll, beforeEach} from 'vitest';
import {makeSeededEventStore} from '@lib/event-store/testing/event-store-seeder';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {SERVICE_KEY_EVENT_STORE} from '../../../../services';
import {PartyStarted} from '../../../../commands/start-party/events/party-started';
import {EntryRulesSet} from '../../../../commands/set-entry-rules/events/entry-rules-set';
import {GuestSignedIn} from '../../../../commands/count-me-in/events/guest-signed-in';
import {GuestSignedOut} from '../../../../commands/change-my-mind/events/guest-signed-out';
import {Event} from '@lib/types/message';
import {SessionTask, isUpsertDocumentTask, UpsertDocumentTask} from '@lib/multi-model-store/session';
import {Guest, GUEST_COLLECTION} from '../../../guest/guest';
import {InMemoryDocumentStore} from '@lib/document-store/in-memory-document-store';
import {NoOpFilesystem} from '@lib/filesystem/no-op-file-system';
import {InMemoryEventStore} from '@lib/event-store/in-memory-event-store';
import {InMemoryMultiModelStore} from '@lib/multi-model-store/in-memory-multi-model-store';
import {ServiceRegistry} from '@lib/types/service-registry';
import {isUpdateDocumentTask, UpdateDocumentTask} from '@lib/multi-model-store/session';
import {SERVICE_KEY_DOCUMENT_STORE} from '../../../../services';
import {guestId, PartySlot} from '../../../guest/guest';
import prepare from './prepare';
import apply from './apply';

const STREAM = 'advent_vibes_stream';

/** Every call advances the clock by one minute, so events get distinct, ordered createdAt values */
class TickingClock implements SystemClock {
  private tick = 0;
  now(): Date { return new Date(Date.UTC(2026, 11, 1, 18, this.tick++, 0)); }
}

let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => {
  initializeMessageFactory(new TickingClock(), new CounterUuidGenerator());
});

// Clock restarts for every test so expected firstYesAt values are stable
beforeEach(() => {
  initializeMessageFactory(new TickingClock(), new CounterUuidGenerator());
});

const partyStarted = () => messageFactory().makeNamedEvent<PartyStarted>(
  'AdventVibes.PartyStarted', {party: 'p1', name: "Santa's Christmas Eve Party"}, {}
);
const signedIn = (person: string, party = 'p1') => messageFactory().makeNamedEvent<GuestSignedIn>(
  'AdventVibes.GuestSignedIn', {party, person}, {}
);
const signedOut = (person: string, party = 'p1') => messageFactory().makeNamedEvent<GuestSignedOut>(
  'AdventVibes.GuestSignedOut', {party, person}, {}
);
const entryRulesSet = (newCapacity: number, oldCapacity?: number) => messageFactory().makeNamedEvent<EntryRulesSet>(
  'AdventVibes.EntryRulesSet',
  {party: 'p1', oldCapacity, newCapacity, closesAt: '2026-12-24T20:00:00Z'},
  {}
);

/** Runs the projection case: prepare reads the store, apply returns the tasks */
async function project(history: Event[], rulesSet: EntryRulesSet): Promise<SessionTask[]> {
  const {services} = await makeSeededEventStore(STREAM, history, SERVICE_KEY_EVENT_STORE);
  const state = await prepare(rulesSet, services);
  return apply(rulesSet, state);
}

function guestDocs(tasks: SessionTask[]): Array<{docId: string; doc: Guest}> {
  return tasks.map(t => {
    expect(isUpsertDocumentTask(t)).toBe(true);
    const task = t as UpsertDocumentTask;
    expect(task.collectionName).toBe(GUEST_COLLECTION);
    return {docId: task.docId, doc: task.doc as Guest};
  });
}

describe('Guest List <- Entry Rules Set (first time)', () => {
  it('everyone gets a slot if capacity is sufficient', async () => {
    const history = [partyStarted(), signedIn('astrid'), signedIn('bernd')];
    const rules = entryRulesSet(3);

    const docs = guestDocs(await project(history, rules));

    expect(docs).toHaveLength(2);
    expect(docs[0]).toEqual({
      docId: 'p1-astrid',
      doc: {name: 'astrid', party: 'p1', firstYesAt: history[1].createdAt, partySlot: 'taken', checkedIn: false},
    });
    expect(docs[1]).toEqual({
      docId: 'p1-bernd',
      doc: {name: 'bernd', party: 'p1', firstYesAt: history[2].createdAt, partySlot: 'taken', checkedIn: false},
    });
  });

  it('first signed in get the slots, the rest is waiting', async () => {
    const history = [partyStarted(), signedIn('astrid'), signedIn('bernd'), signedIn('paul')];

    const docs = guestDocs(await project(history, entryRulesSet(2)));

    expect(docs.map(d => [d.doc.name, d.doc.partySlot])).toEqual([
      ['astrid', 'taken'],
      ['bernd', 'taken'],
      ['paul', 'waiting'],
    ]);
  });

  it('orders by sign-in time, not by recording order of the store', async () => {
    const first = signedIn('astrid');
    const second = signedIn('bernd');
    // stored in reverse order
    const history = [partyStarted(), second, first];

    const docs = guestDocs(await project(history, entryRulesSet(1)));

    expect(docs.map(d => [d.doc.name, d.doc.partySlot])).toEqual([
      ['astrid', 'taken'],
      ['bernd', 'waiting'],
    ]);
  });

  it('creates an empty list if nobody signed in yet', async () => {
    expect(await project([partyStarted()], entryRulesSet(2))).toEqual([]);
  });

  it('marks a guest who changed their mind as abandoned and keeps firstYesAt', async () => {
    const astridIn = signedIn('astrid');
    const history = [partyStarted(), astridIn, signedIn('bernd'), signedOut('astrid')];

    const docs = guestDocs(await project(history, entryRulesSet(1)));

    const astrid = docs.find(d => d.doc.name === 'astrid')!.doc;
    expect(astrid.partySlot).toBe('abandoned');
    expect(astrid.firstYesAt).toBe(astridIn.createdAt);
    // abandoned guests do not occupy a slot
    expect(docs.find(d => d.doc.name === 'bernd')!.doc.partySlot).toBe('taken');
  });

  it('keeps the first sign-in as firstYesAt and the original position when a guest came back', async () => {
    const astridIn = signedIn('astrid');
    const history = [
      partyStarted(), astridIn, signedIn('bernd'),
      signedOut('astrid'), signedIn('astrid'),
    ];

    const docs = guestDocs(await project(history, entryRulesSet(1)));

    expect(docs.map(d => [d.doc.name, d.doc.partySlot])).toEqual([
      ['astrid', 'taken'],
      ['bernd', 'waiting'],
    ]);
    expect(docs[0].doc.firstYesAt).toBe(astridIn.createdAt);
  });

  it('ignores sign-ins of other parties', async () => {
    const history = [partyStarted(), signedIn('astrid'), signedIn('mallory', 'p2')];

    const docs = guestDocs(await project(history, entryRulesSet(5)));

    expect(docs.map(d => d.doc.name)).toEqual(['astrid']);
  });

  it('is replayable: same history produces the same upserts', async () => {
    const history = [partyStarted(), signedIn('astrid'), signedIn('bernd')];
    const rules = entryRulesSet(1);

    expect(await project(history, rules)).toEqual(await project(history, rules));
  });
});

describe('Guest List <- Entry Rules Set (changed rules)', () => {
  const at = (n: number) => `2026-11-30T18:0${n}:00.000Z`;
  const g = (name: string, partySlot: PartySlot, n: number, checkedIn = false, party = 'p1'): Guest =>
    ({name, party, firstYesAt: at(n), partySlot, checkedIn});

  async function seed(guests: Guest[]): Promise<InMemoryDocumentStore> {
    const ds = new InMemoryDocumentStore(new NoOpFilesystem());
    await ds.addCollection(GUEST_COLLECTION);
    for (const guest of guests) {
      await ds.addDoc(GUEST_COLLECTION, guestId(guest.party, guest.name), guest);
    }
    return ds;
  }

  const servicesFor = (ds: InMemoryDocumentStore): ServiceRegistry => ({
    get: <T>(name: string) => {
      if (name === SERVICE_KEY_DOCUMENT_STORE) return ds as unknown as T;
      throw new Error(`Unknown service ${name}`);
    },
    set: () => {},
  });

  async function change(ds: InMemoryDocumentStore, oldC: number, newC: number): Promise<SessionTask[]> {
    const event = entryRulesSet(newC, oldC);
    return apply(event, await prepare(event, servicesFor(ds)));
  }

  /** [person, partySlot] of every update, in task order */
  const slots = (tasks: SessionTask[]) => tasks.map(t => {
    expect(isUpdateDocumentTask(t)).toBe(true);
    const task = t as UpdateDocumentTask;
    expect(task.collectionName).toBe(GUEST_COLLECTION);
    // only partySlot is written: firstYesAt never changes
    expect(Object.keys(task.doc)).toEqual(['partySlot']);
    return [task.docId, (task.doc as Partial<Guest>).partySlot];
  });

  it('reduced 3 -> 2: latest guest moves to waiting', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2), g('c', 'taken', 3)]);
    expect(slots(await change(ds, 3, 2))).toEqual([['p1-c', 'waiting']]);
  });

  it('reduced 3 -> 1 with 2 already waiting: c and b move to waiting, latest first', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2), g('c', 'taken', 3), g('d', 'waiting', 4), g('e', 'waiting', 5)]);
    expect(slots(await change(ds, 3, 1))).toEqual([['p1-c', 'waiting'], ['p1-b', 'waiting']]);
  });

  it('reduced but still enough room (30 -> 20 with 2 taken): no change', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2)]);
    expect(await change(ds, 30, 20)).toEqual([]);
  });

  it('increased 2 -> 4 with 3 waiting: 2 oldest waiting get a slot, 1 stays waiting', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2), g('d', 'waiting', 5), g('c', 'waiting', 3), g('e', 'waiting', 6)]);
    expect(slots(await change(ds, 2, 4))).toEqual([['p1-c', 'taken'], ['p1-d', 'taken']]);
  });

  it('increased 2 -> 10 with 1 waiting: waiting guest taken', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2), g('c', 'waiting', 3)]);
    expect(slots(await change(ds, 2, 10))).toEqual([['p1-c', 'taken']]);
  });

  it('guest moved to waiting by a reduction is promoted before later sign-ins when capacity grows', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2), g('c', 'waiting', 3), g('d', 'waiting', 4)]);
    expect(slots(await change(ds, 2, 3))).toEqual([['p1-c', 'taken']]);
  });

  it('3 -> 2 -> 3: everyone is taken again', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2), g('c', 'taken', 3)]);
    const store = new InMemoryMultiModelStore(new InMemoryEventStore(new NoOpFilesystem()), ds);

    for (const [oldC, newC] of [[3, 2], [2, 3]]) {
      const session = store.beginSession();
      session.pushTasks(await change(ds, oldC, newC));
      await store.commitSession(session);
    }

    for (const name of ['a', 'b', 'c']) {
      expect((await ds.getDoc<Guest>(GUEST_COLLECTION, `p1-${name}`))?.partySlot).toBe('taken');
    }
  });

  it('abandoned guests are untouched and not counted (2 -> 1)', async () => {
    const ds = await seed([g('a', 'taken', 1), g('x', 'abandoned', 2), g('b', 'taken', 3)]);
    expect(slots(await change(ds, 2, 1))).toEqual([['p1-b', 'waiting']]);
  });

  it('abandoned guests do not get a slot when capacity grows', async () => {
    const ds = await seed([g('a', 'taken', 1), g('x', 'abandoned', 2)]);
    expect(await change(ds, 1, 5)).toEqual([]);
  });

  it('checked-in guest keeps the slot, even if taken exceeds capacity (2 -> 1)', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2, true)]);
    expect(slots(await change(ds, 2, 1))).toEqual([['p1-a', 'waiting']]);
  });

  it('only checked-in guests taken: nobody is demoted', async () => {
    const ds = await seed([g('a', 'taken', 1, true), g('b', 'taken', 2, true)]);
    expect(await change(ds, 2, 1)).toEqual([]);
  });

  it('only closesAt changed (same capacity): no change', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'waiting', 2)]);
    expect(await change(ds, 1, 1)).toEqual([]);
  });

  it('guests of another party are not affected', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2), g('z', 'taken', 3, false, 'p2'), g('y', 'waiting', 0, false, 'p2')]);
    expect(slots(await change(ds, 2, 1))).toEqual([['p1-b', 'waiting']]);
    expect(await change(ds, 1, 2)).toEqual([]);
  });

  it('is replayable: same stored list produces the same tasks', async () => {
    const ds = await seed([g('a', 'taken', 1), g('b', 'taken', 2)]);
    expect(await change(ds, 2, 1)).toEqual(await change(ds, 2, 1));
  });
});
