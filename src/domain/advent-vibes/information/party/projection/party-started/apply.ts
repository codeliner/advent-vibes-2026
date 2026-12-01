import {Event} from "@lib/types/message";
import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {PartyStarted} from "../../../../commands/start-party/events/party-started";
import {insertDocument} from "@lib/multi-model-store/task-factories";
import {Party, PARTY_COLLECTION} from "../../party";

export default function apply(event: Event<PartyStarted>, state: State): SessionTask[] {
  // Return one or more tasks to modify information
  return [
    insertDocument<Party>(
      PARTY_COLLECTION,
      event.payload.party,
      {
        ...event.payload,
      }
    )
  ];
}
