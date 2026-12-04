export type State = {
  party: string | undefined;
  // venue currently in effect (latest VenueSet); undefined if never set
  venue: string | undefined;
  // revealAt currently in effect (latest VenueSet); undefined if never set
  revealAt: string | undefined;
}
