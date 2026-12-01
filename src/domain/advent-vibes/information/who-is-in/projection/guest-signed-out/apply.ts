import {Event} from "@lib/types/message";
import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {GuestSignedOut} from "../../../../commands/change-my-mind/events/guest-signed-out";
import {deleteDocument} from "@lib/multi-model-store/task-factories";
import {WHO_IS_IN_COLLECTION} from "../../who-is-in";
import {whoIsInId} from "../../who-is-in-id";

export default function apply(event: Event<GuestSignedOut>, state: State): SessionTask[] {
  // Return one or more tasks to modify information
  return [
    deleteDocument(
      WHO_IS_IN_COLLECTION,
      whoIsInId(event.payload.party, event.payload.person)
    )
  ];
}
