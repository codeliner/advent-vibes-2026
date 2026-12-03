export const GUEST_COLLECTION = 'guests';

/** One document per guest and party */
export const guestId = (party: string, person: string): string => `${party}-${person}`;

export type PartySlot = "nolimit" | "taken" | "abandoned" | "waiting";

export type Guest = {
  readonly name: string;
  readonly party: string;
  /** createdAt of the very first GuestSignedIn of this person. Never changes, even if the person comes back */
  readonly firstYesAt: string;
  readonly partySlot: PartySlot;
  readonly checkedIn: boolean;
}
