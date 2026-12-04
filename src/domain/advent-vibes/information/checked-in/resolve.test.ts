import {describe, it, expect, beforeEach} from 'vitest';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {InMemoryDocumentStore} from '@lib/document-store/in-memory-document-store';
import {NoOpFilesystem} from '@lib/filesystem/no-op-file-system';
import {ServiceRegistry} from '@lib/types/service-registry';
import {SERVICE_KEY_DOCUMENT_STORE} from '../../services';
import {Guest, GUEST_COLLECTION, guestId, PartySlot} from '../guest/guest';
import {Query as Payload} from './query';
import resolve from './resolve';

class FixedClock implements SystemClock {
  now(): Date { return new Date(Date.UTC(2026, 11, 4, 12, 0, 0)); }
}

let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeEach(() => {
  initializeMessageFactory(new FixedClock(), new CounterUuidGenerator());
});

const guest = (name: string, partySlot: PartySlot, checkedIn: boolean, party = 'p1'): Guest => ({
  name, party, firstYesAt: '2026-11-30T18:00:00Z', partySlot, checkedIn,
});

async function checkedIn(guests: Guest[], party = 'p1'): Promise<string[]> {
  const ds = new InMemoryDocumentStore(new NoOpFilesystem());
  await ds.addCollection(GUEST_COLLECTION);
  for (const g of guests) {
    await ds.addDoc(GUEST_COLLECTION, guestId(g.party, g.name), g);
  }
  const services: ServiceRegistry = {
    get: <T>(name: string) => {
      if (name === SERVICE_KEY_DOCUMENT_STORE) return ds as unknown as T;
      throw new Error(`Unknown service ${name}`);
    },
    set: () => {},
  };
  const query = messageFactory().makeQuery<Payload>('AdventVibes.CheckedIn', {party}, {});
  return resolve(query, services);
}

describe('CheckedIn', () => {
  it('lists only the checked-in guest with a spot', async () => {
    expect(await checkedIn([guest('astrid', 'taken', true), guest('bertil', 'taken', false)])).toEqual(['astrid']);
  });

  it('lists a checked-in guest without capacity limit (nolimit)', async () => {
    expect(await checkedIn([guest('astrid', 'nolimit', true)])).toEqual(['astrid']);
  });

  it('lists several checked-in guests (order does not matter)', async () => {
    const result = await checkedIn([guest('astrid', 'taken', true), guest('bertil', 'nolimit', true)]);
    expect([...result].sort()).toEqual(['astrid', 'bertil']);
  });

  it('does not list a checked-in guest who changed their mind (abandoned)', async () => {
    expect(await checkedIn([guest('astrid', 'abandoned', true)])).toEqual([]);
  });

  it('does not list a checked-in guest who is waiting after a capacity reduction', async () => {
    expect(await checkedIn([guest('astrid', 'waiting', true)])).toEqual([]);
  });

  it('does not list a waiting guest who was turned away', async () => {
    expect(await checkedIn([guest('ivar', 'waiting', false)])).toEqual([]);
  });

  it('answers [] when nobody checked in', async () => {
    expect(await checkedIn([guest('astrid', 'taken', false), guest('bertil', 'nolimit', false)])).toEqual([]);
  });

  it('answers [] for guests only in another party', async () => {
    expect(await checkedIn([guest('astrid', 'taken', true, 'p2')])).toEqual([]);
  });

  it('answers [] for an unknown party', async () => {
    expect(await checkedIn([guest('astrid', 'taken', true)], 'unknown')).toEqual([]);
  });
});
