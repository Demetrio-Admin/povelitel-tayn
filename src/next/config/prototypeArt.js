// The next prototype alone imports these replacements. Neither the live original nor server
// combat-v2 reads this overlay. IDs, heightR and physical footprints stay compatible.
import base from '../../../config/assets.manifest.json' with { type: 'json' };
import replacement from './chapterArtOverrides.json' with { type: 'json' };

const assets = { ...base.assets };
for (const [key, art] of Object.entries(replacement)) {
  const { replacePath, note, ...previous } = assets[key] || {};
  assets[key] = { ...previous, ...art };
}
export default { ...base, assets };
