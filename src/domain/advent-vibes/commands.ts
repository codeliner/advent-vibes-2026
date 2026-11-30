import {CommandRegistry} from "@lib/types/command-registry";
import prepareKnock from "./commands/knock/prepare";
import handleKnock from "./commands/knock/handle";

export const commands: CommandRegistry = {
  // Register commands here
  "AdventVibes.Knock": {
    prepare: prepareKnock,
    exec: handleKnock
  },
};
