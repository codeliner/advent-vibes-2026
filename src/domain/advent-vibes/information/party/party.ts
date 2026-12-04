export const PARTY_COLLECTION = 'parties';

export type Party = {
  readonly party: string;
  readonly name: string;
  readonly capacity?: number;
  readonly closesAt?: string;
  readonly venue?: string;
  readonly revealAt?: string;
  // Head start for early birds in hours from the latest EarlyBirdsRuleSet; 0 = off; absent until the rule was set
  readonly earlyBirdRule?: number;
} /* Define readonly type of information */
