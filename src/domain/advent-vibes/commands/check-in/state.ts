import {PartySlot} from "../count-me-in/events/guest-signed-in";

export type State = {
  /** Current partySlot of the person, undefined if never signed up or signed out again */
  existingSlot: PartySlot | undefined;
  /** True if the person already checked in (and has not signed out since) */
  checkedIn: boolean;
}
