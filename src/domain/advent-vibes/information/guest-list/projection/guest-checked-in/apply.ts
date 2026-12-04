import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {GuestCheckedIn} from "../../../../commands/check-in/events/guest-checked-in";
import {updateDocument} from "@lib/multi-model-store/task-factories";
import {Guest, GUEST_COLLECTION, guestId} from "../../../guest/guest";

export default function apply(event: GuestCheckedIn, state: State): SessionTask[] {
  const {party, person} = event.payload;

  // Only checkedIn changes: spot and firstYesAt stay untouched. Setting true again is a no-op, so replays are safe.
  // Whether the guest may check in is decided by the Check In command, which guarantees an existing guest.
  return [
    updateDocument<Guest>(GUEST_COLLECTION, guestId(party, person), {checkedIn: true})
  ];
}
