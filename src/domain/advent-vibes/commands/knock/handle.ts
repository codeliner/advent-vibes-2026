import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {SantaKnocked} from "./events/santa-knocked";
import {HandleFn} from "@lib/types/handle-fn";

export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {
  return {events: [
    messageFactory().makeEvent<SantaKnocked['payload']>(
      "AdventVibes.SantaKnocked",
      cmd.payload,
      cmd.meta
    )
  ]}
}
