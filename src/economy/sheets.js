import {motionOff} from './motion.js';
// Длинное слово на узком экране переносится по слогам, а не рвётся где попало.
export const soften = (text, from = 9) => text.replace(/[а-яё]+/gi, word => word.length < from ? word : word.replace(/([аеёиоуыэюя])(?=[бвгджзклмнпрстфхцчшщ][аеёиоуыэюя])/gi,
  (vowel, _, at) => at > 1 && at < word.length - 3 ? vowel + '\u00AD' : vowel));
// One backdrop per visit. Switching pages or updating a timer/ingredient must
// not replay the entrance animation or move the player's scroll position.
export function createSheets(root, background) {
  const pages = new Map();
  let trigger, fade;

  const animate = (element, frames, duration) => {
    if (!motionOff() && element.animate) {
      return element.animate(frames, { duration, easing: 'cubic-bezier(.22,.75,.22,1)' });
    }
  };
  const setBackground = inert => {
    for (const element of background) element.inert = inert;
  };
  const controls = () => [...root.querySelectorAll('button:not(:disabled),summary,input:not(:disabled),textarea:not(:disabled),[tabindex="0"]')]
    .filter(el => el.getClientRects().length);

  root.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || root.inert) return;
    const buttons = controls();
    const first = buttons[0], last = buttons.at(-1);
    if (first && e.shiftKey && document.activeElement === first) {
      e.preventDefault(); last.focus();
    } else if (last && !e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  });

  function show(kind, markup, focus) {
    const previous = root.firstElementChild;
    const previousHeight = previous?.getBoundingClientRect().height;
    const previousKind = previous?.dataset.kind;
    const opening = root.hidden || root.inert;
    const opacity = root.hidden ? 0 : Number(getComputedStyle(root).opacity);
    if (opening) {
      trigger = document.activeElement;
      setBackground(true);
    } else {
      pages.set(previousKind, {
        scroll: previous.querySelector('.sheet-body').scrollTop,
        action: document.activeElement?.dataset.action,
      });
    }
    // A single action can close a page and immediately open the next one.
    // Cancel only our backdrop animation; a late completion must never close it.
    fade?.cancel();
    fade = null;
    root.inert = false;
    root.hidden = false;
    root.innerHTML = markup;
    const sheet = root.firstElementChild;
    sheet.dataset.kind = kind;
    const body = sheet.querySelector('.sheet-body');
    const saved = pages.get(kind);
    const height = sheet.getBoundingClientRect().height;
    if (opacity < 1) fade = animate(root, [{ opacity }, { opacity: 1 }], 170);
    if (!previous) {
      animate(sheet, [{ transform: 'translateY(10px) scale(.99)' }, { transform: 'none' }], 190);
    } else {
      if (!sheet.classList.contains('online-section') && Math.abs(height - previousHeight) > 1) {
        animate(sheet, [{ height: previousHeight + 'px' }, { height: height + 'px' }], 165);
      }
      if (previousKind !== kind) animate(body, [{ opacity: .3 }, { opacity: 1 }], 155);
    }
    if (saved) body.scrollTop = saved.scroll;
    if (focus) {
      const restore = saved?.action && controls().find(el => el.dataset.action === saved.action);
      (restore || sheet.querySelector('.sheet-close')).focus({ preventScroll: true });
    }
  }

  function hide() {
    const sheet = root.firstElementChild;
    if (!sheet || root.inert) return;
    const opacity = Number(getComputedStyle(root).opacity);
    fade?.cancel();
    root.inert = true;
    // No outgoing purchase or close buttons can still handle an input.
    sheet.querySelectorAll('[data-action]').forEach(el => el.removeAttribute('data-action'));
    setBackground(false);
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    trigger = null;
    pages.clear();
    const exit = fade = animate(root, [{ opacity }, { opacity: 0 }], 145);
    const finish = () => {
      if (fade !== exit || !root.inert) return;
      root.hidden = true;
      root.replaceChildren();
      fade = null;
    };
    if (!exit) finish();
    else exit.finished.then(finish, finish);
  }

  return { show, hide };
}
