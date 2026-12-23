/** The delivery details typed on the profile page when the answer was "for someone else", so the next page can
 *  start from them. Kept in memory only: an address doesn't belong in a URL. */
let details: { city: string | null; address: string } | null = null;

export function keepNewPerson(d: typeof details): void {
  details = d;
}

export function newPersonDetails(): typeof details {
  return details;
}
