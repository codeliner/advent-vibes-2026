export type Guest = {
  readonly name: string;
  readonly party: string;
  readonly firstYesAt: string;
  readonly partySlot: "nolimit" | "taken" | "abandoned" | "waiting";
} /* Define readonly type of information */
