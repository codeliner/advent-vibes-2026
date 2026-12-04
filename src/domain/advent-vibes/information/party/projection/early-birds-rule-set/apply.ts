import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {EarlyBirdsRuleSet} from "../../../../commands/set-early-birds/events/early-birds-rule-set";
import {updateDocument} from "@lib/multi-model-store/task-factories";
import {Party, PARTY_COLLECTION} from "../../party";

export default function apply(event: EarlyBirdsRuleSet, state: State): SessionTask[] {
  // Latest event wins: the previous value is replaced. 0 is stored as 0 (early birds off).
  // Partial update: name, capacity, closesAt, venue and revealAt stay untouched.
  return [
    updateDocument<Party>(
      PARTY_COLLECTION,
      event.payload.party,
      {
        earlyBirdRule: event.payload.hours,
      }
    )
  ];
}
