import {Command, Event} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {GuestSignedOut} from "./events/guest-signed-out";

export default function handle(cmd: Command<Payload>, state: State): Event[] {
  if(!state.party) {
    throw new Error('party-not-started');
  }

  if(!state.guests.includes(cmd.payload.person)) {
    throw new Error('not-in');
  }
  return [
    messageFactory().makeEvent<GuestSignedOut>(
      "AdventVibes.GuestSignedOut",
      cmd.payload,
      cmd.meta
    )
  ]
}
