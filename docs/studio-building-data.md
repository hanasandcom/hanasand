# Studio building data

Studio reads building overrides from `studio_buildings` on every catalog load. Existing bundled entries remain available; a database row overrides its matching ID or adds a new building. Changes appear after the page is reloaded and do not require a frontend deployment. Values in this catalog describe the website and do not change game rules.

`data` is a JSON object. The `levels` object is keyed by level and can contain `hitpoints` (a number), `production`, `upgradeCost`, `upgradeTime`, and `artwork` (strings). For example:

```sql
INSERT INTO studio_buildings (id, data)
VALUES ('watchtower', '{"name":"Watchtower","levels":{"1":{"hitpoints":250,"production":"None","upgradeCost":"100 wood","upgradeTime":"1 hour"}}}'::jsonb)
ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now();
```

An override should retain any other values that must remain in that database row when updating its JSON. Existing bundled fields are inherited when omitted. New buildings can also specify `mesh`, `triangles`, `materials`, `features`, `bounds`, and `variants` using the shape of the bundled catalog.

Store public image, GLB, or JSON bytes in `studio_building_assets` using a UUID and the corresponding `media_type`. Refer to them as `/api/studio/building-assets/<uuid>.webp`, `.png`, `.jpg`, `.glb`, or `.json` in `artwork` or a model's `mesh`. GLB files should embed their textures. Asset records are public; do not put private files in this table. Image and model updates should use a new UUID so previously opened previews do not retain stale content.
