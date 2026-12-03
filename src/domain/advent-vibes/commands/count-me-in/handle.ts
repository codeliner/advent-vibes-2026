import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {GuestSignedIn} from "./events/guest-signed-in";
import {HandleFn} from "@lib/types/handle-fn";

export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {

  if(!state.party) {
    throw new Error('party-not-started');
  }

  if(state.guests.includes(cmd.payload.person)) {
    return {reason: "already", events: []};
  }

  return {
    events: [
      messageFactory().makeEvent<GuestSignedIn['payload']>(
        "AdventVibes.GuestSignedIn",
        cmd.payload,
        cmd.meta
      )
    ]
  }
}
