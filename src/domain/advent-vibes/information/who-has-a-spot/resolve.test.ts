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

const guest = (name: string, partySlot: PartySlot, party = 'p1', checkedIn = false): Guest => ({
  name, party, firstYesAt: '2026-11-30T18:00:00Z', partySlot, checkedIn,
});

async function whoHasASpot(guests: Guest[], party = 'p1'): Promise<string[]> {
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
  const query = messageFactory().makeQuery<Payload>('AdventVibes.WhoHasASpot', {party}, {});
  return resolve(query, services);
}

describe('WhoHasASpot', () => {
  it('lists guests with a taken spot (capacity 30, astrid and bertil taken)', async () => {
    const result = await whoHasASpot([guest('astrid', 'taken'), guest('bertil', 'taken')]);
    expect([...result].sort()).toEqual(['astrid', 'bertil']);
  });

  it('lists guests without limit (no capacity set)', async () => {
    const result = await whoHasASpot([guest('astrid', 'nolimit'), guest('bertil', 'nolimit')]);
    expect([...result].sort()).toEqual(['astrid', 'bertil']);
  });

  it('does not list waiting guests', async () => {
    expect(await whoHasASpot([guest('astrid', 'taken'), guest('ivar', 'waiting')])).toEqual(['astrid']);
  });

  it('does not list abandoned guests', async () => {
    expect(await whoHasASpot([guest('astrid', 'abandoned')])).toEqual([]);
  });

  it('lists checked-in guests with a spot', async () => {
    expect(await whoHasASpot([guest('astrid', 'taken', 'p1', true)])).toEqual(['astrid']);
  });

  it('answers [] when nobody signed up', async () => {
    expect(await whoHasASpot([])).toEqual([]);
  });

  it('answers [] for guests only in another party', async () => {
    expect(await whoHasASpot([guest('astrid', 'taken', 'p2')])).toEqual([]);
  });

  it('answers [] for an unknown party', async () => {
    expect(await whoHasASpot([guest('astrid', 'taken')], 'unknown')).toEqual([]);
  });
});
