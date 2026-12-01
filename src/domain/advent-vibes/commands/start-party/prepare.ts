import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {ServiceRegistry} from "@lib/types/service-registry";
import {EventStore} from "@lib/event-store/event-store";
import {SERVICE_KEY_EVENT_STORE} from "../../services";
import {asyncIteratorToArray} from "@lib/helpers/async-iterator-to-array";
import {asyncMap} from "@lib/helpers/async-map";
import {PartyStarted} from "./events/party-started";

export default async function prepare(cmd: Command<Payload>, services: ServiceRegistry): Promise<State> {
  const es = services.get<EventStore>(SERVICE_KEY_EVENT_STORE);

  const events = await es.load<PartyStarted>(
    'advent_vibes_stream',
    {
      '$eventName': 'AdventVibes.PartyStarted'
    }
  );

  return {
    openParties: await asyncIteratorToArray(asyncMap(events, e => e.payload.party))
  };
}
