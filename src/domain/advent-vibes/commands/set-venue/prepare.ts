import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {ServiceRegistry} from "@lib/types/service-registry";
import {EventStore} from "@lib/event-store/event-store";
import {SERVICE_KEY_EVENT_STORE} from "../../services";
import {PartyStarted} from "../start-party/events/party-started";
import {MatchOperator} from "@lib/event-store/event-matcher";
import {VenueSet} from "./events/venue-set";

export default async function prepare(cmd: Command<Payload>, services: ServiceRegistry): Promise<State> {
  const es = services.get<EventStore>(SERVICE_KEY_EVENT_STORE);

  const events = await es.load<PartyStarted | VenueSet>(
    'advent_vibes_stream',
    {
      '$eventName': {
        evtProp: "name",
        val: ['AdventVibes.PartyStarted', 'AdventVibes.VenueSet'],
        op: MatchOperator.EQ
      },
      'party': {
        evtProp: "payload",
        val: cmd.payload.party,
        op: MatchOperator.EQ
      }
    }
  );

  const state: State = {
    party: undefined,
    venue: undefined,
    revealAt: undefined
  }

  for await (const e of events) {
    switch (e.name) {
      case 'AdventVibes.PartyStarted':
        state.party = e.payload.party;
        break;
      case 'AdventVibes.VenueSet':
        // latest event wins: it carries the venue and reveal time currently in effect
        state.venue = e.payload.venue;
        state.revealAt = e.payload.revealAt;
        break;
    }
  }

  return state;
}
