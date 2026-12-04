import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {ServiceRegistry} from "@lib/types/service-registry";
import {EventStore} from "@lib/event-store/event-store";
import {SERVICE_KEY_EVENT_STORE} from "../../services";
import {PartyStarted} from "../start-party/events/party-started";
import {MatchOperator} from "@lib/event-store/event-matcher";
import {EarlyBirdsRuleSet} from "./events/early-birds-rule-set";

export default async function prepare(cmd: Command<Payload>, services: ServiceRegistry): Promise<State> {
  const es = services.get<EventStore>(SERVICE_KEY_EVENT_STORE);

  const events = await es.load<PartyStarted | EarlyBirdsRuleSet>(
    'advent_vibes_stream',
    {
      '$eventName': {
        evtProp: "name",
        val: ['AdventVibes.PartyStarted', 'AdventVibes.EarlyBirdsRuleSet'],
        op: MatchOperator.EQ
      },
      'party': {
        evtProp: "payload",
        val: cmd.payload.party,
        op: MatchOperator.EQ
      }
    }
  );

  const state: State = {party: undefined, hours: undefined};

  for await (const e of events) {
    switch (e.name) {
      case 'AdventVibes.PartyStarted':
        state.party = e.payload.party;
        break;
      case 'AdventVibes.EarlyBirdsRuleSet':
        // latest event wins
        state.hours = e.payload.hours;
        break;
    }
  }

  return state;
}
