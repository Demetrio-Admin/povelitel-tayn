// World sprites and dialogue portraits are different crops. The actors
// keep their original art on the map and in full-height illustrations.
const aliases=Object.freeze({
  'assets/next/chapter-one/npc_agafya.webp':'assets/next/chapter-one/portrait_agafya.webp',
  'assets/next/chapter-one/npc_gordey.webp':'assets/next/chapter-one/portrait_gordey.webp',
  'assets/next/chapter-one/npc_savva.webp':'assets/next/chapter-one/portrait_savva.webp',
  'assets/v2/npcs/npc_tikhon.webp':'assets/v2/portraits/portrait_tikhon.webp',
  'assets/chapter2/rowena.webp':'assets/chapter2/portrait_rowena.webp',
  'assets/chapter2/ilaria.webp':'assets/chapter2/portrait_ilaria.webp',
  'assets/chapter3/iva_old.webp':'assets/chapter3/portrait_iva_old.webp',
});

export const PORTRAIT_ASSETS=Object.freeze(Object.values(aliases));
const fullHeightFace=new Set(['resident_woman.webp']);
const escape=value=>value.replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
export function portraitMarkup(src,usage='portrait') {
  const raw=src.replace(/^\.\//,''),path=aliases[raw]||raw,file=raw.split('/').pop();
  const kind=fullHeightFace.has(file)?'face':path!==raw||file.startsWith('portrait-')?'portrait':'item';
  return `<span class="portrait-frame ${usage}" data-frame="${kind}" data-portrait="${escape(file)}" aria-hidden="true">
    <img alt="" src="./${escape(path)}" draggable="false"></span>`;
}
