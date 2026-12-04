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
import {GuestCheckedIn} from '../../../../commands/check-in/events/guest-checked-in';
import {Guest, GUEST_COLLECTION, guestId, PartySlot} from '../../../guest/guest';
import prepare from './prepare';
import apply from './apply';

class FixedClock implements SystemClock {
  now(): Date { return new Date('2026-12-04T18:00:00.000Z'); }
}

let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeEach(() => {
  initializeMessageFactory(new FixedClock(), new CounterUuidGenerator());
});

const checkedIn = (person: string, party = 'p1') => messageFactory().makeNamedEvent<GuestCheckedIn>(
  'AdventVibes.GuestCheckedIn', {party, person}, {}
);

const guest = (name: string, partySlot: PartySlot, checkedIn = false, party = 'p1'): Guest => ({
  name, party, firstYesAt: '2026-11-30T18:00:00.000Z', partySlot, checkedIn,
});

async function seed(guests: Guest[]): Promise<InMemoryDocumentStore> {
  const ds = new InMemoryDocumentStore(new NoOpFilesystem());
  await ds.addCollection(GUEST_COLLECTION);
  for (const g of guests) {
    await ds.addDoc(GUEST_COLLECTION, guestId(g.party, g.name), g);
  }
  return ds;
}

async function project(event: GuestCheckedIn): Promise<SessionTask[]> {
  const services: ServiceRegistry = {
    get: <T>(name: string): T => { throw new Error(`Unexpected service ${name}`); },
    set: () => {},
  };
  return apply(event, await prepare(event, services));
}

describe('Guest List <- Guest Checked In', () => {
  it('sets checkedIn to true and changes nothing else', async () => {
    const tasks = await project(checkedIn('astrid'));

    expect(tasks).toHaveLength(1);
    expect(isUpdateDocumentTask(tasks[0])).toBe(true);
    const task = tasks[0] as UpdateDocumentTask;
    expect(task.collectionName).toBe(GUEST_COLLECTION);
    expect(task.docId).toBe('p1-astrid');
    expect(task.doc).toEqual({checkedIn: true});
  });

  it('is replayable: same input produces the same tasks', async () => {
    const event = checkedIn('astrid');

    expect(await project(event)).toEqual(await project(event));
  });

  it('keeps spot and firstYesAt and leaves other guests alone on commit', async () => {
    const ds = await seed([guest('astrid', 'taken'), guest('bernd', 'taken'), guest('astrid', 'taken', false, 'p2')]);
    const store = new InMemoryMultiModelStore(new InMemoryEventStore(new NoOpFilesystem()), ds);

    const session = store.beginSession();
    session.pushTasks(await project(checkedIn('astrid')));
    await store.commitSession(session);

    expect(await ds.getDoc<Guest>(GUEST_COLLECTION, 'p1-astrid')).toEqual(guest('astrid', 'taken', true));
    expect(await ds.getDoc<Guest>(GUEST_COLLECTION, 'p1-bernd')).toEqual(guest('bernd', 'taken'));
    expect(await ds.getDoc<Guest>(GUEST_COLLECTION, 'p2-astrid')).toEqual(guest('astrid', 'taken', false, 'p2'));
  });

  it('is a no-op for a guest who is already checked in', async () => {
    const ds = await seed([guest('astrid', 'nolimit', true)]);
    const store = new InMemoryMultiModelStore(new InMemoryEventStore(new NoOpFilesystem()), ds);

    const session = store.beginSession();
    session.pushTasks(await project(checkedIn('astrid')));
    await store.commitSession(session);

    expect(await ds.getDoc<Guest>(GUEST_COLLECTION, 'p1-astrid')).toEqual(guest('astrid', 'nolimit', true));
  });
});
