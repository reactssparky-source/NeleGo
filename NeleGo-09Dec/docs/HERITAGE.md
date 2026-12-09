# Heritage, culture and directions

## Try the visitor experience

Open **Explore NeleGo** just below the homepage search. The six shortcuts take you to the monument guides, living heritage, stays, map, AI assistant and searchable district collection.

1. Under **Where to?**, choose **Vijayanagara → Vijaya Vittala Temple**. Open the site for a one-paragraph introduction, a visiting tip, further reading and three nearby listings. Three of the 66 guides describe wider areas, leaving 63 individual map stops across 31 districts.
2. Pick a listing. Check the property details, choose directions or check other attractions near the same stay. A shared option requires both sites and the stay to be within 20 km of one another in a straight line.
3. In **Driving route**, choose two distinct site or stay pins and follow the arrow to **Open directions in Google Maps**. Reverse them for a return trip. Google receives both coordinates when the link opens. Distances in the nearby list are measured in a straight line.
4. Try **Yadgir Fort**, **Mysuru Palace** or **Siddheshvara Temple, Haveri** for the new cover images. Author, source and licence information is available under **Credits**.
5. In **What we pass on**, filter by art, craftsmanship, oral heritage, language, literature, festivals or cuisine. Open a record to see its source and a preservation suggestion. Use **Contribute a memory** for a private submission. Seek permission from the storyteller or community before sharing. Leave out personal details, sacred material and precise locations of sensitive objects.

The December directory has at least three stay records within 20 km of 50 of the 63 map stops and within 50 km of all 63. These measurements use PostGIS geography with the photographed site as the origin. Active filters and refreshed listings can change the results. Confirm current details with the accommodation provider.

## Report and review a concern

Open a site and choose **Report a concern**. Select structural damage or cracks, vandalism or graffiti, garbage, environmental deterioration, suspected illegal encroachment, or damage to sculpture or inscriptions. Record where and when you noticed it, then describe only what you saw. Keep people’s names and contact information out of the report.

Use **Conservation → My reports** to see your submissions and dated replies. Guests need the same browser and visitor cookie. Sign in for account-based access. Submissions go to the NeleGo team for private review. The site does not notify government agencies or automatically publish submissions. Closing a report records an editorial decision and gives no guarantee of repairs.

### Set up an editor

1. Register an account through **My journey**. The project operator can then grant access to that existing account. Replace the example address with the editor's email in the following command, run from the NeleGo project folder.

```powershell
npm.cmd run editor -- grant editor@example.com
```

2. Sign in as that editor. Open **Conservation → My reports → Review queue**. Select a status and add a short message for the reporter. Save the update.
3. Check the case history. If two editors changed the same report, refresh the queue and review the latest note before trying again. For cultural memories, verify provenance and consent outside the queue before curating a public record.

## API and content maintenance

| Request | Behaviour |
| --- | --- |
| GET /api/heritage | Optional `category` and `q` filters. The response contains public cultural records and source URLs. |
| POST /api/observations | JSON fields `destinationId`, `kind` and `message` (15–1500 characters). Optional `observedOn` (YYYY-MM-DD) and `location` (180 characters maximum). Returns a receipt. |
| GET /api/observations/log | Defaults to the active visitor. Editors may request `scope=queue`. Filter with `status` and page with `offset` in steps of 20. |
| PATCH /api/observations/:id | Editors submit `status`, latest integer `revision` and a 4–500 character `note`. Valid review statuses are `reviewing`, `follow_up`, `closed` and `duplicate`. Stale revisions return 409. |
| GET /api/routes | Supply `from` and `to` place identifiers or use `fromLat`, `fromLng`, `toLat` and `toLng` for exact pins. Use one representation per endpoint. |

The guide changes are in `backend/data/heritage-guides.json`. They apply field by field when the previous value is still present. The public cultural records are in `backend/data/living-heritage.json`. The versioned releases in `backend/data/catalog.mjs` run once per database. For future content changes add a new release and preserve locally edited fields. Never reset a working database to apply this update.


## Timeline and photographs

The five timeline stops have individual source links. The three comparisons use historical photographs of Hampi’s stone chariot, Virupaksha Temple and the earlier Mysuru Palace. Modern photographs are guide images. Viewpoints, buildings and dates can differ. Side-by-side mode keeps the full photographs visible. Slider mode crops them to share one frame. Use the arrow keys on the slider.

The English and Kannada controls use local dictionaries in frontend/src/data. Each of the 66 published guides has a short Kannada introduction. The full original English text remains accessible. Some provider text, detailed notes, names and assistant replies can remain in English. Review new translations with local speakers when changing the catalogue.

## Private photo reports

The form accepts one optional JPEG, PNG or WebP file up to 15 MB. The browser sends a resized JPEG to POST /api/observations, with a 2 MiB decoded limit. The service validates, decodes, rotates and re-encodes it, removing EXIF metadata. Migration 005 stores the JPEG in observation_photos in the same transaction as the report. Report lists contain a hasPhoto flag. Only the submitting account or guest cookie and authorised reviewers can fetch GET /api/observations/:id/photo. Deleting the report from the database cascades to its photo. Report photos stay in backups until those backups expire.

The uploader must exclude faces, private information and restricted material. A photo may still show identifying details. Reports remain private and are not automatically forwarded to public authorities. Do not use the report form for an emergency.

Editors can open My journey → Admin dashboard. GET /api/admin/summary returns counts only. PATCH /api/admin/guides/:id/visit publishes only a visiting note and its review date. It rejects a stale previous note. A public deployment needs an appropriate retention policy, upload rate limits, restricted backup access and an operator contact for removal requests. Allow a 3 MiB JSON body only on the report submission endpoint.
