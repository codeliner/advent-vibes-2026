import {EventRegistry} from "@lib/types/event-registry";

import prepareWhoIsInGuestSignedIn from "./information/who-is-in/projection/guest-signed-in/prepare";
import preparePartyPartyStarted from "./information/party/projection/party-started/prepare";
import prepareWhoIsInGuestSignedOut from "./information/who-is-in/projection/guest-signed-out/prepare";
import applyWhoIsInGuestSignedIn from "./information/who-is-in/projection/guest-signed-in/apply";
import applyPartyPartyStarted from "./information/party/projection/party-started/apply";
import applyWhoIsInGuestSignedOut from "./information/who-is-in/projection/guest-signed-out/apply";

export const events: EventRegistry = {
  "AdventVibes.GuestSignedIn": {
    apply: [
      {
        information: "AdventVibes.WhoIsIn",
        inline: true,
        addsTodoJob: false,
        prepare: prepareWhoIsInGuestSignedIn,
        exec: applyWhoIsInGuestSignedIn
      }
    ],
    automate: []
  },
  "AdventVibes.GuestSignedOut": {
    apply: [
      {
        information: "AdventVibes.WhoIsIn",
        inline: true,
        addsTodoJob: false,
        prepare: prepareWhoIsInGuestSignedOut,
        exec: applyWhoIsInGuestSignedOut
      }
    ],
    automate: []
  },
  "AdventVibes.PartyStarted": {
    apply: [
      {
        information: "AdventVibes.Party",
        inline: true,
        addsTodoJob: false,
        prepare: preparePartyPartyStarted,
        exec: applyPartyPartyStarted
      }
    ],
    automate: []
  },
  "AdventVibes.SantaKnocked": {
    apply: [],
    automate: []
  },
  "AdventVibes.EntryRulesSet": {
    apply: [],
    automate: []
  },
};
