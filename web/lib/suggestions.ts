/** Four things to ask Genie. "The usual" needs a past order and "Track" needs one on the way. */
export function suggestions(hasOrdered: boolean, orderOnTheWay: boolean): string[] {
  return [
    "Something spicy under ₹300, quick",
    hasOrdered ? "Get me the usual" : "Something healthy for lunch",
    "Dinner for two, no dairy",
    orderOnTheWay ? "Track my order" : "What's the fastest place near me?",
  ];
}
