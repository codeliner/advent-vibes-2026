import {describe, it, expect, beforeAll} from 'vitest';
import {makeSeededEventStore} from '@lib/event-store/testing/event-store-seeder';
import {SERVICE_KEY_EVENT_STORE} from '../../services';
import prepare from './prepare';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {PartyStarted} from '../start-party/events/party-started';
import {EntryRulesSet} from './events/entry-rules-set';
import {Payload} from './payload';

const STREAM = 'advent_vibes_stream';

class FixedClock implements SystemClock {
  now(): Date { return new Date('2026-12-01T18:00:00.000Z'); }
}
let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => initializeMessageFactory(new FixedClock(), new CounterUuidGenerator()));

const cmd = () => messageFactory().makeCommand<Payload>(
  'AdventVibes.SetEntryRules', {party: 'p1', capacity: 25, closesAt: '2026-12-24T20:00:00Z'}, {});

const started = () => messageFactory().makeNamedEvent<PartyStarted>(
  'AdventVibes.PartyStarted', {party: 'p1', name: 'Party'}, {});

const rulesSet = (oldCapacity: number | undefined, newCapacity: number, closesAt: string, party = 'p1') =>
  messageFactory().makeNamedEvent<EntryRulesSet>(
    'AdventVibes.EntryRulesSet', {party, oldCapacity, newCapacity, closesAt}, {});

describe('set-entry-rules prepare', () => {
  it('party not started', async () => {
    const {services} = await makeSeededEventStore(STREAM, [], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(cmd(), services);
    expect(state).toEqual({party: undefined, capacity: undefined, closesAt: undefined});
  });

  it('party started, rules never set', async () => {
    const {services} = await makeSeededEventStore(STREAM, [started()], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(cmd(), services);
    expect(state).toEqual({party: 'p1', capacity: undefined, closesAt: undefined});
  });

  it('uses the latest rules after several changes', async () => {
    const {services} = await makeSeededEventStore(STREAM, [
      started(),
      rulesSet(undefined, 30, '2026-12-24T20:00:00Z'),
      rulesSet(30, 20, '2026-12-23T20:00:00Z'),
    ], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(cmd(), services);
    expect(state).toEqual({party: 'p1', capacity: 20, closesAt: '2026-12-23T20:00:00Z'});
  });

  it('ignores rules of another party', async () => {
    const {services} = await makeSeededEventStore(STREAM, [
      started(), rulesSet(undefined, 99, '2026-12-24T20:00:00Z', 'p2'),
    ], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(cmd(), services);
    expect(state.capacity).toBeUndefined();
  });
});
