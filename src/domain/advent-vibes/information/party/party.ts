export const PARTY_COLLECTION = 'parties';

export type Party = {
  readonly party: string;
  readonly name: string;
  readonly capacity?: number;
  readonly closesAt?: string;
} /* Define readonly type of information */
