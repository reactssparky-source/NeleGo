import { tr, useLanguage } from "./i18n";
/** Page assembly: read this file first, then open an individual section. */
import TimeWalk from "./sections/TimeWalk";
import PortalIndex from "./components/PortalIndex";
import type { Destination } from "./types/destination";
import { useNeleGo } from "./hooks/useNeleGo";
import Header from "./components/Header";
import Footer from "./components/Footer";
import Toast from "./components/Toast";
import HeroSection from "./sections/HeroSection";
import ExploreSection from "./sections/ExploreSection";
import HeritageSection from "./sections/HeritageSection";
import MapSection from "./sections/MapSection";
import CultureSection from "./sections/CultureSection";
import CareSection from "./sections/CareSection";
import ClosingSection from "./sections/ClosingSection";
import DestinationDialog from "./dialogs/DestinationDialog";
import JourneyDialog from "./dialogs/JourneyDialog";
import ObservationDialog from "./dialogs/ObservationDialog";
import StoryDialog from "./dialogs/StoryDialog";
import AboutDialog from "./dialogs/AboutDialog";
import PrivacyDialog from "./dialogs/PrivacyDialog";
import TravelChat from "./components/chat/TravelChat";
export default function App({ destinations }: { destinations: Destination[] }) {
  useLanguage();
  const model = useNeleGo({ initialDestinations: destinations });
  return (
    <>
      <a href="#explore" className="skip-link">
        {" "}
        {tr("Skip to destinations")}{" "}
      </a>
      <Header model={model} />
      <main>
        <HeroSection model={model} />
        <details className="portal-directory page-width">
          <summary>
            {" "}
            {tr("Explore NeleGo")} <span>{tr("Heritage, culture, maps and trip planning")}</span>
          </summary>
          <PortalIndex />
        </details>
        <ExploreSection model={model} />
        <HeritageSection model={model} />
        <TimeWalk model={model} />
        <MapSection model={model} />
        <CultureSection model={model} />
        <CareSection model={model} />
        <ClosingSection model={model} />
      </main>
      <Footer model={model} />
      <TravelChat
        selected={model.selected}
        places={model.all}
        onMap={(id) => {
          const p = model.all.find((p) => p.id === id);
          if (p) {
            model.setSelected(p);
            document.getElementById("map")?.scrollIntoView();
          }
        }}
        onGuide={model.openDestination}
        onStays={model.showChatStays}
      />
      <Toast model={model} />
      <DestinationDialog model={model} />
      <JourneyDialog model={model} />
      <ObservationDialog model={model} />
      <StoryDialog model={model} />
      <AboutDialog model={model} />
      <PrivacyDialog model={model} />
    </>
  );
}
