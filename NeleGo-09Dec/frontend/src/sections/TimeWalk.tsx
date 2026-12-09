import { useState, useRef, useEffect, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronsLeftRight } from "lucide-react";
import type { AppModel } from "../hooks/useNeleGo";
import { t, tr } from "../i18n";

const stops = [
  {
    id: "pattadakal",
    date: ["7th–8th c.", "7–8ನೇ ಶತಮಾನ"],
    title: ["Two ways to build a tower", "ಗೋಪುರಗಳ ಎರಡು ಶೈಲಿಗಳು"],
    text: [
      "Stand in the temple group at Pattadakal and follow the rooflines. Some curve upwards, others rise in steps. Under the Chalukyas, builders drew on traditions from both northern and southern India here.",
      "ಪಟ್ಟದಕಲ್ಲಿನ ದೇವಾಲಯಗಳ ಶಿಖರಗಳನ್ನು ಗಮನಿಸಿ. ಕೆಲವು ಬಾಗುತ್ತಾ ಮೇಲೇರಿದರೆ ಇನ್ನು ಕೆಲವು ಮೆಟ್ಟಿಲಿನಂತೆ ಏರುತ್ತವೆ. ಚಾಲುಕ್ಯರ ಕಾಲದಲ್ಲಿ ಉತ್ತರ ಮತ್ತು ದಕ್ಷಿಣ ಭಾರತದ ಶೈಲಿಗಳು ಇಲ್ಲಿ ಒಂದಾದವು.",
    ],
    url: "https://whc.unesco.org/en/list/239/",
  },
  {
    id: "belur",
    date: ["12th–13th c.", "12–13ನೇ ಶತಮಾನ"],
    title: ["A story at your feet", "ಕಾಲಡಿಯಲ್ಲೇ ಒಂದು ಕಥೆ"],
    text: [
      "At Belur and Halebidu, Hoysala sculptors filled the temple walls with bands of carving. Start low. Follow a row of elephants around a corner and notice how each animal moves a little differently.",
      "ಬೇಲೂರು ಮತ್ತು ಹಳೇಬೀಡಿನ ದೇವಾಲಯಗಳ ಗೋಡೆಗಳ ಮೇಲೆ ಹೊಯ್ಸಳ ಶಿಲ್ಪಿಗಳು ಸಾಲುಸಾಲಾಗಿ ಕಥೆಗಳನ್ನು ಕೆತ್ತಿದ್ದಾರೆ. ಕೆಳಗಿನ ಆನೆಗಳ ಸಾಲನ್ನು ಗಮನಿಸಿ. ಪ್ರತಿ ಆನೆಯ ಭಂಗಿಯೂ ಕೊಂಚ ಬೇರೆ.",
    ],
    url: "https://whc.unesco.org/en/list/1670/",
  },
  {
    id: "hampi",
    date: ["14th–16th c.", "14–16ನೇ ಶತಮಾನ"],
    title: ["A city beyond the chariot", "ಕಲ್ಲಿನ ರಥದಾಚೆ ಒಂದು ನಗರ"],
    text: [
      "The stone chariot is a small part of a much bigger picture. Hampi was the capital of Vijayanagara. Look past the shrines to the long market streets and imagine a city trading beside the Tungabhadra.",
      "ಕಲ್ಲಿನ ರಥ ಹಂಪಿಯ ಒಂದು ಸಣ್ಣ ಭಾಗವಷ್ಟೇ. ವಿಜಯನಗರ ಸಾಮ್ರಾಜ್ಯದ ರಾಜಧಾನಿಯಾಗಿದ್ದ ಇಲ್ಲಿ ದೇವಾಲಯಗಳಾಚೆ ಉದ್ದನೆಯ ಮಾರುಕಟ್ಟೆ ಬೀದಿಗಳಿವೆ. ತುಂಗಭದ್ರೆಯ ದಡದಲ್ಲಿ ನಡೆಯುತ್ತಿದ್ದ ವ್ಯಾಪಾರವನ್ನು ಕಲ್ಪಿಸಿಕೊಳ್ಳಿ.",
    ],
    url: "https://whc.unesco.org/en/list/241/",
  },
  {
    id: "gol-gumbaz",
    date: ["17th c.", "17ನೇ ಶತಮಾನ"],
    title: ["Under a single dome", "ಒಂದೇ ಗುಮ್ಮಟದ ಕೆಳಗೆ"],
    text: [
      "In Vijayapura, the tomb of Mohammed Adil Shah draws the eye upwards. The great dome of Gol Gumbaz sits between four corner towers. Look for the open arches that repeat on each level of the towers.",
      "ವಿಜಯಪುರದ ಗೋಲ್ ಗುಂಬಜ್ ಮೊಹಮ್ಮದ್ ಆದಿಲ್ ಶಾಹನ ಸಮಾಧಿ. ನಾಲ್ಕು ಮೂಲೆಗಳ ಗೋಪುರಗಳ ನಡುವೆ ಬೃಹತ್ ಗುಮ್ಮಟವಿದೆ. ಗೋಪುರಗಳ ಪ್ರತಿ ಹಂತದಲ್ಲೂ ಮರುಕಳಿಸುವ ಕಮಾನುಗಳನ್ನು ಗಮನಿಸಿ.",
    ],
    url: "https://vijayapura.nic.in/en/tourist-place/gol-gumbaz/",
  },
  {
    id: "mysuru-palace",
    date: ["1897–1912", "1897–1912"],
    title: ["A new skyline for Mysuru", "ಮೈಸೂರಿಗೆ ಹೊಸ ಅರಮನೆ"],
    text: [
      "The palace you see today took shape between 1897 and 1912. Architect Henry Irwin’s design brought arches, towers and domes together. The photograph of the earlier palace shows just how much the outline changed.",
      "ಇಂದಿನ ಮೈಸೂರು ಅರಮನೆ 1897ರಿಂದ 1912ರ ನಡುವೆ ನಿರ್ಮಾಣವಾಯಿತು. ಹೆನ್ರಿ ಇರ್ವಿನ್ ಅವರ ವಿನ್ಯಾಸದಲ್ಲಿ ಕಮಾನುಗಳು, ಗೋಪುರಗಳು ಮತ್ತು ಗುಮ್ಮಟಗಳು ಒಂದಾಗಿವೆ. ಹಿಂದಿನ ಅರಮನೆಯ ಚಿತ್ರದಲ್ಲಿ ಈ ವ್ಯತ್ಯಾಸ ಸ್ಪಷ್ಟವಾಗಿ ಕಾಣುತ್ತದೆ.",
    ],
    url: "https://mysore.nic.in/en/tourist-place/mysuru-palace/",
  },
];
const pairs = [
  {
    id: "hampi",
    label: ["Stone chariot, Hampi", "ಕಲ್ಲಿನ ರಥ, ಹಂಪಿ"],
    year: ["1856", "1856"],
    file: "vittala-1856",
    credit: "A. J. Greenlaw",
    page: "Garuda_Temple,_Maha_Mandapa_and_Eastern_Gopura,_Vitthala_Temple_Complex_1856_photo.jpg",
    note: [
      "Find the wheels in the old courtyard. In the more recent view, the photographer has stepped closer to the same stone shrine.",
      "ಹಳೆಯ ಅಂಗಳದ ಚಿತ್ರದಲ್ಲಿ ರಥದ ಚಕ್ರಗಳನ್ನು ಹುಡುಕಿ. ಇತ್ತೀಚಿನ ಚಿತ್ರದಲ್ಲಿ ಅದೇ ಶಿಲಾರಥವನ್ನು ಹತ್ತಿರದಿಂದ ನೋಡಬಹುದು.",
    ],
  },
  {
    id: "virupaksha-temple-hampi",
    label: ["Virupaksha Temple", "ವಿರೂಪಾಕ್ಷ ದೇವಾಲಯ"],
    year: ["1856", "1856"],
    file: "virupaksha-1856",
    credit: "A. J. Greenlaw",
    page: "Virupaksha_Temple_Complex_1856_photo.jpg",
    note: [
      "Look for the stepped silhouette of the temple gateway. Use it as a landmark to explore the two views of the complex.",
      "ದೇವಾಲಯದ ಗೋಪುರದ ಮೆಟ್ಟಿಲಿನಂತಹ ಆಕಾರವನ್ನು ಗುರುತಿಸಿ. ಅದನ್ನು ಆಧಾರವಾಗಿಟ್ಟುಕೊಂಡು ಎರಡೂ ದೃಶ್ಯಗಳನ್ನು ಹೋಲಿಸಿ.",
    ],
  },
  {
    id: "mysuru-palace",
    label: ["Mysuru Palace", "ಮೈಸೂರು ಅರಮನೆ"],
    year: ["c. 1880s", "ಸುಮಾರು 1880ರ ದಶಕ"],
    file: "old-palace-1880s",
    credit: "Wikimedia Commons",
    page: "%22The_Old_Palace,_Mysore,%22_a_photo_by_Nicholson_%26_Son,_Madras,_c.1880%27s.jpg",
    note: [
      "These are different buildings on the palace site. Compare the long shaded veranda of the earlier palace with the domes of the present one.",
      "ಒಂದೇ ಸ್ಥಳದಲ್ಲಿ ಬೇರೆ ಬೇರೆ ಕಾಲದಲ್ಲಿದ್ದ ಎರಡು ಅರಮನೆಗಳಿವು. ಹಳೆಯ ಅರಮನೆಯ ಉದ್ದನೆಯ ಜಗಲಿಯನ್ನು ಇಂದಿನ ಅರಮನೆಯ ಗುಮ್ಮಟಗಳೊಂದಿಗೆ ಹೋಲಿಸಿ.",
    ],
  },
];
const say = (s: string[]) => t(s[0], s[1]);
export default function TimeWalk({ model }: { model: AppModel }) {
  const rail = useRef<HTMLDivElement>(null);
  const [era, setEra] = useState(0),
    [pair, setPair] = useState(0),
    [gallery, setGallery] = useState(false);
  const [split, setSplit] = useState(false),
    [reveal, setReveal] = useState(50);
  const available = stops.filter((s) => model.all.some((p) => p.id === s.id)),
    photos = pairs.filter((s) => model.all.some((p) => p.id === s.id));
  const stop = available[era] || available[0],
    item = photos[pair] || photos[0];
  useEffect(() => {
    const row = rail.current,
      active = row?.children.namedItem("period-" + era) as HTMLElement | undefined;
    if (row && active && row.scrollWidth > row.clientWidth) {
      row.scrollLeft +=
        active.getBoundingClientRect().left -
        row.getBoundingClientRect().left -
        (row.clientWidth - active.clientWidth) / 2;
    }
  }, [era, gallery]);
  if (!stop) return null;
  const compare = gallery && !!item;
  const place = model.all.find((p) => p.id === (compare ? item.id : stop.id))!;
  const photoIndex = photos.findIndex((p) => p.id === stop.id);
  function showPhoto(i: number) {
    setPair(i);
    setReveal(50);
    setGallery(true);
  }
  return (
    <section id="timewalk" className="time-walk page-width" aria-labelledby="time-title">
      <div className="walk-head">
        <div>
          <span className="eyebrow">{t("FROM THE ARCHIVE", "ದಾಖಲೆಗಳಿಂದ")}</span>
          <h2 id="time-title">{t("Karnataka, through time.", "ಕಾಲದ ಹಾದಿಯಲ್ಲಿ ಕರ್ನಾಟಕ")}</h2>
        </div>
        <div className="museum-switch" role="group" aria-label={t("View history", "ಇತಿಹಾಸ ನೋಡಿ")}>
          <button aria-pressed={!compare} onClick={() => setGallery(false)}>
            {t("Timeline", "ಕಾಲರೇಖೆ")}
          </button>
          {photos.length > 0 && (
            <button aria-pressed={compare} onClick={() => showPhoto(pair)}>
              {t("Then & now", "ಅಂದು ಮತ್ತು ಇಂದು")}
            </button>
          )}
        </div>
      </div>
      {!compare ? (
        <>
          <p className="walk-intro">
            {t(
              "Choose a period to see what people built and what to look for on your visit.",
              "ಕಾಲಘಟ್ಟವನ್ನು ಆರಿಸಿ. ಆಗ ಏನು ನಿರ್ಮಿಸಿದರು ಹಾಗೂ ಭೇಟಿಯ ವೇಳೆ ಏನನ್ನು ಗಮನಿಸಬಹುದು ಎಂದು ತಿಳಿಯಿರಿ.",
            )}
          </p>
          <div className="time-rail" ref={rail}>
            {available.map((s, i) => (
              <button
                id={"period-" + i}
                key={s.id}
                aria-pressed={era === i}
                onClick={() => setEra(i)}
              >
                <span>{say(s.date)}</span>
                <strong>{tr(model.all.find((p) => p.id === s.id)!.name)}</strong>
              </button>
            ))}
          </div>
          <div className="time-scene" aria-live="polite">
            <img
              key={place.id}
              loading="lazy"
              src={place.image}
              alt={t(place.imageAlt, tr(place.name))}
            />
            <div className="time-story">
              <span className="eyebrow">
                {tr(place.district)} · {say(stop.date)}
              </span>
              <h3>{say(stop.title)}</h3>
              <p>{say(stop.text)}</p>
              <div className="walk-actions">
                <button onClick={() => model.openDestination(place.id)}>
                  {t("Open guide", "ಮಾರ್ಗದರ್ಶಿ ನೋಡಿ")} <ArrowUpRight size={16} />
                </button>
                {photoIndex >= 0 && (
                  <button onClick={() => showPhoto(photoIndex)}>
                    {t("Compare photos", "ಚಿತ್ರಗಳನ್ನು ಹೋಲಿಸಿ")}
                  </button>
                )}
              </div>
              <div className="story-step">
                <a href={stop.url} rel="noreferrer" target="_blank">
                  {t("Historical source", "ಇತಿಹಾಸದ ಮೂಲ")} <ArrowUpRight size={14} />
                </a>
                <button
                  disabled={era === 0}
                  aria-label={t("Earlier period", "ಹಿಂದಿನ ಕಾಲಘಟ್ಟ")}
                  onClick={() => setEra(era - 1)}
                >
                  <ArrowLeft size={18} />
                </button>
                <span>
                  {era + 1} / {available.length}
                </span>
                <button
                  disabled={era === available.length - 1}
                  aria-label={t("Later period", "ಮುಂದಿನ ಕಾಲಘಟ್ಟ")}
                  onClick={() => setEra(era + 1)}
                >
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="photo-picks">
            {photos.map((p, i) => (
              <button key={p.id} aria-pressed={i === pair} onClick={() => showPhoto(i)}>
                {say(p.label)}
              </button>
            ))}
          </div>
          <div className="pair-caption">
            <p>
              {split
                ? t(
                    "Move the divider or use the arrow keys to reveal each view.",
                    "ಗೆರೆಯನ್ನು ಸರಿಸಿ ಅಥವಾ ಬಾಣದ ಕೀಲಿಗಳನ್ನು ಬಳಸಿ.",
                  )
                : t(
                    "Compare the two views. The photographers stood in different places.",
                    "ಎರಡು ಚಿತ್ರಗಳನ್ನು ಹೋಲಿಸಿ. ಛಾಯಾಗ್ರಾಹಕರು ಬೇರೆ ಬೇರೆ ಸ್ಥಳಗಳಿಂದ ಚಿತ್ರ ತೆಗೆದಿದ್ದಾರೆ.",
                  )}
            </p>
            <button aria-pressed={split} onClick={() => setSplit(!split)}>
              <ChevronsLeftRight size={17} />
              {split
                ? t("Side by side", "ಅಕ್ಕಪಕ್ಕದಲ್ಲಿ ನೋಡಿ")
                : t("Try the slider", "ಗೆರೆ ಸರಿಸಿ ನೋಡಿ")}
            </button>
          </div>
          <div
            className={"view-pair" + (split ? " sliding" : "")}
            style={{ "--divider": reveal + "%" } as CSSProperties}
          >
            <figure>
              <img
                src={"/images/archive/" + item.file + ".jpg"}
                alt={say(item.label) + " · " + say(item.year)}
              />
              <figcaption>
                {t("Then", "ಅಂದು")} · {say(item.year)}
              </figcaption>
            </figure>
            <figure>
              <img src={place.image} alt={t(place.imageAlt, tr(place.name))} />
              <figcaption>{t("Now · Guide photo", "ಇಂದು · ಮಾರ್ಗದರ್ಶಿಯ ಚಿತ್ರ")}</figcaption>
            </figure>
            {split && (
              <>
                <span className="view-divider">
                  <ChevronsLeftRight size={28} />
                </span>
                <input
                  aria-label={t("Reveal the older photograph", "ಹಳೆಯ ಚಿತ್ರವನ್ನು ತೋರಿಸಿ")}
                  aria-valuetext={reveal + "% " + t("historic view", "ಹಳೆಯ ನೋಟ")}
                  type="range"
                  min="0"
                  max="100"
                  value={reveal}
                  onChange={(e) => setReveal(Number(e.target.value))}
                />
              </>
            )}
          </div>
          <div className="pair-bottom">
            <div aria-live="polite">
              <h3>{say(item.label)}</h3>
              <p>{say(item.note)}</p>
            </div>
            <div className="photo-sources">
              <a
                href={"https://commons.wikimedia.org/wiki/File:" + item.page}
                target="_blank"
                rel="noreferrer"
              >
                {t("Archive", "ಹಳೆಯ ಚಿತ್ರ")} · {item.credit} <ArrowUpRight size={14} />
              </a>
              <a href="/credits" target="_blank" rel="noreferrer">
                {t("Guide photo credits", "ಇಂದಿನ ಚಿತ್ರದ ಮೂಲ")} <ArrowUpRight size={14} />
              </a>
              <button onClick={() => model.openDestination(place.id)}>
                {t("Open guide", "ಮಾರ್ಗದರ್ಶಿ ನೋಡಿ")} <ArrowUpRight size={14} />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
