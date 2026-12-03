import {Guest} from "../../../guest/guest";

export type State = {
  /**
   * The currently stored guest of this party, if the person signed in before.
   * Undefined for a new guest.
   */
  readonly existingGuest?: Guest;
}
