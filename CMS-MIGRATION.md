# Website content and CMS migration

## Editing today

Edit assets/data/games-patches.json or assets/data/players.json. Run these commands from the site root with Node 18 or newer. Only maintainers need Node to update and verify offline copies.

    node scripts/catalog.mjs
    node scripts/catalog.mjs --check
    node scripts/catalog.test.mjs

Keep both generated *-fallback.js files alongside the JSON. Direct file opening uses these copies. Hosted pages request JSON and use the snapshots if a request fails. The design guide uses the ROM snapshot. Publish the JSON and its snapshot together. Removing a record from JSON alone leaves it in the snapshot.

- ROMs have a permanent id independent of the page link. Keep it when renaming a page. Use site-relative image and link paths. The games array sets display order. Add "VIP" to labels to move a ROM to the front. Empty labels and contributors are allowed. contributorOrder pins names in the filter even before their first credit.
- Players keep their existing IDs. country and optional secondaryCountry reference countries. Optional portrait is a filename under assets/images/people. Missing portraits use default.svg. Achievements belong to the player. Keep aliases for search.
- Keep assets/data/games-drafts.local.js, assets/styles/rom-review.css and the draft folders listed in .gitignore outside deployments and source control. Edit each draft in games/<slug>/ beside its BPS file. Before publishing a folder, remove links to unpublished siblings and include its stylesheet. Only direct file previews request it. Uploading the whole working directory could expose it despite the Git ignore rule.

## Audit and ownership

The duplicate HTML cards and URL-keyed credits were the main maintenance risk. Both directories now have one editable source each. The ROM document changed from a bare array to an object with games and contributorOrder. Any external reader of the previous file must read the games property.

| Material | Recommended owner |
| --- | --- |
| ROM metadata, credits, people, countries and achievements | CMS collections |
| Tool cards, articles, external links and project page bodies currently in HTML | Migrate when editing through the CMS becomes useful. Preserve existing URLs and markup. |
| Tournament validation counts and favicon source records | Reports and asset provenance. Import original tournament records if needed. |
| OCR settings, game definitions, player-name suggestions and sample scores | OCR app. Confirm identities before linking suggested names to people. |
| Studio fixtures, rankings and downloadable datasets | Versioned test and download files |
| TREP project source and generated patch files | Versioned files linked from ROM records |
| QR presets, score exports, timers, editor saves and other browser storage | Keep existing app formats and user ownership. Do not bulk import personal state into public content. |
| Web manifests, package and editor configuration | Deployment and developer tooling |

The syntax scan covered working-tree JSON and web manifests outside dependencies, Git internals and archived restore points. It did not exercise every app import or export.

## Moving to a database

1. Use existing ROM and player IDs as unique import keys. Store explicit display positions. Model labels and contributors as separate tables with ordered many-to-many links to ROMs. Give contributors permanent IDs and optional player references after manual identity matching. Names alone are ambiguous.
2. Store countries by code and achievements by player ID. Keep media and downloads as files with stable paths. Preserve public URLs through redirects if pages move.
3. Start with a published-only CMS export matching the two current JSON documents. Generate snapshots and run checks before deployment. Review drafts through authenticated previews. Never include private fields in a public export or snapshot.
4. For live reads, change the source URLs in assets/scripts/catalog.js and keep the response shapes. Validate paths and fields on the backend, enforce publication state there and keep database credentials server-side. Refresh snapshots with every release or remove hosted fallback for content requiring immediate withdrawal.
5. Before switching, compare IDs, ordering, credits, badges, search results and page links against the static export. Test offline opening, missing optional drafts and failed requests. Keep the last working export for rollback.
