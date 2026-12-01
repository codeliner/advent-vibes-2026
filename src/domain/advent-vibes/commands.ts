import {CommandRegistry} from "@lib/types/command-registry";
import prepareKnock from "./commands/knock/prepare";
import handleKnock from "./commands/knock/handle";
import prepareStartParty from "./commands/start-party/prepare";
import handleStartParty from "./commands/start-party/handle";

export const commands: CommandRegistry = {
  // Register commands here
  "AdventVibes.Knock": {
    prepare: prepareKnock,
    exec: handleKnock
  },
  "AdventVibes.StartParty": {
    prepare: prepareStartParty,
    exec: handleStartParty
  },
};
