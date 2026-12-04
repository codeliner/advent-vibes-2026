export type SignedInGuest = {
  readonly person: string;
  /** createdAt of the first GuestSignedIn of this person */
  readonly firstYesAt: string;
  /** true if the person's latest event is GuestSignedOut (changed their mind) */
  readonly signedOut: boolean;
}

export type State = {
  /**
   * Everyone who ever signed in to the party, signed-out guests included.
   * Ordered by firstYesAt (first sign-in first).
   * Empty if the entry rules are not set for the first time (nothing to build).
   */
  readonly guests: ReadonlyArray<SignedInGuest>;
  /**
   * Changed rules only: taken guests who lose their slot because capacity was reduced.
   * Latest firstYesAt first, checked-in guests excluded (they keep their slot). Empty if nothing to demote.
   */
  readonly guestsToWait: ReadonlyArray<string>;
  /**
   * Changed rules only: waiting guests who get a slot because capacity was increased.
   * Oldest firstYesAt first, at most as many as there are free slots. Empty if nothing to promote.
   */
  readonly guestsToPromote: ReadonlyArray<string>;
}
