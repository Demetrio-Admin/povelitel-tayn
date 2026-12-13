/**
 * Один подземный ход, две калитки. Нет дополнительной валюты/награды:
 * запись нужна только для физического препятствия и повторного входа.
 */
import { ZoneObject } from './ZoneObjects.js';
import { PASS_LANDING } from '../config/emberTrail.js';
import { COLORS } from '../config/game.config.js';
import { ovenState } from '../config/prologue.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';

const ROOTS = 'g1_ember_pass';

export class EmberPass extends ZoneObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    this.applyLook();
  }

  burned() { return this.state.getObject(ROOTS)?.state === 'burned'; }

  destination() {
    const awake = this.game.data.worldState.awakenedGlades?.includes('glade_1');
    return awake && (this.game.caseVerdict('case_hearth_ember') || ovenState(this.game) === 'lit')
      ? PASS_LANDING.bakery : PASS_LANDING.oak;
  }

  get label() { return this.burned() ? this.destination().label : 'Поджечь'; }
  get title() { return this.burned() ? 'Ход под корнями' : 'Чёрные корни'; }
  get markerIcon() { return this.burned() ? 'icon_hand' : 'icon_fire'; }
  get markerColor() { return this.burned() ? 0xffd470 : COLORS.fire; }
  get markerDistance() { return 414; }

  // Северная калитка видна ещё до победы. Калитка у дуба появляется, только
  // когда действительно ведёт к печи, а не обратно в эту же точку.
  visible() { return this.id === ROOTS || (this.game.hasIgnition && this.destination().id === 'bakery'); }
  isAvailable() { return !!this.game.hasIgnition && this.visible() && super.isAvailable(); }

  applyLook() {
    const lit = this.burned();
    this.ignition = !!this.game.hasIgnition;
    this.ability = !lit && this.ignition ? 'fire' : null;
    this.sprite.setVisible(!!this.visible());
    this.setTex(lit ? 'prop_bramble_burnt' : 'prop_bramble_cursed', 1.25);
    if (lit && this.blocker) {
      this.dropBlocker();
      this.scene.navCache = null;
    }
    if (!this.ignition) this.sprite.setTint(0x907597);
    else this.sprite.clearTint();
    // В просвете выгоревших веток виден тёплый выход, а не трава под ними.
    const open = lit && this.sprite.visible;
    if (open && !this.arch) {
      const { x, baseY: y, scene, sprite } = this;
      this.arch = scene.add.ellipse(x, y - 41, 69, 61, 0x251a2a).setDepth(sprite.depth - .2);
      this.light = scene.add.image(x, y - 34, 'fx_glow').setTint(0xff9b37)
        .setDisplaySize(71, 48).setDepth(sprite.depth - .1).setBlendMode('ADD');
      scene.tweens.add({ targets: this.light, alpha: .42, duration: 930, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.arch?.setVisible(open);
    this.light?.setVisible(open);
    this.setHalo(this.isAvailable() ? this.markerColor : null, .42, 1.5);
  }

  onAwake() { this.applyLook(); }

  // Вердикт можно вынести из Книги прямо у дуба, не меняя локацию.
  update() {
    if (this.ignition !== !!this.game.hasIgnition || this.sprite.visible !== !!this.visible()) this.applyLook();
  }

  interact(ability = null) {
    const sc = this.scene;
    if (!this.isAvailable() || !sc.canAct() || sc.traveling || this.rejectWrongAbility(ability)) return;
    if (Math.hypot(sc.player.x - this.x, sc.player.y - this.y) > this.radius) return;
    sc.player.stop();
    if (this.burned()) {
      if (ability) return;
      const to = this.destination();
      sc.interaction.clearFocus();
      sc.travelTo({ ...to, snapCamera: true }, to.text);
      return;
    }
    this.busy = true;
    sc.castFx(this.x, this.baseY - 53, COLORS.fire);
    this.later(415, () => {
      this.busy = false;
      if (this.burned() || !this.game.hasIgnition) return;
      this.state.setObject(ROOTS, { state: 'burned' });
      this.state.save();
      for (const o of sc.objects) if (o instanceof EmberPass) o.applyLook();
      services.audio.play('roots_burn');
      sc.burst(this.x, this.baseY - 46, COLORS.fire, 23);
      sc.addFlash(this.x, this.baseY - 55, 0xffb03f);
      sc.interaction.refreshFocus();
      services.bus.emit(MSG.QUEST_CHANGED);
      services.guidance?.noteProgress?.();
      sc.toast(this.destination().id === 'oak' ? 'Под корнями открылся ход к дубу' : 'Открылся ход к пекарне', 0xffd470);
    });
  }
}
