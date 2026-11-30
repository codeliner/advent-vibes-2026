import {Command, Event} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {SantaKnocked} from "./events/santa-knocked";

export default function handle(cmd: Command<Payload>, state: State): Event[] {
  return [
    messageFactory().makeEvent<SantaKnocked>(
      "AdventVibes.SantaKnocked",
      cmd.payload,
      cmd.meta
    )
  ]
}
