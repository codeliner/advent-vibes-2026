import {EventRegistry} from "@lib/types/event-registry";

import prepareWhoIsInGuestSignedIn from "./information/who-is-in/projection/guest-signed-in/prepare";
import prepareWhoIsInGuestSignedOut from "./information/who-is-in/projection/guest-signed-out/prepare";
import preparePartyPartyStarted from "./information/party/projection/party-started/prepare";
import preparePartyEntryRulesSet from "./information/party/projection/entry-rules-set/prepare";
import applyWhoIsInGuestSignedIn from "./information/who-is-in/projection/guest-signed-in/apply";
import applyWhoIsInGuestSignedOut from "./information/who-is-in/projection/guest-signed-out/apply";
import applyPartyPartyStarted from "./information/party/projection/party-started/apply";
import applyPartyEntryRulesSet from "./information/party/projection/entry-rules-set/apply";

export const events: EventRegistry = {
  "AdventVibes.EntryRulesSet": {
    apply: [
      {
        information: "AdventVibes.Party",
        inline: true,
        addsTodoJob: false,
        prepare: preparePartyEntryRulesSet,
        exec: applyPartyEntryRulesSet
      }
    ],
    automate: []
  },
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
  }
};