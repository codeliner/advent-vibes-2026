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

const guest = (name: string, partySlot: PartySlot, firstYesAt: string, party = 'p1'): Guest => ({
  name, party, firstYesAt, partySlot, checkedIn: false,
});

const T1 = '2026-11-30T18:00:00Z';
const T2 = '2026-11-30T19:00:00Z';
const T3 = '2026-11-30T20:00:00Z';

async function waitlist(guests: Guest[], party = 'p1'): Promise<string[]> {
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
  const query = messageFactory().makeQuery<Payload>('AdventVibes.Waitlist', {party}, {});
  return resolve(query, services);
}

describe('Waitlist', () => {
  it('lists waiting guests in order of first yes (ivar first)', async () => {
    expect(await waitlist([
      guest('astrid', 'taken', T1), guest('ivar', 'waiting', T2), guest('dag', 'waiting', T3),
    ])).toEqual(['ivar', 'dag']);
  });

  it('lists waiting guests in order of first yes (dag first)', async () => {
    expect(await waitlist([
      guest('astrid', 'taken', T1), guest('ivar', 'waiting', T3), guest('dag', 'waiting', T2),
    ])).toEqual(['dag', 'ivar']);
  });

  it('lists a returning guest ahead of later ones, regardless of insertion order', async () => {
    expect(await waitlist([
      guest('later', 'waiting', T3), guest('returning', 'waiting', T2), guest('astrid', 'taken', T1),
    ])).toEqual(['returning', 'later']);
  });

  it('answers [] when everybody has a taken spot', async () => {
    expect(await waitlist([guest('a', 'taken', T1), guest('b', 'taken', T2), guest('c', 'taken', T3)])).toEqual([]);
  });

  it('answers [] when no capacity was set (nolimit)', async () => {
    expect(await waitlist([guest('a', 'nolimit', T1), guest('b', 'nolimit', T2)])).toEqual([]);
  });

  it('does not list abandoned guests', async () => {
    expect(await waitlist([guest('ivar', 'abandoned', T1)])).toEqual([]);
  });

  it('answers [] for guests only in another party', async () => {
    expect(await waitlist([guest('ivar', 'waiting', T1, 'p2')])).toEqual([]);
  });

  it('answers [] for an unknown party', async () => {
    expect(await waitlist([guest('ivar', 'waiting', T1)], 'unknown')).toEqual([]);
  });
});
