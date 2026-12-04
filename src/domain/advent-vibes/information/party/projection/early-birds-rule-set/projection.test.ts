import {describe, it, expect, beforeAll} from 'vitest';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {isUpdateDocumentTask, SessionTask, UpdateDocumentTask} from '@lib/multi-model-store/session';
import {InMemoryMultiModelStore} from '@lib/multi-model-store/in-memory-multi-model-store';
import {InMemoryEventStore} from '@lib/event-store/in-memory-event-store';
import {InMemoryDocumentStore} from '@lib/document-store/in-memory-document-store';
import {NoOpFilesystem} from '@lib/filesystem/no-op-file-system';
import {EarlyBirdsRuleSet} from '../../../../commands/set-early-birds/events/early-birds-rule-set';
import {Party, PARTY_COLLECTION} from '../../party';
import prepare from './prepare';
import apply from './apply';
import applyVenueSet from '../venue-set/apply';
import {VenueSet} from '../../../../commands/set-venue/events/venue-set';

class FixedClock implements SystemClock {
  now(): Date { return new Date('2026-12-01T18:00:00.000Z'); }
}
let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => initializeMessageFactory(new FixedClock(), new CounterUuidGenerator()));

const ruleSet = (hours: number, party = 'p1') =>
  messageFactory().makeNamedEvent<EarlyBirdsRuleSet>('AdventVibes.EarlyBirdsRuleSet', {party, hours}, {});

async function tasksFor(event: EarlyBirdsRuleSet): Promise<SessionTask[]> {
  return apply(event, await prepare(event, {} as any));
}

async function project(event: EarlyBirdsRuleSet): Promise<UpdateDocumentTask> {
  const tasks = await tasksFor(event);
  expect(tasks).toHaveLength(1);
  expect(isUpdateDocumentTask(tasks[0])).toBe(true);
  return tasks[0] as UpdateDocumentTask;
}

describe('Party projection on EarlyBirdsRuleSet', () => {
  it.each([
    ['first Early Birds Rule Set, hours 1', 1],
    ['second event with hours 2', 2],
    ['event with hours 1.5', 1.5],
    ['event with hours 0 after 1: 0 is stored as 0', 0],
  ])('%s: party has earlyBirdRule = hours', async (_t, hours) => {
    const t = await project(ruleSet(hours));
    expect(t.collectionName).toBe(PARTY_COLLECTION);
    expect(t.docId).toBe('p1');
    expect(t.doc).toEqual({earlyBirdRule: hours});
  });

  it('only earlyBirdRule is written: name, capacity, closesAt, venue, revealAt stay unchanged', async () => {
    const t = await project(ruleSet(1));
    for (const prop of ['name', 'capacity', 'closesAt', 'venue', 'revealAt', 'party']) {
      expect(t.doc).not.toHaveProperty(prop);
    }
  });

  it('targets the party of the event', async () => {
    expect((await project(ruleSet(1, 'p2'))).docId).toBe('p2');
  });

  it('replay: same event gives equal tasks', async () => {
    const e = ruleSet(2);
    expect(await tasksFor(e)).toEqual(await tasksFor(e));
  });

  describe('against the store', () => {
    async function setup() {
      const ds = new InMemoryDocumentStore(new NoOpFilesystem());
      const ms = new InMemoryMultiModelStore(new InMemoryEventStore(new NoOpFilesystem()), ds);
      await ds.addDoc(PARTY_COLLECTION, 'p1', {
        party: 'p1', name: "Santa's Party", capacity: 30, closesAt: '2026-12-24T20:00:00Z'
      } as Party);
      return {ms, ds};
    }

    async function commit(ms: InMemoryMultiModelStore, tasks: SessionTask[]) {
      const session = ms.beginSession();
      session.pushTasks(tasks);
      await ms.commitSession(session);
    }

    it('rule set before any Venue Set: earlyBirdRule set, no venue or revealAt, rest unchanged', async () => {
      const {ms, ds} = await setup();
      await commit(ms, await tasksFor(ruleSet(1)));
      const doc = await ds.getDoc<Party>(PARTY_COLLECTION, 'p1');
      expect(doc).toEqual({party: 'p1', name: "Santa's Party", capacity: 30, closesAt: '2026-12-24T20:00:00Z', earlyBirdRule: 1});
    });

    it('latest event replaces the previous value', async () => {
      const {ms, ds} = await setup();
      await commit(ms, await tasksFor(ruleSet(1)));
      await commit(ms, await tasksFor(ruleSet(0)));
      expect((await ds.getDoc<Party>(PARTY_COLLECTION, 'p1'))?.earlyBirdRule).toBe(0);
    });

    it('rule set, then Venue Set: earlyBirdRule unchanged', async () => {
      const {ms, ds} = await setup();
      await commit(ms, await tasksFor(ruleSet(1)));
      const venueSet = messageFactory().makeNamedEvent<VenueSet>(
        'AdventVibes.VenueSet', {party: 'p1', venue: 'the old mill', revealAt: '2026-12-24T18:00:00Z'}, {});
      await commit(ms, applyVenueSet(venueSet, {}));
      expect(await ds.getDoc<Party>(PARTY_COLLECTION, 'p1')).toMatchObject({
        earlyBirdRule: 1, venue: 'the old mill', revealAt: '2026-12-24T18:00:00Z'
      });
    });

    it('rule never set: earlyBirdRule not present', async () => {
      const {ms, ds} = await setup();
      expect(await ds.getDoc<Party>(PARTY_COLLECTION, 'p1')).not.toHaveProperty('earlyBirdRule');
    });
  });
});
