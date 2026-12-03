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
  it('does not touch the guest list here (handled by "Updated Guest List")', async () => {
    const history = [partyStarted(), signedIn('astrid'), entryRulesSet(30)];

    expect(await project(history, entryRulesSet(20, 30))).toEqual([]);
  });
});
