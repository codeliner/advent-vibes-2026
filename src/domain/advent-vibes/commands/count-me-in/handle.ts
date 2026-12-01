import {Command, Event} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {GuestSignedIn} from "./events/guest-signed-in";

export default function handle(cmd: Command<Payload>, state: State): Event[] | string {

  if(!state.party) {
    throw new Error('party-not-started');
  }

  if(state.guests.includes(cmd.payload.person)) {
    return "already";
  }

  return [
    messageFactory().makeEvent<GuestSignedIn>(
      "AdventVibes.GuestSignedIn",
      cmd.payload,
      cmd.meta
    )
  ]
}
