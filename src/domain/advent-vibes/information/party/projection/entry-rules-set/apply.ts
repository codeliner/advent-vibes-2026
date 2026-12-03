import {Event} from "@lib/types/message";
import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {EntryRulesSet} from "../../../../commands/set-entry-rules/events/entry-rules-set";
import {updateDocument} from "@lib/multi-model-store/task-factories";
import {Party, PARTY_COLLECTION} from "../../party";
import {DocIdFilter} from "@lib/document-store/filter/DocIdFilter";

export default function apply(event: Event<EntryRulesSet>, state: State): SessionTask[] {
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
