export const PARTY_COLLECTION = 'parties';

export type Party = {
  readonly party: string;
  readonly name: string;
  readonly capacity?: number;
  readonly closesAt?: string;
  readonly venue?: string;
  readonly revealAt?: string;
} /* Define readonly type of information */
