# Studio building data

Building level stats come from the game server's `GET /building-stats` endpoint and its `building_level_stats` table in the game database. The website proxies that endpoint through `/api/game-building-stats` and does not use Studio's legacy stats as a fallback. The game server consumes shared resource production and capacity values, and uses shared construction and upgrade prices and durations for implemented building upgrade paths. The selected level’s cost and time describe reaching that level. Buildings without an implemented game path have planned values. Defense damage, style, targets, defense hitpoints, and main castle hitpoints are stored in the game database and delivered to the practice simulator with the game base state. Each practice wave uses a consistent snapshot of the latest received stats; starting a wave requires valid stats for its defenses. Attack range, cooldown, and splash radius also come from the database and are shown on the website.

Wall costs are supplied as alternatives from the game database: pay the listed amount in either wood or food. Account-based wall purchasing is not implemented yet; the server rejects an unspecified payment option.

The separate `studio_buildings` catalog stores presentation assets and names. Its `levels` entries can provide artwork; they are merged by level with the game server's stats. If the game server is unavailable, the website displays stats as unavailable rather than inventing values. Set `GAME_SERVER_INTERNAL_URL` to the Rust game server's base URL; otherwise the proxy uses the public `/game-api` route.

Store public image, GLB, or JSON bytes in `studio_building_assets` using a UUID and the corresponding `media_type`. Refer to them as `/api/studio/building-assets/<uuid>.webp`, `.png`, `.jpg`, `.glb`, or `.json` in `artwork` or a model's `mesh`. GLB files should embed their textures. Asset records are public; do not put private files in this table. Image and model updates should use a new UUID so previously opened previews do not retain stale content.

## Publish a database-backed building

From `api/`, prepare a JSON catalog record with a kebab-case `id`, `name`, and
`mesh: "{model_url}"`. Use `"{artwork_url}"` for level artwork and
`"{model_url}"` in variants. `assets/studio/dispatch-post-metadata.json`
is an example. Models can be a game JSON mesh using existing
`/buildings/textures/` textures, or a GLB with embedded assets. Artwork can be
PNG, JPEG, or WebP. Supply per-level gameplay statistics through the game
server's building catalog; Studio's database stores the model and artwork.

Run the publisher first without `--apply` to validate files and review the
content-derived URLs. Then, using the intended database environment, run it with
`--apply`:

```sh
bun scripts/publish-studio-building.ts building.json model.glb artwork.png
bun scripts/publish-studio-building.ts building.json model.glb artwork.png --apply
```

The catalog entry and both assets are inserted in one transaction. Repeating the
command preserves an existing entry, including curated changes; use a separate
reviewed update to modify an existing building. The tool does not accept
passwords on the command line. Public data and artwork can appear through the
existing Studio API without a frontend deployment. A new game mechanic or client
that does not yet understand the building can still require a game release.
