// Новая версия (next.html, src/next) — этап 0: копия основной игры, которая живёт отдельно от неё.
// Проверяет: свои ключи хранения, нет подключения к серверу первой версии, сохранение не пересекается с основной игрой.
//   node tests/next-foundation-test.mjs
import fs from 'node:fs';
import { GameState } from '../src/next/state/GameState.js';
import { SAVE } from '../src/next/config/game.config.js';
import { SAVE as MAIN_SAVE } from '../src/config/game.config.js';
import { SETTINGS_KEY } from '../src/next/state/Settings.js';
import { SETTINGS_KEY as MAIN_SETTINGS_KEY } from '../src/state/Settings.js';
import { DRAFT_KEY } from '../src/next/world/mapData.js';
import { DRAFT_KEY as MAIN_DRAFT_KEY } from '../src/world/mapData.js';
import { CLOUD } from '../src/next/config/cloud.config.js';

let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('  ✓', msg); else { failures++; console.log('  ✗', msg); } };
function memStorage() { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }

console.log('Новая версия: этап 0');

// 1) Ключи хранения — свои, с приставкой koldovstvo_next
const keys = [SAVE.key, SETTINGS_KEY, DRAFT_KEY];
ok(keys.every(k => k.startsWith('koldovstvo_next')), `ключи новой версии начинаются с koldovstvo_next: ${keys.join(', ')}`);
ok(SAVE.key !== MAIN_SAVE.key && SETTINGS_KEY !== MAIN_SETTINGS_KEY && DRAFT_KEY !== MAIN_DRAFT_KEY, 'ключи не совпадают с ключами основной игры');
const src = (p) => fs.readFileSync(new URL(`../src/next/${p}`, import.meta.url), 'utf8');
ok(!/witch_rpg_|povelitel\.companion/.test(['objects/Companion.js', 'ui/editorPanel.js', 'cloud/PlayerSession.js'].map(src).join('\n')),
  'спутник, редактор и вход тоже хранятся под своими ключами');

// 2) Сервер первой версии не подключается
ok(!/env\.VITE_SUPABASE_URL|env\.VITE_SUPABASE_ANON_KEY/.test(src('config/cloud.config.js')), 'адрес сервера основной игры в новую версию не попадает');
ok(CLOUD.url === '' || !!process.env.VITE_NEXT_SUPABASE_URL, 'без своей тестовой базы новая версия играет в браузере');

// 3) Сохранение новой версии не трогает сохранение основной игры
const storage = memStorage();
storage.setItem(MAIN_SAVE.key, '{"main":true}');
const st = new GameState(storage);
st.addItem('coins', 7);
st.save();
ok(storage.getItem(MAIN_SAVE.key) === '{"main":true}', 'сохранение основной игры не изменилось');
const again = new GameState(storage);
ok(again.load() && again.item('coins') === 7, 'новая версия читает своё сохранение');

// 4) Отдельный адрес и вход сборки
const html = fs.readFileSync(new URL('../next.html', import.meta.url), 'utf8');
ok(/src="\/src\/next\/main\.js"/.test(html), 'next.html запускает src/next/main.js');
const vite = fs.readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
ok(/next:\s*'next\.html'/.test(vite), 'next.html входит в сборку');
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
ok(/src="\/src\/main\.js"/.test(index), 'основная игра на / по-прежнему запускает src/main.js');

console.log(failures ? `\n✗ Провалено: ${failures}` : '\n✓ Этап 0: новая версия отделена от основной игры');
process.exit(failures ? 1 : 0);
