// Coordinates avoid ambiguous names and keep both ends on the selected pins.
export function googleDirections(from: [number, number], to: [number, number]) {
  return (
    "https://www.google.com/maps/dir/?" +
    new URLSearchParams({
      api: "1",
      origin: from.join(","),
      destination: to.join(","),
      travelmode: "driving",
    })
  );
}
