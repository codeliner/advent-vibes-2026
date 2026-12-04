import {describe, it, expect, beforeAll} from 'vitest';
import {makeSeededEventStore} from '@lib/event-store/testing/event-store-seeder';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {Command} from '@lib/types/message';
import {SERVICE_KEY_EVENT_STORE} from '../../services';
import {PartyStarted} from '../start-party/events/party-started';
import {EntryRulesSet} from '../set-entry-rules/events/entry-rules-set';
import {GuestSignedIn} from '../count-me-in/events/guest-signed-in';
import {GuestSignedOut} from '../change-my-mind/events/guest-signed-out';
import {GuestCheckedIn} from './events/guest-checked-in';
import {Payload} from './payload';
import prepare from './prepare';
import handle from './handle';

const STREAM = 'advent_vibes_stream';

class TickingClock implements SystemClock {
  private tick = 0;
  now(): Date { return new Date(Date.parse('2026-12-01T18:00:00.000Z') + (this.tick++) * 60_000); }
}

let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => {
  initializeMessageFactory(new TickingClock(), new CounterUuidGenerator());
});

const cmd = (person: string): Command<Payload> =>
  messageFactory().makeCommand<Payload>('AdventVibes.CheckIn', {party: 'p1', person}, {});

const partyStarted = () => messageFactory().makeNamedEvent<PartyStarted>(
  'AdventVibes.PartyStarted', {party: 'p1', name: "Santa's Christmas Eve Party"}, {});
const rulesSet = (newCapacity: number) => messageFactory().makeNamedEvent<EntryRulesSet>(
  'AdventVibes.EntryRulesSet', {party: 'p1', oldCapacity: undefined, newCapacity, closesAt: '2026-12-24T20:00:00Z'}, {});
const signedIn = (person: string, partySlot?: GuestSignedIn['payload']['partySlot']) => messageFactory().makeNamedEvent<GuestSignedIn>(
  'AdventVibes.GuestSignedIn', {party: 'p1', person, ...(partySlot ? {partySlot} : {})}, {});
const signedOut = (person: string, party = 'p1') => messageFactory().makeNamedEvent<GuestSignedOut>(
  'AdventVibes.GuestSignedOut', {party, person}, {});
const checkedIn = (person: string, party = 'p1') => messageFactory().makeNamedEvent<GuestCheckedIn>(
  'AdventVibes.GuestCheckedIn', {party, person}, {});

async function stateFor(person: string, events: any[]) {
  const {services} = await makeSeededEventStore(STREAM, events, SERVICE_KEY_EVENT_STORE);
  return prepare(cmd(person), services);
}

describe('prepare — Signed up, holds a spot', () => {
  it('reports slot taken, not checked in', async () => {
    const state = await stateFor('astrid', [partyStarted(), rulesSet(2), signedIn('astrid', 'taken')]);
    expect(state).toEqual({existingSlot: 'taken', checkedIn: false});
  });
});

describe('prepare — Signed up, no capacity set', () => {
  it('reports slot nolimit', async () => {
    const state = await stateFor('astrid', [partyStarted(), signedIn('astrid', 'nolimit')]);
    expect(state).toEqual({existingSlot: 'nolimit', checkedIn: false});
  });

  it('treats a legacy sign-in without partySlot as nolimit', async () => {
    const state = await stateFor('astrid', [partyStarted(), signedIn('astrid')]);
    expect(state.existingSlot).toBe('nolimit');
  });
});

describe('prepare — Never signed up', () => {
  it('has no slot', async () => {
    const state = await stateFor('astrid', [partyStarted()]);
    expect(state).toEqual({existingSlot: undefined, checkedIn: false});
  });
});

describe('prepare — Signed up, waiting', () => {
  it('reports slot waiting', async () => {
    const state = await stateFor('paul', [partyStarted(), rulesSet(1), signedIn('astrid', 'taken'), signedIn('paul', 'waiting')]);
    expect(state.existingSlot).toBe('waiting');
  });
});

describe('prepare — Changed their mind', () => {
  it('has no slot', async () => {
    const state = await stateFor('astrid', [partyStarted(), signedIn('astrid', 'nolimit'), signedOut('astrid')]);
    expect(state.existingSlot).toBeUndefined();
  });

  it('revokes an earlier check-in', async () => {
    const state = await stateFor('astrid', [partyStarted(), signedIn('astrid', 'nolimit'), checkedIn('astrid'), signedOut('astrid')]);
    expect(state.checkedIn).toBe(false);
  });
});

describe('prepare — Already checked in', () => {
  it('reports checkedIn', async () => {
    const state = await stateFor('astrid', [partyStarted(), signedIn('astrid', 'nolimit'), checkedIn('astrid')]);
    expect(state).toEqual({existingSlot: 'nolimit', checkedIn: true});
  });

  it('ignores check-ins of other persons and other parties', async () => {
    const state = await stateFor('astrid', [
      partyStarted(), signedIn('astrid', 'nolimit'), signedIn('bernd', 'nolimit'),
      checkedIn('bernd'), checkedIn('astrid', 'p2'),
    ]);
    expect(state.checkedIn).toBe(false);
  });
});

describe('prepare + handle — integration', () => {
  it('checks in a guest with a spot', async () => {
    const state = await stateFor('astrid', [partyStarted(), rulesSet(2), signedIn('astrid', 'taken')]);
    expect(handle(cmd('astrid'), state).events.map(e => e.name)).toEqual(['AdventVibes.GuestCheckedIn']);
  });

  it('rejects a waitlisted guest', async () => {
    const state = await stateFor('paul', [partyStarted(), rulesSet(1), signedIn('astrid', 'taken'), signedIn('paul', 'waiting')]);
    expect(() => handle(cmd('paul'), state)).toThrow('waitlisted');
  });

  it('is idempotent', async () => {
    const state = await stateFor('astrid', [partyStarted(), signedIn('astrid', 'nolimit'), checkedIn('astrid')]);
    expect(handle(cmd('astrid'), state).events).toEqual([]);
  });
});
