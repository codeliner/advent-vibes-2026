import {Command, Event} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {ServiceRegistry} from "@lib/types/service-registry";
import {PartyStarted} from "../start-party/events/party-started";
import {EventStore} from "@lib/event-store/event-store";
import {SERVICE_KEY_EVENT_STORE} from "../../services";
import {GuestSignedIn} from "./events/guest-signed-in";
import {MatchOperator} from "@lib/event-store/event-matcher";
import {GuestSignedOut} from "../change-my-mind/events/guest-signed-out";

export default async function prepare(cmd: Command<Payload>, services: ServiceRegistry): Promise<State> {
  const es = services.get<EventStore>(SERVICE_KEY_EVENT_STORE);

  const events = await es.load<PartyStarted | GuestSignedIn>(
    'advent_vibes_stream',
    {
      '$eventName': {
        evtProp: "name",
        val: ['AdventVibes.PartyStarted', 'AdventVibes.GuestSignedIn', 'AdventVibes.GuestSignedOut'],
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
    guests: []
  }

  for await (const e of events) {
    if (e.name === 'AdventVibes.PartyStarted') {
      state.party = e.payload.party;
    } else if (e.name === 'AdventVibes.GuestSignedIn') {
      state.guests.push((e as Event<GuestSignedIn>).payload.person);
    } else if (e.name === 'AdventVibes.GuestSignedOut') {
      state.guests = state.guests.filter(g => g !== (e as Event<GuestSignedOut>).payload.person);
    }
  }

  return state;
}
