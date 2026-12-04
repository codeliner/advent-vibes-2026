import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {VenueSet} from "../../../../commands/set-venue/events/venue-set";
import {updateDocument} from "@lib/multi-model-store/task-factories";
import {Party, PARTY_COLLECTION} from "../../party";

export default function apply(event: VenueSet, state: State): SessionTask[] {
  // Return one or more tasks to modify information
  return [
    updateDocument<Party>(
      PARTY_COLLECTION,
      event.payload.party,
      {
        venue: event.payload.venue,
        revealAt: event.payload.revealAt,
      }
    )
  ];
}
