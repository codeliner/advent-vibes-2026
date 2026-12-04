import {describe, it, expect, beforeAll} from 'vitest';
import handle from './handle';
import prepare from './prepare';
import {State} from './state';
import {Payload} from './payload';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {makeSeededEventStore} from '@lib/event-store/testing/event-store-seeder';
import {SERVICE_KEY_EVENT_STORE} from '../../services';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {PartyStarted} from '../start-party/events/party-started';
import {EarlyBirdsRuleSet} from './events/early-birds-rule-set';

class FixedClock implements SystemClock {
  now(): Date { return new Date('2026-12-01T18:00:00.000Z'); }
}
let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => initializeMessageFactory(new FixedClock(), new CounterUuidGenerator()));

const cmd = (hours: unknown) =>
  messageFactory().makeCommand<Payload>('AdventVibes.SetEarlyBirds', {party: 'p1', hours: hours as number}, {});
const state = (hours?: number): State => ({party: 'p1', hours});
const notStarted: State = {party: undefined, hours: undefined};

describe('set-early-birds handle', () => {
  it('party started, no rule yet, hours 1', () => {
    const r = handle(cmd(1), state());
    expect(r.events).toHaveLength(1);
    expect(r.events[0].name).toBe('AdventVibes.EarlyBirdsRuleSet');
    expect(r.events[0].payload).toEqual({party: 'p1', hours: 1});
  });

  it('rule is 1, Santa sends 2: latest wins', () => {
    expect(handle(cmd(2), state(1)).events[0].payload).toEqual({party: 'p1', hours: 2});
  });

  it('rule is 1, Santa sends 1 again: no event', () => {
    expect(handle(cmd(1), state(1)).events).toEqual([]);
  });

  it('rule is 1, Santa sends 0: switches off', () => {
    expect(handle(cmd(0), state(1)).events[0].payload).toEqual({party: 'p1', hours: 0});
  });

  it('hours 1.5 is accepted', () => {
    expect(handle(cmd(1.5), state()).events[0].payload).toEqual({party: 'p1', hours: 1.5});
  });

  it('hours 0, no rule yet', () => {
    expect(handle(cmd(0), state()).events[0].payload).toEqual({party: 'p1', hours: 0});
  });

  it.each([-1, '1', null, undefined, NaN, Infinity])('hours %s is rejected: invalid-hours', (h) => {
    expect(() => handle(cmd(h), state())).toThrow('invalid-hours');
  });

  it('party not started is rejected', () => {
    expect(() => handle(cmd(1), notStarted)).toThrow('party-not-started');
  });

  it('prepare + handle: stored 1 then 1 again yields no event, 2 yields event', async () => {
    const started = messageFactory().makeNamedEvent<PartyStarted>('AdventVibes.PartyStarted', {party: 'p1', name: 'Party'}, {});
    const set = messageFactory().makeNamedEvent<EarlyBirdsRuleSet>('AdventVibes.EarlyBirdsRuleSet', {party: 'p1', hours: 1}, {});
    const other = messageFactory().makeNamedEvent<EarlyBirdsRuleSet>('AdventVibes.EarlyBirdsRuleSet', {party: 'p2', hours: 9}, {});
    const {services} = await makeSeededEventStore('advent_vibes_stream', [started, set, other], SERVICE_KEY_EVENT_STORE);
    const s = await prepare(cmd(1), services);
    expect(s).toEqual({party: 'p1', hours: 1});
    expect(handle(cmd(1), s).events).toEqual([]);
    expect(handle(cmd(2), s).events).toHaveLength(1);
  });

  it('prepare: party not started', async () => {
    const {services} = await makeSeededEventStore('advent_vibes_stream', [], SERVICE_KEY_EVENT_STORE);
    expect(await prepare(cmd(1), services)).toEqual({party: undefined, hours: undefined});
  });
});
