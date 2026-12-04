import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {EntryRulesSet} from "../../../../commands/set-entry-rules/events/entry-rules-set";
import {updateDocument, upsertDocument} from "@lib/multi-model-store/task-factories";
import {Guest, GUEST_COLLECTION, guestId, PartySlot} from "../../../guest/guest";

export default function apply(event: EntryRulesSet, state: State): SessionTask[] {
  const {party, newCapacity} = event.payload;

  // Changed entry rules ("Updated Guest List" slice): only taken/waiting guests are touched, firstYesAt never changes
  if (event.payload.oldCapacity !== undefined) {
    return [
      ...state.guestsToWait.map(person => updateDocument<Guest>(GUEST_COLLECTION, guestId(party, person), {partySlot: 'waiting'})),
      ...state.guestsToPromote.map(person => updateDocument<Guest>(GUEST_COLLECTION, guestId(party, person), {partySlot: 'taken'})),
    ];
  }

  let spotsLeft = newCapacity;

  // state.guests is ordered by firstYesAt: first signed in get the slots, the rest is waiting
  return [...state.guests]
    .sort((a, b) => a.firstYesAt.localeCompare(b.firstYesAt))
    .map(guest => {
      let partySlot: PartySlot;

      if (guest.signedOut) {
        // Signed in once, but changed their mind. Stays on the list, so firstYesAt is not lost
        partySlot = 'abandoned';
      } else if (spotsLeft > 0) {
        spotsLeft--;
        partySlot = 'taken';
      } else {
        partySlot = 'waiting';
      }

      return upsertDocument<Guest>(
        GUEST_COLLECTION,
        guestId(party, guest.person),
        {
          name: guest.person,
          party,
          firstYesAt: guest.firstYesAt,
          partySlot,
          checkedIn: false,
        }
      );
    });
}
