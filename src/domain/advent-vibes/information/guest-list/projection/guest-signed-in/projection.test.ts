import {describe, it, expect, beforeEach} from 'vitest';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {InMemoryDocumentStore} from '@lib/document-store/in-memory-document-store';
import {NoOpFilesystem} from '@lib/filesystem/no-op-file-system';
import {ServiceRegistry} from '@lib/types/service-registry';
import {isUpsertDocumentTask, SessionTask, UpsertDocumentTask} from '@lib/multi-model-store/session';
import {SERVICE_KEY_DOCUMENT_STORE} from '../../../../services';
import {GuestSignedIn, PartySlot} from '../../../../commands/count-me-in/events/guest-signed-in';
import {Guest, GUEST_COLLECTION} from '../../../guest/guest';
import prepare from './prepare';
import apply from './apply';

class TickingClock implements SystemClock {
  private tick = 0;
  now(): Date { return new Date(Date.UTC(2026, 11, 1, 18, this.tick++, 0)); }
}

let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeEach(() => {
  initializeMessageFactory(new TickingClock(), new CounterUuidGenerator());
});

const signedIn = (person: string, partySlot?: PartySlot, party = 'p1') => messageFactory().makeNamedEvent<GuestSignedIn>(
  'AdventVibes.GuestSignedIn', {party, person, ...(partySlot ? {partySlot} : {})}, {}
);

/** Runs the projection case against a document store: prepare reads it, apply returns the tasks */
async function project(event: GuestSignedIn, ds: InMemoryDocumentStore): Promise<SessionTask[]> {
  const services: ServiceRegistry = {
    get: <T>(name: string) => {
      if (name === SERVICE_KEY_DOCUMENT_STORE) return ds as unknown as T;
      throw new Error(`Unknown service ${name}`);
    },
    set: () => {},
  };
  return apply(event, await prepare(event, services));
}

function onlyDoc(tasks: SessionTask[]): {docId: string; doc: Guest} {
  expect(tasks).toHaveLength(1);
  expect(isUpsertDocumentTask(tasks[0])).toBe(true);
  const task = tasks[0] as UpsertDocumentTask;
  expect(task.collectionName).toBe(GUEST_COLLECTION);
  return {docId: task.docId, doc: task.doc as Guest};
}

const newStore = () => new InMemoryDocumentStore(new NoOpFilesystem());

describe('Guest List <- Guest Signed In', () => {
  it.each<PartySlot>(['taken', 'waiting', 'nolimit'])('adds a new guest with partySlot %s', async (slot) => {
    const event = signedIn('astrid', slot);

    expect(onlyDoc(await project(event, newStore()))).toEqual({
      docId: 'p1-astrid',
      doc: {name: 'astrid', party: 'p1', firstYesAt: event.createdAt, partySlot: slot, checkedIn: false},
    });
  });

  it('treats a missing partySlot as nolimit', async () => {
    expect(onlyDoc(await project(signedIn('astrid'), newStore())).doc.partySlot).toBe('nolimit');
  });

  it('keeps firstYesAt when a known guest comes back and only updates partySlot', async () => {
    const ds = newStore();
    const first = signedIn('astrid', 'taken');
    await ds.addDoc(GUEST_COLLECTION, 'p1-astrid', onlyDoc(await project(first, ds)).doc);
    await ds.upsertDoc(GUEST_COLLECTION, 'p1-astrid', {
      name: 'astrid', party: 'p1', firstYesAt: first.createdAt, partySlot: 'abandoned', checkedIn: false,
    });

    const comeback = signedIn('astrid', 'waiting');
    const {doc} = onlyDoc(await project(comeback, ds));

    expect(doc.firstYesAt).toBe(first.createdAt);
    expect(doc.firstYesAt).not.toBe(comeback.createdAt);
    expect(doc.partySlot).toBe('waiting');
  });

  it('does not reset checkedIn of a known guest', async () => {
    const ds = newStore();
    await ds.addDoc(GUEST_COLLECTION, 'p1-astrid', {
      name: 'astrid', party: 'p1', firstYesAt: '2026-12-01T18:00:00.000Z', partySlot: 'taken', checkedIn: true,
    });

    expect(onlyDoc(await project(signedIn('astrid', 'taken'), ds)).doc.checkedIn).toBe(true);
  });

  it('does not mix up guests of other parties or other persons', async () => {
    const ds = newStore();
    await ds.addDoc(GUEST_COLLECTION, 'p2-astrid', {
      name: 'astrid', party: 'p2', firstYesAt: '2026-11-01T00:00:00.000Z', partySlot: 'taken', checkedIn: false,
    });
    const event = signedIn('astrid', 'taken');

    const {docId, doc} = onlyDoc(await project(event, ds));

    expect(docId).toBe('p1-astrid');
    expect(doc.firstYesAt).toBe(event.createdAt);
  });

  it('is replayable: same input produces the same tasks', async () => {
    const event = signedIn('astrid', 'taken');

    expect(await project(event, newStore())).toEqual(await project(event, newStore()));
  });
});
