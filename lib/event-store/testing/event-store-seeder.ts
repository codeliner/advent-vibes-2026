/**
 * Test helper: creates an InMemoryEventStore backed by a no-op filesystem
 * and pre-seeds it with the given events under the given stream name.
 *
 * Also provides a minimal ServiceRegistry stub that maps a single service key
 * to the event store, so prepare() functions can call services.get(...).
 *
 * Usage:
 *   const { services } = await makeSeededEventStore(
 *     'my_stream',
 *     [event1, event2],
 *     'event-store'   // the service key your prepare() uses
 *   );
 */
import {InMemoryEventStore} from '@lib/event-store/in-memory-event-store';
import {NoOpFilesystem} from '@lib/filesystem/no-op-file-system';
import {ServiceRegistry} from '@lib/types/service-registry';
import {Event} from '@lib/types/message';

export async function makeSeededEventStore(
  streamName: string,
  events: Event[],
  eventStoreServiceKey: string,
): Promise<{
  eventStore: InMemoryEventStore;
  services: ServiceRegistry;
}> {
  const eventStore = new InMemoryEventStore(new NoOpFilesystem());
  await eventStore.createStream(streamName);
  if (events.length > 0) {
    await eventStore.appendTo(streamName, events, undefined, undefined, true);
  }

  const services: ServiceRegistry = {
    get: <T>(name: string): T => {
      if (name === eventStoreServiceKey) return eventStore as unknown as T;
      throw new Error(`Service "${name}" not registered in test helper`);
    },
    set: () => { /* no-op */ },
  };

  return {eventStore, services};
}
