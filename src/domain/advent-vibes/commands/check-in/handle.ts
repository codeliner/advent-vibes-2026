import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {HandleFn} from "@lib/types/handle-fn";
import {GuestCheckedIn} from "./events/guest-checked-in";

export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {
  // Never signed up, or changed their mind: nobody expects this person
  if (state.existingSlot === undefined) {
    throw new Error('not-in');
  }

  // Signed up, but only on the waitlist: no spot to check in for
  if (state.existingSlot === 'waiting') {
    throw new Error('waitlisted');
  }

  // Already checked in: idempotent, nothing new happened
  if (state.checkedIn) {
    return {events: []};
  }

  return {
    events: [
      messageFactory().makeNamedEvent<GuestCheckedIn>(
        "AdventVibes.GuestCheckedIn",
        {party: cmd.payload.party, person: cmd.payload.person},
        cmd.meta
      )
    ]
  };
}
