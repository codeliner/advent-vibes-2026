import {describe, it, expect, beforeAll} from 'vitest';
import {makeSeededEventStore} from '@lib/event-store/testing/event-store-seeder';
import {SERVICE_KEY_EVENT_STORE} from '../../services';

const ADVENT_VIBES_STREAM = 'advent_vibes_stream';
import prepare from './prepare';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {PartyStarted} from '../start-party/events/party-started';
import {EntryRulesSet} from '../set-entry-rules/events/entry-rules-set';
import {GuestSignedIn} from './events/guest-signed-in';
import {Command} from '@lib/types/message';
import {Payload} from './payload';

// ---------------------------------------------------------------------------
// Test infrastructure
// ---------------------------------------------------------------------------

class FixedClock implements SystemClock {
  now(): Date { return new Date('2026-12-01T18:00:00.000Z'); }
}

let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => {
  initializeMessageFactory(new FixedClock(), new CounterUuidGenerator());
});

function makeCmd(party: string, person: string): Command<Payload> {
  return messageFactory().makeCommand<Payload>('AdventVibes.CountMeIn', {party, person}, {});
}

// ---------------------------------------------------------------------------
// Scenario 1: Party without fixed capacity (no entry rules)
// ---------------------------------------------------------------------------

describe('prepare — Party without fixed capacity', () => {
  it('returns capacity=null, takenSlots=0, existingSlot=undefined', async () => {
    const partyStarted = messageFactory().makeNamedEvent<PartyStarted>(
      'AdventVibes.PartyStarted',
      {party: 'p1', name: "Santa's Christmas Eve Party"},
      {}
    );

    const {services} = await makeSeededEventStore(ADVENT_VIBES_STREAM, [partyStarted], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(makeCmd('p1', 'astrid'), services);

    expect(state.party).toBe('p1');
    expect(state.capacity).toBeNull();
    expect(state.takenSlots).toBe(0);
    expect(state.existingSlot).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Scenario 2: Party Slot Taken (capacity available, person not yet registered)
// ---------------------------------------------------------------------------

describe('prepare — Entry rules set, capacity available', () => {
  it('returns capacity=2, takenSlots=0, existingSlot=undefined', async () => {
    const partyStarted = messageFactory().makeNamedEvent<PartyStarted>(
      'AdventVibes.PartyStarted',
      {party: 'p1', name: "Santa's Christmas Eve Party"},
      {}
    );
    const entryRulesSet = messageFactory().makeNamedEvent<EntryRulesSet>(
      'AdventVibes.EntryRulesSet',
      {party: 'p1', oldCapacity: undefined, newCapacity: 2, closesAt: '2026-12-24T20:00:00Z'},
      {}
    );

    const {services} = await makeSeededEventStore(ADVENT_VIBES_STREAM, [partyStarted, entryRulesSet], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(makeCmd('p1', 'astrid'), services);

    expect(state.party).toBe('p1');
    expect(state.capacity).toBe(2);
    expect(state.takenSlots).toBe(0);
    expect(state.existingSlot).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Scenario 3: Party Slot not available (all slots taken)
// ---------------------------------------------------------------------------

describe('prepare — All slots taken', () => {
  it('returns capacity=2, takenSlots=2, existingSlot=undefined for new person', async () => {
    const partyStarted = messageFactory().makeNamedEvent<PartyStarted>(
      'AdventVibes.PartyStarted',
      {party: 'p1', name: "Santa's Christmas Eve Party"},
      {}
    );
    const entryRulesSet = messageFactory().makeNamedEvent<EntryRulesSet>(
      'AdventVibes.EntryRulesSet',
      {party: 'p1', oldCapacity: undefined, newCapacity: 2, closesAt: '2026-12-24T20:00:00Z'},
      {}
    );
    const astridSignedIn = messageFactory().makeNamedEvent<GuestSignedIn>(
      'AdventVibes.GuestSignedIn',
      {party: 'p1', person: 'astrid', partySlot: 'taken'},
      {}
    );
    const berndSignedIn = messageFactory().makeNamedEvent<GuestSignedIn>(
      'AdventVibes.GuestSignedIn',
      {party: 'p1', person: 'bernd', partySlot: 'taken'},
      {}
    );

    const {services} = await makeSeededEventStore(ADVENT_VIBES_STREAM, [partyStarted, entryRulesSet, astridSignedIn, berndSignedIn], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(makeCmd('p1', 'paul'), services);

    expect(state.party).toBe('p1');
    expect(state.capacity).toBe(2);
    expect(state.takenSlots).toBe(2);
    expect(state.existingSlot).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Extra: sign-out frees a taken slot
// ---------------------------------------------------------------------------

describe('prepare — Sign-out frees a taken slot', () => {
  it('reduces takenSlots after a GuestSignedOut', async () => {
    const partyStarted = messageFactory().makeNamedEvent<PartyStarted>(
      'AdventVibes.PartyStarted',
      {party: 'p1', name: "Santa's Christmas Eve Party"},
      {}
    );
    const entryRulesSet = messageFactory().makeNamedEvent<EntryRulesSet>(
      'AdventVibes.EntryRulesSet',
      {party: 'p1', oldCapacity: undefined, newCapacity: 2, closesAt: '2026-12-24T20:00:00Z'},
      {}
    );
    const astridSignedIn = messageFactory().makeNamedEvent<GuestSignedIn>(
      'AdventVibes.GuestSignedIn',
      {party: 'p1', person: 'astrid', partySlot: 'taken'},
      {}
    );
    // astrid changes her mind
    const astridSignedOut = messageFactory().makeNamedEvent(
      'AdventVibes.GuestSignedOut',
      {party: 'p1', person: 'astrid'},
      {}
    );

    const {services} = await makeSeededEventStore(ADVENT_VIBES_STREAM, [partyStarted, entryRulesSet, astridSignedIn, astridSignedOut], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(makeCmd('p1', 'paul'), services);

    expect(state.takenSlots).toBe(0);
    expect(state.existingSlot).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Extra: legacy GuestSignedIn events without partySlot
// ---------------------------------------------------------------------------

describe('prepare — Legacy GuestSignedIn without partySlot', () => {
  it('defaults existingSlot to nolimit and does not count it as a taken slot', async () => {
    const partyStarted = messageFactory().makeNamedEvent<PartyStarted>(
      'AdventVibes.PartyStarted',
      {party: 'p1', name: "Santa's Christmas Eve Party"},
      {}
    );
    // Recorded before entry rules existed: no partySlot property
    const legacySignedIn = messageFactory().makeNamedEvent<GuestSignedIn>(
      'AdventVibes.GuestSignedIn',
      {party: 'p1', person: 'astrid'},
      {}
    );

    const {services} = await makeSeededEventStore(ADVENT_VIBES_STREAM, [partyStarted, legacySignedIn], SERVICE_KEY_EVENT_STORE);

    const forAstrid = await prepare(makeCmd('p1', 'astrid'), services);
    expect(forAstrid.existingSlot).toBe('nolimit');
    expect(forAstrid.takenSlots).toBe(0);

    const forPaul = await prepare(makeCmd('p1', 'paul'), services);
    expect(forPaul.existingSlot).toBeUndefined();
    expect(forPaul.takenSlots).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Extra: existing guest is recognised
// ---------------------------------------------------------------------------

describe('prepare — Person already on the guest list', () => {
  it('returns existingSlot=taken for the requesting person', async () => {
    const partyStarted = messageFactory().makeNamedEvent<PartyStarted>(
      'AdventVibes.PartyStarted',
      {party: 'p1', name: "Santa's Christmas Eve Party"},
      {}
    );
    const astridSignedIn = messageFactory().makeNamedEvent<GuestSignedIn>(
      'AdventVibes.GuestSignedIn',
      {party: 'p1', person: 'astrid', partySlot: 'taken'},
      {}
    );

    const {services} = await makeSeededEventStore(ADVENT_VIBES_STREAM, [partyStarted, astridSignedIn], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(makeCmd('p1', 'astrid'), services);

    expect(state.existingSlot).toBe('taken');
  });
});
