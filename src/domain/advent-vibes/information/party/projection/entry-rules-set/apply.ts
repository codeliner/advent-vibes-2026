import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {EntryRulesSet} from "../../../../commands/set-entry-rules/events/entry-rules-set";
import {updateDocument} from "@lib/multi-model-store/task-factories";
import {Party, PARTY_COLLECTION} from "../../party";

export default function apply(event: EntryRulesSet, state: State): SessionTask[] {
  // Return one or more tasks to modify information
  return [
    updateDocument<Party>(
      PARTY_COLLECTION,
      event.payload.party,
      {
        capacity: event.payload.newCapacity,
        closesAt: event.payload.closesAt,
      }
    )
  ];
}
