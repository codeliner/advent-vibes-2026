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

async function howManyIn(guests: Guest[], party = 'p1'): Promise<number> {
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
  const query = messageFactory().makeQuery<Payload>('AdventVibes.HowManyIn', {party}, {});
  return resolve(query, services);
}

describe('HowManyIn', () => {
  it('capacity 30, astrid and bertil taken -> 2', async () => {
    expect(await howManyIn([guest('astrid', 'taken'), guest('bertil', 'taken')])).toBe(2);
  });

  it('no capacity set, astrid and bertil nolimit -> 2', async () => {
    expect(await howManyIn([guest('astrid', 'nolimit'), guest('bertil', 'nolimit')])).toBe(2);
  });

  it('capacity 1, astrid taken, ivar waiting -> 2', async () => {
    expect(await howManyIn([guest('astrid', 'taken'), guest('ivar', 'waiting')])).toBe(2);
  });

  it('astrid abandoned, bertil taken -> 1', async () => {
    expect(await howManyIn([guest('astrid', 'abandoned'), guest('bertil', 'taken')])).toBe(1);
  });

  it('astrid signed up, left, came back -> 1 (one document, counted once)', async () => {
    expect(await howManyIn([guest('astrid', 'taken')])).toBe(1);
  });

  it('astrid taken and checked in -> 1', async () => {
    expect(await howManyIn([guest('astrid', 'taken', 'p1', true)])).toBe(1);
  });

  it('everybody abandoned -> 0', async () => {
    expect(await howManyIn([guest('astrid', 'abandoned'), guest('bertil', 'abandoned')])).toBe(0);
  });

  it('nobody signed up -> 0', async () => {
    expect(await howManyIn([])).toBe(0);
  });

  it('guests only in another party -> 0', async () => {
    expect(await howManyIn([guest('astrid', 'taken', 'p2')])).toBe(0);
  });

  it('unknown party -> 0', async () => {
    expect(await howManyIn([guest('astrid', 'taken')], 'unknown')).toBe(0);
  });
});
