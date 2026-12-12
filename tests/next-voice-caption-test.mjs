import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PROLOGUE_LINES as P } from '../src/next/config/prologue.js';
import { GLADE_STEP_LINES as G, YASNA_LETTER as Y } from '../src/next/config/chapter1.finale.js';
import { voiceFor } from '../src/next/systems/chapterAudio.js';

// Check the actual source captions, not copies of old test fixtures.
const lines = {
  yasna:P.yasna, wake:P.wake, badger:P.badger, afterfight:P.afterFight,
  seal:P.seal, book:P.book, 'yasna-note':P.yasnaNote, baker:P.tikhon,
  gate:P.gateAnswered, oven:P.oven, 'well-pick':P.wellPick, bread:P.ovenLit,
  weaver:P.weaver, basket:G.g2_open.text, owl:G.g3_free.text,
  shadow:G.g4_choice.text, fold:G.g4_letter.text, letter:Y.text, postscript:Y.after.text,
};
assert.equal(Object.keys(lines).length,19);
for (const [file,line] of Object.entries(lines)) {
  assert.equal(voiceFor(line),`next/audio/${file}.mp3`, `${file}: actual caption matches recording`);
  assert.ok(existsSync(new URL(`../public/next/audio/${file}.mp3`,import.meta.url)));
}
assert.equal(voiceFor(`«${P.ovenLit}»\n\nДело №1 «Погасший очаг пекаря» закрыто.`),'next/audio/bread.mp3');
console.log('  ✓ Все 19 озвучек сопоставлены с действующими репликами игры');
