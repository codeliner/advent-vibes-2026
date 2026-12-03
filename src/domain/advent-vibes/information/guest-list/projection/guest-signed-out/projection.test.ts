import {describe, it, expect, beforeEach} from 'vitest';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {InMemoryDocumentStore} from '@lib/document-store/in-memory-document-store';
import {InMemoryEventStore} from '@lib/event-store/in-memory-event-store';
import {InMemoryMultiModelStore} from '@lib/multi-model-store/in-memory-multi-model-store';
import {NoOpFilesystem} from '@lib/filesystem/no-op-file-system';
import {ServiceRegistry} from '@lib/types/service-registry';
import {isUpdateDocumentTask, SessionTask, UpdateDocumentTask} from '@lib/multi-model-store/session';
import {SERVICE_KEY_DOCUMENT_STORE} from '../../../../services';
import {GuestSignedOut} from '../../../../commands/change-my-mind/events/guest-signed-out';
import {Guest, GUEST_COLLECTION, guestId, PartySlot} from '../../../guest/guest';
import prepare from './prepare';
import apply from './apply';

class TickingClock implements SystemClock {
  private tick = 0;
  now(): Date { return new Date(Date.UTC(2026, 11, 3, 18, this.tick++, 0)); }
}

let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeEach(() => {
  initializeMessageFactory(new TickingClock(), new CounterUuidGenerator());
});

const signedOut = (person: string, party = 'p1') => messageFactory().makeNamedEvent<GuestSignedOut>(
  'AdventVibes.GuestSignedOut', {party, person}, {}
);

const guest = (name: string, partySlot: PartySlot, firstYesAt: string, party = 'p1'): Guest => ({
  name, party, firstYesAt, partySlot, checkedIn: false,
});

async function seed(guests: Guest[]): Promise<InMemoryDocumentStore> {
  const ds = new InMemoryDocumentStore(new NoOpFilesystem());
  await ds.addCollection(GUEST_COLLECTION);
  for (const g of guests) {
    await ds.addDoc(GUEST_COLLECTION, guestId(g.party, g.name), g);
  }
  return ds;
}

async function project(event: GuestSignedOut, ds: InMemoryDocumentStore): Promise<SessionTask[]> {
  const services: ServiceRegistry = {
    get: <T>(name: string) => {
      if (name === SERVICE_KEY_DOCUMENT_STORE) return ds as unknown as T;
      throw new Error(`Unknown service ${name}`);
    },
    set: () => {},
  };
  return apply(event, await prepare(event, services));
}

const updates = (tasks: SessionTask[]) => tasks.map(t => {
  expect(isUpdateDocumentTask(t)).toBe(true);
  const task = t as UpdateDocumentTask;
  expect(task.collectionName).toBe(GUEST_COLLECTION);
  return {docId: task.docId, doc: task.doc};
});

describe('Guest List <- Guest Signed Out', () => {
  it('abandons the slot of a guest who held one', async () => {
    const ds = await seed([guest('astrid', 'taken', '2026-11-30T18:00:00.000Z')]);

    expect(updates(await project(signedOut('astrid'), ds))).toEqual([
      {docId: 'p1-astrid', doc: {partySlot: 'abandoned'}},
    ]);
  });

  it('gives the released slot to the waiting guest with the earliest firstYesAt', async () => {
    const ds = await seed([
      guest('astrid', 'taken', '2026-11-30T18:00:00.000Z'),
      guest('clara', 'waiting', '2026-12-02T18:00:00.000Z'),
      guest('bernd', 'waiting', '2026-12-01T18:00:00.000Z'),
    ]);

    expect(updates(await project(signedOut('astrid'), ds))).toEqual([
      {docId: 'p1-astrid', doc: {partySlot: 'abandoned'}},
      {docId: 'p1-bernd', doc: {partySlot: 'taken'}},
    ]);
  });

  it('only abandons when nobody is waiting', async () => {
    const ds = await seed([
      guest('astrid', 'taken', '2026-11-30T18:00:00.000Z'),
      guest('bernd', 'taken', '2026-12-01T18:00:00.000Z'),
    ]);

    expect(updates(await project(signedOut('astrid'), ds))).toEqual([
      {docId: 'p1-astrid', doc: {partySlot: 'abandoned'}},
    ]);
  });

  it('does not promote anybody when a waiting guest signs out', async () => {
    const ds = await seed([
      guest('astrid', 'waiting', '2026-11-30T18:00:00.000Z'),
      guest('bernd', 'waiting', '2026-12-01T18:00:00.000Z'),
    ]);

    expect(updates(await project(signedOut('astrid'), ds))).toEqual([
      {docId: 'p1-astrid', doc: {partySlot: 'abandoned'}},
    ]);
  });

  it('does not promote anybody when a nolimit guest signs out', async () => {
    const ds = await seed([guest('astrid', 'nolimit', '2026-11-30T18:00:00.000Z')]);

    expect(updates(await project(signedOut('astrid'), ds))).toEqual([
      {docId: 'p1-astrid', doc: {partySlot: 'abandoned'}},
    ]);
  });

  it('returns no tasks for an unknown guest', async () => {
    const ds = await seed([guest('bernd', 'waiting', '2026-12-01T18:00:00.000Z')]);

    expect(await project(signedOut('astrid'), ds)).toEqual([]);
  });

  it('does not promote waiting guests of other parties', async () => {
    const ds = await seed([
      guest('astrid', 'taken', '2026-11-30T18:00:00.000Z'),
      guest('bernd', 'waiting', '2026-12-01T18:00:00.000Z', 'p2'),
    ]);

    expect(updates(await project(signedOut('astrid'), ds))).toEqual([
      {docId: 'p1-astrid', doc: {partySlot: 'abandoned'}},
    ]);
  });

  it('is replayable: same input produces the same tasks', async () => {
    const guests = [
      guest('astrid', 'taken', '2026-11-30T18:00:00.000Z'),
      guest('bernd', 'waiting', '2026-12-01T18:00:00.000Z'),
    ];
    const event = signedOut('astrid');

    expect(await project(event, await seed(guests))).toEqual(await project(event, await seed(guests)));
  });

  it('is accepted by the multi model store on commit', async () => {
    const ds = await seed([
      guest('astrid', 'taken', '2026-11-30T18:00:00.000Z'),
      guest('bernd', 'waiting', '2026-12-01T18:00:00.000Z'),
    ]);
    const tasks = await project(signedOut('astrid'), ds);

    const store = new InMemoryMultiModelStore(new InMemoryEventStore(new NoOpFilesystem()), ds);
    const session = store.beginSession();
    session.pushTasks(tasks);
    await store.commitSession(session);

    expect((await ds.getDoc<Guest>(GUEST_COLLECTION, 'p1-astrid'))?.partySlot).toBe('abandoned');
    expect((await ds.getDoc<Guest>(GUEST_COLLECTION, 'p1-bernd'))?.partySlot).toBe('taken');
  });
});
