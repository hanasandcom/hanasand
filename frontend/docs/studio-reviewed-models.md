# Reviewed Studio building models

Studio selects reviewed models only for the exact reference panel named in `public/buildings/reference-models.json`. An absent entry has no reviewed model; existing catalog previews remain available as labeled drafts where already present. Alternate Castle variants never inherit the first variant's preview. The two Clan Castle ruin references are `clancastle_demolished-0` and `clancastle_demolished_2-0`; the numbered sheets use the source filename and printed level, for example `wall-1` or `farm-10`. The separate alternate level-one panels retain their own keys. Do not map a draft or substitute a different level. In Studio, `farm-10` is the Wheat field reference; the separate Farm building is a farmhouse.

For each reviewed handoff:

1. Compare the model with the exact panel at close and game-camera distances. Record the reviewer and review evidence, the source repository commit, and the triangle count. Resolve visual or numbering uncertainty with the design owner.
2. Copy the reviewed, self-contained GLB to an exclusive path under `public/buildings`. Preserve the original source and other owners' assets.
3. Add one entry with `reference`, `mesh`, `triangles`, `sha256` of the copied file, the 40-character `sourceCommit`, `review`, and `status: "reviewed"`. Use a distinct entry for each confirmed match; omit every unreviewed level.
4. Run `node scripts/check-reference-models.mjs`, its test, the focused Studio tests, and the project release checks. The check verifies reference existence, unique keys, evidence fields, file hash, and basic self-contained GLB structure. It does not establish visual fidelity or independently verify the review. Exercise the actual model in the browser, including selection, loading failure, and switching to an unavailable level, before release.
5. Integrate the reviewed commit without overwriting concurrent work, stage it, deploy the frontend, and verify the live reference and model. Keep the handoff and visual evidence with the release record.
