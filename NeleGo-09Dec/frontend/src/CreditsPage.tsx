import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";

const photos = [
  [
    "Vittala Temple and the stone chariot, Hampi · 1856",
    "Alexander John Greenlaw",
    "https://commons.wikimedia.org/wiki/File:Garuda_Temple,_Maha_Mandapa_and_Eastern_Gopura,_Vitthala_Temple_Complex_1856_photo.jpg",
    "Public domain",
    "https://creativecommons.org/publicdomain/mark/1.0/",
  ],
  [
    "Virupaksha Temple, Hampi · 1856",
    "Alexander John Greenlaw",
    "https://commons.wikimedia.org/wiki/File:Virupaksha_Temple_Complex_1856_photo.jpg",
    "Public domain",
    "https://creativecommons.org/publicdomain/mark/1.0/",
  ],
  [
    "Old Palace, Mysuru · c. 1880s",
    "Photographer unconfirmed",
    "https://commons.wikimedia.org/wiki/File:%22The_Old_Palace,_Mysore,%22_a_photo_by_Nicholson_%26_Son,_Madras,_c.1880%27s.jpg",
    "Public domain",
    "https://creativecommons.org/publicdomain/mark/1.0/",
  ],

  [
    "Western Ghats / Kudremukh",
    "Pourna Rajendran",
    "https://unsplash.com/photos/0oY_ko-Kwvk",
    "Unsplash License",
    "https://unsplash.com/license",
  ],
  [
    "Hampi stone chariot",
    "Sandip Kalal",
    "https://unsplash.com/photos/vXI7KQSMGkU",
    "Unsplash License",
    "https://unsplash.com/license",
  ],
  [
    "Coorg plantation landscape",
    "Praswin Prakashan",
    "https://unsplash.com/photos/81rUmTxhPZo",
    "Unsplash License",
    "https://unsplash.com/license",
  ],
  [
    "Gokarna coastline",
    "Mudit Agarwal",
    "https://unsplash.com/photos/4ao5_8_ttCM",
    "Unsplash License",
    "https://unsplash.com/license",
  ],
  [
    "Mysuru Palace",
    "Ninan John",
    "https://unsplash.com/photos/6Qe0aOgrgQk",
    "Unsplash License",
    "https://unsplash.com/license",
  ],
  [
    "Belur temple",
    "Ajay Mishra",
    "https://unsplash.com/photos/mocAQpuRZjo",
    "Unsplash License",
    "https://unsplash.com/license",
  ],
  [
    "Badami cave approach",
    "Dr. Vallabh Kulkarni",
    "https://unsplash.com/photos/03s2Cc1_RkI",
    "Unsplash License",
    "https://unsplash.com/license",
  ],
  [
    "Pattadakal temple complex",
    "Roman Saienko",
    "https://www.pexels.com/photo/historic-temple-complex-in-pattadakal-india-31969428/",
    "Pexels License",
    "https://www.pexels.com/license/",
  ],
  [
    "Yakshagana performer",
    "TARUN RAJ BN",
    "https://unsplash.com/photos/sqcDNoIMheo",
    "Unsplash License",
    "https://unsplash.com/license",
  ],
  [
    "NeerDosa.jpg",
    "Ramuias13",
    "https://commons.wikimedia.org/wiki/File:NeerDosa.jpg",
    "CC BY-SA 4.0",
    "https://creativecommons.org/licenses/by-sa/4.0/",
  ],
];
export default function Credits() {
  const [districtPhotos, setDistrictPhotos] = useState<string[][]>([]);
  useEffect(() => {
    const c = new AbortController();
    fetch("/images/districts/credits.json", { signal: c.signal })
      .then(async (r) => (r.ok ? r.json() : []))
      .then(
        (
          rows: {
            destination: string;
            author: string;
            file: string;
            license: string;
            licenseUrl: string;
          }[],
        ) => {
          if (!c.signal.aborted)
            setDistrictPhotos(
              rows.map((p) => [p.destination, p.author, p.file, p.license, p.licenseUrl || p.file]),
            );
        },
      )
      .catch(() => {});
    return () => c.abort();
  }, []);

  return (
    <main className="credits-page page-width">
      <a href="/" className="text-button">
        <ArrowLeft size={16} />
        Back to NeleGo
      </a>
      <span className="eyebrow">THE PEOPLE BEHIND THE VIEW</span>
      <h1>
        Seen through
        <br />
        <em>someone’s eyes.</em>
      </h1>
      <p>
        With thanks to the photographers whose work brings Karnataka closer. Photographs may be
        resized, compressed and cropped to fit their frames. The credited licences apply to the
        photographs, including these presentation changes.
      </p>
      <div className="credits-list">
        {[...photos, ...districtPhotos].map(([title, author, url, license, licenseUrl]) => (
          <article key={title + url}>
            <div>
              <h2>{title}</h2>
              <p>{author}</p>
            </div>
            <div>
              <a href={url} target="_blank" rel="noreferrer">
                Original photograph <ExternalLink size={13} />
              </a>
              <a href={licenseUrl} target="_blank" rel="noreferrer">
                {license} <ExternalLink size={12} />
              </a>
            </div>
          </article>
        ))}
      </div>
      <p>
        <a href="/images/districts/credits.json">Full district photo credit manifest</a>
      </p>
      <h2>Maps, type & information</h2>
      <p>
        The{" "}
        <a href="/api/data/osm-stays.json" download>
          local stay directory extract
        </a>{" "}
        and the{" "}
        <a href="/api/data/osm-places.json" download>
          nearby places extract
        </a>{" "}
        use Karnataka map data from 3 December 2026, © OpenStreetMap contributors, under the{" "}
        <a href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database Licence</a>.
        Locations, categories and names come from community mapping. Check directly with the
        property before travel.
      </p>
      <p>
        Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
        . Mapping interface: <a href="https://leafletjs.com">Leaflet</a> (BSD-2-Clause). Type: DM
        Sans, Manrope and Noto Sans Kannada via Google Fonts; headings use the reader’s Georgia
        serif font.
      </p>
      <p>
        Travel and heritage information is independently summarised from{" "}
        <a href="https://karnatakatourism.org/">Karnataka Tourism</a>, the{" "}
        <a href="https://whc.unesco.org/">UNESCO World Heritage Centre</a> and{" "}
        <a href="https://culture.gov.in/">Ministry of Culture</a>. Individual destination guides
        link directly to their source records. NeleGo is not affiliated with these organisations.
      </p>
    </main>
  );
}
