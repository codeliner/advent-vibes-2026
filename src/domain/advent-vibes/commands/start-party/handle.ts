import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {PartyStarted} from "./events/party-started";
import {HandleFn} from "@lib/types/handle-fn";

export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {
  if (state.openParties.includes(cmd.payload.party)) {
    return {events: [], reason: "already"};
  }

  return {
    events: [
      messageFactory().makeEvent<PartyStarted['payload']>(
        "AdventVibes.PartyStarted",
        cmd.payload,
        cmd.meta
      )
    ]
  }
}
