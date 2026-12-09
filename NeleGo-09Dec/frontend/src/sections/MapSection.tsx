/** The map and nearby-stay comparison form one connected section. */
import type { AppModel } from "../hooks/useNeleGo";
import MapJourney from "../components/MapJourney";
export default function MapSection({ model }: { model: AppModel }) {
  return (
    <MapJourney
      key={model.stayFocusKey}
      places={model.all}
      selected={model.selected}
      onSelect={model.setSelected}
      onReport={model.openObservation}
      onOpen={model.openDestination}
      stayFocusKey={model.stayFocusKey}
    />
  );
}
