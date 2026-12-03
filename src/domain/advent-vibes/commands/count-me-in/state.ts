import {PartySlot} from "./events/guest-signed-in";

export type State = {
  party: string | undefined;
  /** null means no entry rules have been set (unlimited capacity) */
  capacity: number | null;
  /** Number of guests currently holding a 'taken' slot */
  takenSlots: number;
  /** Current partySlot of the person issuing the command, if they already signed in */
  existingSlot: PartySlot | undefined;
}
