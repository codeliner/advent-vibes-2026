import {NamedEvent} from "@lib/types/message";

export type PartySlot = 'nolimit' | 'taken' | 'waiting';

export const DEFAULT_PARTY_SLOT: PartySlot = 'nolimit';

export type GuestSignedIn = NamedEvent<'AdventVibes.GuestSignedIn', {
  party: string;
  person: string;
  /**
   * Optional for backwards compatibility: events recorded before entry rules
   * were introduced have no partySlot. A missing value means "nolimit".
   */
  partySlot?: PartySlot;
}>;
