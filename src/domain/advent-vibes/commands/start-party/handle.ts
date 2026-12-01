import {Command, Event} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {PartyStarted} from "./events/party-started";

export default function handle(cmd: Command<Payload>, state: State): Event[] | string {
  if (state.openParties.includes(cmd.payload.party)) {
    return "already";
  }

  return [
    messageFactory().makeEvent<PartyStarted>(
      "AdventVibes.PartyStarted",
      cmd.payload,
      cmd.meta
    )
  ]
}
