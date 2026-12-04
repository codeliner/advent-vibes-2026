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

// The clock is the X-Now of the question; tests move it per question.
let now = new Date('2026-12-24T18:30:00Z');
class MutableClock implements SystemClock {
  now(): Date { return now; }
}

let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeEach(() => {
  now = new Date('2026-12-24T18:30:00Z');
  initializeMessageFactory(new MutableClock(), new CounterUuidGenerator());
});

const REVEAL_AT = '2026-12-24T18:00:00Z';

const party = (overrides: Partial<Party> = {}): Party => ({
  party: 'p1', name: "Santa's Christmas Eve Party", venue: 'the old mill', revealAt: REVEAL_AT, ...overrides,
});

const guest = (name: string, partySlot: PartySlot, checkedIn = false): Guest => ({
  name, party: 'p1', firstYesAt: '2026-11-30T18:00:00Z', partySlot, checkedIn,
});

async function venue(
  setup: {party?: Party, guests?: Guest[]},
  ask: {person?: string, party?: string, at?: string} = {},
): Promise<string | null> {
  const ds = new InMemoryDocumentStore(new NoOpFilesystem());
  await ds.addCollection(PARTY_COLLECTION);
  await ds.addCollection(GUEST_COLLECTION);
  if (setup.party) await ds.addDoc(PARTY_COLLECTION, setup.party.party, setup.party);
  for (const g of setup.guests ?? []) {
    await ds.addDoc(GUEST_COLLECTION, guestId(g.party, g.name), g);
  }
  const services: ServiceRegistry = {
    get: <T>(name: string) => {
      if (name === SERVICE_KEY_DOCUMENT_STORE) return ds as unknown as T;
      throw new Error(`Unknown service ${name}`);
    },
    set: () => {},
  };
  if (ask.at) now = new Date(ask.at);
  const query = messageFactory().makeQuery<Payload>(
    'AdventVibes.Venue', {party: ask.party ?? 'p1', person: ask.person ?? 'astrid'}, {});
  return resolve(query, services);
}

describe('Venue', () => {
  it('reveals the venue after revealAt to a guest with a taken spot', async () => {
    expect(await venue({party: party(), guests: [guest('astrid', 'taken')]})).toBe('the old mill');
  });

  it('reveals the venue when no capacity is set (nolimit)', async () => {
    expect(await venue({party: party(), guests: [guest('astrid', 'nolimit')]})).toBe('the old mill');
  });

  it('reveals the venue when X-Now is exactly revealAt', async () => {
    expect(await venue({party: party(), guests: [guest('astrid', 'taken')]}, {at: REVEAL_AT})).toBe('the old mill');
  });

  it('answers null one minute before revealAt', async () => {
    expect(await venue({party: party(), guests: [guest('astrid', 'taken')]}, {at: '2026-12-24T17:59:00Z'})).toBeNull();
  });

  it('answers null for a waiting guest', async () => {
    expect(await venue({party: party(), guests: [guest('ivar', 'waiting')]}, {person: 'ivar'})).toBeNull();
  });

  it('answers null for an abandoned guest (changed her mind)', async () => {
    expect(await venue({party: party(), guests: [guest('astrid', 'abandoned')]})).toBeNull();
  });

  it('answers null for a person who never signed up', async () => {
    expect(await venue({party: party(), guests: [guest('astrid', 'taken')]}, {person: 'nobody'})).toBeNull();
  });

  it('reveals the venue to a guest who is not checked in', async () => {
    expect(await venue({party: party(), guests: [guest('astrid', 'taken', false)]})).toBe('the old mill');
  });

  it('reveals the venue to a guest who is checked in', async () => {
    expect(await venue({party: party(), guests: [guest('astrid', 'taken', true)]})).toBe('the old mill');
  });

  it('answers null again when asked with an earlier X-Now after the reveal', async () => {
    const setup = {party: party(), guests: [guest('astrid', 'taken')]};
    expect(await venue(setup, {at: '2026-12-24T18:30:00Z'})).toBe('the old mill');
    expect(await venue(setup, {at: '2026-12-24T17:00:00Z'})).toBeNull();
  });

  it('answers null when revealAt was moved later and X-Now is between old and new', async () => {
    expect(await venue(
      {party: party({revealAt: '2026-12-24T19:00:00Z'}), guests: [guest('astrid', 'taken')]},
      {at: '2026-12-24T18:30:00Z'},
    )).toBeNull();
  });

  it('answers null when no venue was set', async () => {
    expect(await venue({
      party: {party: 'p1', name: 'Party'}, guests: [guest('astrid', 'taken')],
    })).toBeNull();
  });

  it('answers null for an unknown party', async () => {
    expect(await venue({party: party(), guests: [guest('astrid', 'taken')]}, {party: 'unknown'})).toBeNull();
  });
});
