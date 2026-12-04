# Third-party assets and notices

The project-specific React, backend and documentation files are editable source supplied with this project. Third-party photographs and libraries retain their own licences.

## Photographs

Photographs have been resized and compressed, and their on-page framing may crop them. The original authors and licence links are listed in `frontend/src/CreditsPage.tsx` and rendered at `/credits`.

| Subject                   | Author               | Original source                                                                    | Licence                                                         |
| ------------------------- | -------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Western Ghats / Kudremukh | Pourna Rajendran     | https://unsplash.com/photos/0oY_ko-Kwvk                                            | [Unsplash](https://unsplash.com/license)                        |
| Hampi                     | Sandip Kalal         | https://unsplash.com/photos/vXI7KQSMGkU                                            | Unsplash                                                        |
| Coorg                     | Praswin Prakashan    | https://unsplash.com/photos/81rUmTxhPZo                                            | Unsplash                                                        |
| Gokarna                   | Mudit Agarwal        | https://unsplash.com/photos/4ao5_8_ttCM                                            | Unsplash                                                        |
| Mysuru Palace             | Ninan John           | https://unsplash.com/photos/6Qe0aOgrgQk                                            | Unsplash                                                        |
| Belur                     | Ajay Mishra          | https://unsplash.com/photos/mocAQpuRZjo                                            | Unsplash                                                        |
| Badami                    | Dr. Vallabh Kulkarni | https://unsplash.com/photos/03s2Cc1_RkI                                            | Unsplash                                                        |
| Pattadakal                | Roman Saienko        | https://www.pexels.com/photo/historic-temple-complex-in-pattadakal-india-31969428/ | [Pexels](https://www.pexels.com/license/)                       |
| Yakshagana                | TARUN RAJ BN         | https://unsplash.com/photos/sqcDNoIMheo                                            | Unsplash                                                        |
| NeerDosa.jpg              | Ramuias13            | https://commons.wikimedia.org/wiki/File:NeerDosa.jpg                               | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

The resized/cropped NeerDosa photograph remains under CC BY-SA 4.0. That licence applies to the photograph and its adaptations, not to unrelated application code.

## Libraries and map data

- Leaflet 1.9.4 files are included in `frontend/public/vendor/`. The full BSD-2-Clause licence is in `licenses/leaflet-BSD-2-Clause.txt`.
- The CSS reset is adapted from Tailwind CSS preflight. Its MIT licence is in `licenses/tailwindcss-MIT.txt`.
- npm-installed dependencies include their own licence notices; they are fetched by `npm install` and are not bundled in this source ZIP.
- Map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Keep visible attribution. Standard tiles are loaded on demand; the app does not prefetch or bulk-download them. Consider an appropriate tile hosting service before a high-traffic public rollout.
- DM Sans, Manrope and Noto Sans Kannada are loaded from Google Fonts. Georgia is a system serif font.

## Destination references

Each destination record contains its official visitor-information source and, where relevant, a UNESCO record. Text was independently summarised for the project. Heritage information is dated; operational status is not tracked live.

## Booking provider marks

The Airbnb, MakeMyTrip and Goibibo logos are used to identify those independent services. See `frontend/public/brands/CREDITS.md` for asset sources. The logos do not imply affiliation or API access.

## District guide photography

The new district photographs have individual author, original-file and licence links in [the credit manifest](frontend/public/images/districts/credits.json) and on the site’s /credits page. The collection includes resized WebP, JPEG and PNG images. See the manifest for credits for the Yadgir Fort, Mysuru Palace and Siddheshvara Temple covers. Coordinate cards are original illustrations.

## District photographs and accommodation data

The credits at `frontend/public/images/districts/credits.json` identify the photographer, source and individual licence for each Wikimedia Commons image. The photographs are served locally and the credits are available at /credits.

The file `backend/data/osm-stays.json` is a derivative database © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), distributed under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). It is available separately at `/api/data/osm-stays.json`. Source data came from the [Karnataka extract](https://download.openstreetmap.fr/extracts/asia/india/karnataka-latest.osm.pbf) retrieved on 3 December 2026. NeleGo selected named lodging nodes and ways, used the midpoint of the bounding box for ways, normalised accommodation categories, retained selected tags, filtered likely non-tourist premises, and removed apparent duplicates. Map entries can be incomplete, imprecise or out of date. The separate operator directory and live offers are not part of this extract.
