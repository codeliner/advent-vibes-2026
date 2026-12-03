import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {GuestSignedOut} from "../../../../commands/change-my-mind/events/guest-signed-out";
import {updateDocument} from "@lib/multi-model-store/task-factories";
import {Guest, GUEST_COLLECTION, guestId} from "../../../guest/guest";

export default function apply(event: GuestSignedOut, state: State): SessionTask[] {
  const {party, person} = event.payload;

  // Guest is not on the list: nothing to update (updateDocument on a missing doc would roll back the commit)
  if (!state.existingGuest) {
    return [];
  }

  // Stays on the list, so firstYesAt survives if the guest comes back
  const tasks: SessionTask[] = [
    updateDocument<Guest>(GUEST_COLLECTION, guestId(party, person), {partySlot: 'abandoned'})
  ];

  // Released slot goes to the first guest on the waitlist
  if (state.promotedGuest) {
    tasks.push(
      updateDocument<Guest>(GUEST_COLLECTION, guestId(party, state.promotedGuest.name), {partySlot: 'taken'})
    );
  }

  return tasks;
}
