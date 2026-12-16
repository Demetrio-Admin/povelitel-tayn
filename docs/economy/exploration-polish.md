# Exploration and map polish

Scope: the existing isolated economy alpha and its existing save. Not a new profile or a replacement for the original game.

## Design contract

- Before rescuing the robin, clearly show the required interactable, teach controls and explain the current purpose. The initial tutorial is deliberately explicit.
- After the rescue, quests explain the problem and its context. No automatic movement, automatic interaction, mandatory trail or highlighted correct solution caused by reading the journal or requesting a hint. A direct tap on an actual world object retains the existing point-and-walk interaction.
- A player may request help: first a diegetic nudge, then an optional brief visual indication of a relevant place or clue rather than a solved puzzle. A clear quest journal remains available; showing/hiding the current quest is still the player's choice.
- Puzzles are discoverable from clues in dialogue or the environment. Avoid sequences spelled out in the objective; avoid forcing a particular order where independent clues are meaningful. Preserve the economy and authored gates; mistake recovery must remain possible.
- The world should read as a place rather than a collection of icons: buildings and fences on land, riverbanks and bridges physically joined, farm structures on growing ground, yards connected to paths, decor arranged by purpose, walkable corridors and doorways visually comprehensible. Interactive objects retain natural approach points. The existing map dimensions, camera/actor scale and mobile resource budgets remain unchanged.

## Verification criteria

1. Existing tutorial, save migration, quest progression and economy tests continue to pass.
2. Test the journal and hints on real browser gameplay after robin rescue: no displacement, interaction, spell cast or resource transfer merely by requesting a hint; ordinary world interaction works.
3. Review rendered full-map contact sheets and local crops. Check roads, water, fences, buildings, movable objects, scene exits and all quest-state variants against actual collision geometry.
4. Check return paths, paid upgrades and puzzle progression with the existing save at several mobile/desktop viewport sizes. Separate browser simulation from physical device testing.
