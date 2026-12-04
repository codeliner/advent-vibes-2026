import {describe, it, expect, beforeEach} from 'vitest';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {InMemoryDocumentStore} from '@lib/document-store/in-memory-document-store';
import {NoOpFilesystem} from '@lib/filesystem/no-op-file-system';
import {ServiceRegistry} from '@lib/types/service-registry';
import {InMemoryEventStore} from '@lib/event-store/in-memory-event-store';
import {SERVICE_KEY_DOCUMENT_STORE, SERVICE_KEY_EVENT_STORE} from '../../services';
import {GuestSignedOut} from '../../commands/change-my-mind/events/guest-signed-out';
import {GuestSignedIn} from '../../commands/count-me-in/events/guest-signed-in';
import {Guest, GUEST_COLLECTION, guestId, PartySlot} from '../guest/guest';
import {Party, PARTY_COLLECTION} from '../party/party';
import {Event} from '@lib/types/message';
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
  setup: {party?: Party, guests?: Guest[], events?: Event[]},
  ask: {person?: string, party?: string, at?: string} = {},
): Promise<string | null> {
  const ds = new InMemoryDocumentStore(new NoOpFilesystem());
  await ds.addCollection(PARTY_COLLECTION);
  await ds.addCollection(GUEST_COLLECTION);
  if (setup.party) await ds.addDoc(PARTY_COLLECTION, setup.party.party, setup.party);
  for (const g of setup.guests ?? []) {
    await ds.addDoc(GUEST_COLLECTION, guestId(g.party, g.name), g);
  }
  const es = new InMemoryEventStore(new NoOpFilesystem());
  await es.createStream('advent_vibes_stream');
  if (setup.events?.length) await es.appendTo('advent_vibes_stream', setup.events, undefined, undefined, true);
  const services: ServiceRegistry = {
    get: <T>(name: string) => {
      if (name === SERVICE_KEY_DOCUMENT_STORE) return ds as unknown as T;
      if (name === SERVICE_KEY_EVENT_STORE) return es as unknown as T;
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

describe('Venue for early birds', () => {
  const at = (minutesBeforeReveal: number) =>
    new Date(new Date(REVEAL_AT).getTime() - minutesBeforeReveal * 60_000).toISOString();
  const early = (hours: number, overrides: Partial<Party> = {}) => party({earlyBirdRule: hours, ...overrides});

  const signedIn = (person: string, party = 'p1') => messageFactory().makeNamedEvent<GuestSignedIn>(
    'AdventVibes.GuestSignedIn', {party, person, partySlot: 'taken'}, {});
  const signedOut = (person: string, party = 'p1') => messageFactory().makeNamedEvent<GuestSignedOut>(
    'AdventVibes.GuestSignedOut', {party, person}, {});

  const astrid = () => guest('astrid', 'taken');

  it('early birds 1 hour, X-Now 1 hour before revealAt: early bird sees the venue', async () => {
    expect(await venue({party: early(1), guests: [astrid()], events: [signedIn('astrid')]}, {at: at(60)})).toBe('the old mill');
  });

  it('same, one minute earlier: null', async () => {
    expect(await venue({party: early(1), guests: [astrid()], events: [signedIn('astrid')]}, {at: at(61)})).toBeNull();
  });

  it('same, 30 minutes before revealAt: venue', async () => {
    expect(await venue({party: early(1), guests: [astrid()], events: [signedIn('astrid')]}, {at: at(30)})).toBe('the old mill');
  });

  it('bertil changed his mind and came back with a spot: null before revealAt', async () => {
    const r = await venue({
      party: early(1), guests: [guest('bertil', 'taken')],
      events: [signedIn('bertil'), signedOut('bertil'), signedIn('bertil')],
    }, {person: 'bertil', at: at(30)});
    expect(r).toBeNull();
  });

  it('bertil, same, X-Now at revealAt: venue', async () => {
    const r = await venue({
      party: early(1), guests: [guest('bertil', 'taken')],
      events: [signedIn('bertil'), signedOut('bertil'), signedIn('bertil')],
    }, {person: 'bertil', at: REVEAL_AT});
    expect(r).toBe('the old mill');
  });

  it('ivar waiting: null in the early window', async () => {
    expect(await venue({party: early(1), guests: [guest('ivar', 'waiting')], events: [signedIn('ivar')]}, {person: 'ivar', at: at(30)})).toBeNull();
  });

  it('dag waited, got a freed spot, never changed his mind: venue', async () => {
    // Losing/gaining a spot by waitlist moves records no GuestSignedOut for dag
    const r = await venue({
      party: early(1), guests: [guest('dag', 'taken')],
      events: [signedIn('dag'), signedIn('astrid'), signedOut('astrid')],
    }, {person: 'dag', at: at(30)});
    expect(r).toBe('the old mill');
  });

  it('astrid moved to waiting by a capacity reduction, promoted again: venue from 1 hour before', async () => {
    expect(await venue({party: early(1), guests: [astrid()], events: [signedIn('astrid')]}, {at: at(60)})).toBe('the old mill');
  });

  it('early birds 2.5 hours, X-Now 2 hours before: venue', async () => {
    expect(await venue({party: early(2.5), guests: [astrid()], events: [signedIn('astrid')]}, {at: at(120)})).toBe('the old mill');
  });

  it('early birds 0 hours, one minute before revealAt: null', async () => {
    expect(await venue({party: early(0), guests: [astrid()], events: [signedIn('astrid')]}, {at: at(1)})).toBeNull();
  });

  it('early bird rule set after X-Now was past revealAt: venue for everyone with a spot', async () => {
    const r = await venue({
      party: early(1), guests: [guest('bertil', 'taken')],
      events: [signedIn('bertil'), signedOut('bertil'), signedIn('bertil')],
    }, {person: 'bertil', at: '2026-12-24T19:00:00Z'});
    expect(r).toBe('the old mill');
  });

  it('rule changed from 1 to 2 hours, X-Now 90 minutes before: early bird sees the venue', async () => {
    expect(await venue({party: early(2), guests: [astrid()], events: [signedIn('astrid')]}, {at: at(90)})).toBe('the old mill');
  });

  it('astrid changed her mind and has not come back: null', async () => {
    expect(await venue({
      party: early(1), guests: [guest('astrid', 'abandoned')], events: [signedIn('astrid'), signedOut('astrid')],
    }, {at: at(30)})).toBeNull();
  });

  it('person never signed up: null', async () => {
    expect(await venue({party: early(1), guests: [astrid()], events: [signedIn('astrid')]}, {person: 'nobody', at: at(30)})).toBeNull();
  });

  it('an earlier X-Now after the reveal gives null again', async () => {
    const setup = {party: early(1), guests: [astrid()], events: [signedIn('astrid')]};
    expect(await venue(setup, {at: at(-30)})).toBe('the old mill');
    expect(await venue(setup, {at: at(90)})).toBeNull();
  });

  it('revealAt moved later, X-Now between old and new: null', async () => {
    expect(await venue({
      party: early(1, {revealAt: '2026-12-24T22:00:00Z'}), guests: [astrid()], events: [signedIn('astrid')],
    }, {at: '2026-12-24T18:30:00Z'})).toBeNull();
  });

  it('early birds on, no venue set: null', async () => {
    expect(await venue({
      party: {party: 'p1', name: 'Party', earlyBirdRule: 1}, guests: [astrid()], events: [signedIn('astrid')],
    }, {at: at(30)})).toBeNull();
  });

  it('early birds on, unknown party: null', async () => {
    expect(await venue({party: early(1), guests: [astrid()]}, {party: 'unknown', at: at(30)})).toBeNull();
  });

  it('only own sign-outs count: another person or party changing their mind is irrelevant', async () => {
    const r = await venue({
      party: early(1), guests: [astrid()],
      events: [signedIn('astrid'), signedOut('bertil'), signedOut('astrid', 'p2')],
    }, {at: at(30)});
    expect(r).toBe('the old mill');
  });

  it('checked in does not matter in the early window', async () => {
    expect(await venue({party: early(1), guests: [guest('astrid', 'taken', true)], events: [signedIn('astrid')]}, {at: at(30)})).toBe('the old mill');
  });

  it('nolimit early bird sees the venue', async () => {
    expect(await venue({party: early(1), guests: [guest('astrid', 'nolimit')], events: [signedIn('astrid')]}, {at: at(30)})).toBe('the old mill');
  });
});
