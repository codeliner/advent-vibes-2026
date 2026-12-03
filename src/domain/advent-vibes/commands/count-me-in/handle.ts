import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {GuestSignedIn, PartySlot} from "./events/guest-signed-in";
import {HandleFn} from "@lib/types/handle-fn";

export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {

  if (!state.party) {
    throw new Error('party-not-started');
  }

  // Person is already on the guest or wait list — no change
  if (state.existingSlot !== undefined) {
    return {reason: "already", events: []};
  }

  // Determine which slot to assign
  let partySlot: PartySlot;
  if (state.capacity === null) {
    // No entry rules have been set → unlimited party
    partySlot = 'nolimit';
  } else if (state.takenSlots < state.capacity) {
    // A seat is available
    partySlot = 'taken';
  } else {
    // All seats are taken → put on the waitlist
    partySlot = 'waiting';
  }

  return {
    ...(partySlot === 'waiting' ? {reason: 'waitlisted'} : {}),
    events: [
      messageFactory().makeNamedEvent<GuestSignedIn>(
        "AdventVibes.GuestSignedIn",
        {
          party: cmd.payload.party,
          person: cmd.payload.person,
          partySlot,
        },
        cmd.meta
      )
    ]
  };
}
