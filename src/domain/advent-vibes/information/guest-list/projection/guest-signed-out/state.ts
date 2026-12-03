import {Guest} from "../../../guest/guest";

export type State = {
  /**
   * The currently stored guest who signed out.
   * Undefined if the guest is not on the list (nothing to update).
   */
  readonly existingGuest?: Guest;
  /**
   * The waiting guest who gets the released slot: the one with the earliest firstYesAt.
   * Undefined if the signed-out guest did not hold a slot ("taken") or nobody is waiting.
   */
  readonly promotedGuest?: Guest;
}
