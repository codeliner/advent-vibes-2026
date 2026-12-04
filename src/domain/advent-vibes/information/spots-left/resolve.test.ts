import {describe, it, expect, beforeEach} from 'vitest';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {InMemoryDocumentStore} from '@lib/document-store/in-memory-document-store';
import {NoOpFilesystem} from '@lib/filesystem/no-op-file-system';
import {ServiceRegistry} from '@lib/types/service-registry';
import {SERVICE_KEY_DOCUMENT_STORE} from '../../services';
import {Guest, GUEST_COLLECTION, guestId, PartySlot} from '../guest/guest';
import {Party, PARTY_COLLECTION} from '../party/party';
import {Query as Payload} from './query';
import resolve from './resolve';
import {SpotsLeft} from './spots-left';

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

const guest = (name: string, partySlot: PartySlot, party = 'p1', checkedIn = false): Guest => ({
  name, party, firstYesAt: '2026-11-30T18:00:00Z', partySlot, checkedIn,
});

const party = (capacity?: number, id = 'p1'): Party => ({party: id, name: 'Party', capacity});

async function spotsLeft(parties: Party[], guests: Guest[], queried = 'p1'): Promise<SpotsLeft> {
  const ds = new InMemoryDocumentStore(new NoOpFilesystem());
  await ds.addCollection(PARTY_COLLECTION);
  await ds.addCollection(GUEST_COLLECTION);
  for (const p of parties) {
    await ds.addDoc(PARTY_COLLECTION, p.party, p);
  }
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
  const query = messageFactory().makeQuery<Payload>('AdventVibes.SpotsLeft', {party: queried}, {});
  return resolve(query, services);
}

describe('SpotsLeft', () => {
  it('capacity 30, 2 guests taken -> 28', async () => {
    expect(await spotsLeft([party(30)], [guest('astrid', 'taken'), guest('bertil', 'taken')])).toBe(28);
  });

  it('capacity 2, 2 taken, 1 waiting -> 0', async () => {
    expect(await spotsLeft([party(2)], [
      guest('astrid', 'taken'), guest('bertil', 'taken'), guest('ivar', 'waiting'),
    ])).toBe(0);
  });

  it('capacity 3, 1 taken, 1 abandoned, 1 waiting -> 2', async () => {
    expect(await spotsLeft([party(3)], [
      guest('astrid', 'taken'), guest('bertil', 'abandoned'), guest('ivar', 'waiting'),
    ])).toBe(2);
  });

  it('capacity 30, no guests -> 30', async () => {
    expect(await spotsLeft([party(30)], [])).toBe(30);
  });

  it('capacity 1, 2 taken (inconsistent data) -> 0, never below 0', async () => {
    expect(await spotsLeft([party(1)], [guest('astrid', 'taken'), guest('bertil', 'taken')])).toBe(0);
  });

  it('no capacity set, guests nolimit -> null', async () => {
    expect(await spotsLeft([party(undefined)], [guest('astrid', 'nolimit'), guest('bertil', 'nolimit')])).toBeNull();
  });

  it('unknown party -> null', async () => {
    expect(await spotsLeft([party(30)], [guest('astrid', 'taken')], 'unknown')).toBeNull();
  });

  it('checking in does not matter', async () => {
    expect(await spotsLeft([party(5)], [guest('astrid', 'taken', 'p1', true), guest('bertil', 'taken', 'p1', false)])).toBe(3);
  });

  it('guests of another party do not use up spots', async () => {
    expect(await spotsLeft([party(5), party(5, 'p2')], [guest('astrid', 'taken', 'p2')])).toBe(5);
  });
});
