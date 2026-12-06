# Hanasand agent instructions

Use the adopted Compress workflows as the shared source for agent behavior. Choose
the matching workflow for each task and follow its relevant references. Also follow
the shared agent instructions, project context in `PROJECT.md`, affected-module
instructions, the user's latest direction, and platform boundaries.

For Blender asset work, discover the installed executable with
`$HOME/bin/blender` (the user's Blender launcher). If it is not on `PATH`, set
`BLENDER_BIN="$HOME/bin/blender"`; the installed app is also at
`$HOME/Applications/Blender.app/Contents/MacOS/Blender`. From `frontend/`, use
`./scripts/blender` as the project-local launcher.
