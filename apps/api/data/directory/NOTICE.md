# City directory data

`bettiah.json` and `motihari.json` are built from **Overture Maps, places theme** (release 2026-12-16.0)
by `scripts/directory/build_overture.py`. Every record keeps its Overture id (`sourceId`), supplier
(`provider`), licence and source date.

| Supplier                               | Licence             |
| -------------------------------------- | ------------------- |
| Meta, Microsoft, DAC, PinMeTo, Uberall | CDLA Permissive 2.0 |
| Foursquare                             | Apache 2.0          |
| AllThePlaces                           | CC0 1.0             |

Copyright 2024 Foursquare Labs, Inc. All rights reserved. Foursquare data was transformed to the
Overture schema. Credits: https://docs.overturemaps.org/attribution/

`bettiah.osm.json` and `motihari.osm.json` hold extra places from **OpenStreetMap**, built by
`scripts/directory/build_osm.py`. © OpenStreetMap contributors, available under the Open Database
License (ODbL 1.0): https://www.openstreetmap.org/copyright. These files stay separate because that
licence is share-alike.

**Changed by us:** limited to 10 km around each city centre, sorted into our own categories and areas,
duplicates and unclear records removed. Nothing was added: a missing phone or address stays empty.
Google Maps data is not used, because Google's terms do not allow copying it.

- `published`: source confidence 0.5 or more. `review`: 0.3 to 0.5, stored but never shown.
- To take a listing down, hide it in Admin → City listings. Later imports keep it hidden.
- Listings added by owners (`source` = `owner`) live only in the database; imports never touch them.

**Update the data:** `pip install pyarrow`, then
`python scripts/directory/build_overture.py --release <release>`,
`python scripts/directory/build_osm.py`, then
`pnpm --filter @nextzen/api build && pnpm --filter @nextzen/api db:directory`.
