import {Event} from "@lib/types/message";
import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {GuestSignedIn} from "../../../../commands/count-me-in/events/guest-signed-in";
import {insertDocument} from "@lib/multi-model-store/task-factories";
import {WHO_IS_IN_COLLECTION} from "../../who-is-in";
import {whoIsInId} from "../../who-is-in-id";

export default function apply(event: Event<GuestSignedIn>, state: State): SessionTask[] {
  // Return one or more tasks to modify information
  return [
    insertDocument(
      WHO_IS_IN_COLLECTION,
      whoIsInId(event.payload.party, event.payload.person),
      event.payload
    )
  ];
}
