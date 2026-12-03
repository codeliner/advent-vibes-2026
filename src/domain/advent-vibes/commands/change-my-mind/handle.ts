import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {GuestSignedOut} from "./events/guest-signed-out";
import {HandleFn} from "@lib/types/handle-fn";

export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {
  if(!state.party) {
    throw new Error('party-not-started');
  }

  if(!state.guests.includes(cmd.payload.person)) {
    throw new Error('not-in');
  }
  return {
    events: [
      messageFactory().makeEvent<GuestSignedOut['payload']>(
        "AdventVibes.GuestSignedOut",
        cmd.payload,
        cmd.meta
      )
    ]
  }
}
