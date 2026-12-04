import {describe, it, expect, beforeAll} from 'vitest';
import {makeSeededEventStore} from '@lib/event-store/testing/event-store-seeder';
import {SERVICE_KEY_EVENT_STORE} from '../../services';
import prepare from './prepare';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {PartyStarted} from '../start-party/events/party-started';
import {VenueSet} from './events/venue-set';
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
  'AdventVibes.SetVenue', {party: 'p1', venue: 'the old mill', revealAt: '2026-12-24T18:00:00Z'}, {});

const started = () => messageFactory().makeNamedEvent<PartyStarted>(
  'AdventVibes.PartyStarted', {party: 'p1', name: 'Party'}, {});

const venueSet = (venue: string, revealAt: string, party = 'p1') =>
  messageFactory().makeNamedEvent<VenueSet>('AdventVibes.VenueSet', {party, venue, revealAt}, {});

describe('set-venue prepare', () => {
  it('party not started', async () => {
    const {services} = await makeSeededEventStore(STREAM, [], SERVICE_KEY_EVENT_STORE);
    expect(await prepare(cmd(), services)).toEqual({party: undefined, venue: undefined, revealAt: undefined});
  });

  it('party started, venue never set', async () => {
    const {services} = await makeSeededEventStore(STREAM, [started()], SERVICE_KEY_EVENT_STORE);
    expect(await prepare(cmd(), services)).toEqual({party: 'p1', venue: undefined, revealAt: undefined});
  });

  it('uses the latest venue and revealAt after several changes', async () => {
    const {services} = await makeSeededEventStore(STREAM, [
      started(),
      venueSet('the old mill', '2026-12-24T18:00:00Z'),
      venueSet('the barn', '2026-12-23T18:00:00Z'),
    ], SERVICE_KEY_EVENT_STORE);
    expect(await prepare(cmd(), services)).toEqual({party: 'p1', venue: 'the barn', revealAt: '2026-12-23T18:00:00Z'});
  });

  it('ignores the venue of another party', async () => {
    const {services} = await makeSeededEventStore(STREAM, [
      started(), venueSet('the barn', '2026-12-24T18:00:00Z', 'p2'),
    ], SERVICE_KEY_EVENT_STORE);
    const state = await prepare(cmd(), services);
    expect(state.venue).toBeUndefined();
    expect(state.revealAt).toBeUndefined();
  });
});
