/**
 * Глава I: сила на базовой глубине привязана к маршруту, а не к экспоненте Башни.
 * Здесь только состав и числа. Ряды, приёмы, скорость и свойства остаются у шаблонов.
 * Состав стража: разведка → страж с помощником. Уровни берутся из chapter.json.
 */
import { THORN_DUST } from './ladder.js';

export const isFirstGladeFight = (meta) => meta?.mode === 'glade' && meta.gladeId === 'glade_1' && !!(meta.guardId || meta.groupId);

export const CHAPTER_BATTLES = {
  glade_1: {
    level: 1, power: 265, guardPower: 390,
    scouts: ['enemy_briar', 'enemy_briar'], helper: 'enemy_dream_moth',
    hp: 1740, atk: 44, def: 14, dust: THORN_DUST,
    prize: 'Уголёк Тихона и «Поджог»', rule: 'Раз в 6 секунд лечит себя или моль.',
    after: '«Поджог» усилил Огонь. Враг горит ещё 4 секунды. Теперь можно сжечь чёрные корни и срезать путь к пекарне.',
    advice: 'Зелёные бутоны предвещают лечение. Ударь Огнём по спорам Спорика, чтобы его сорвать.',
  },
  glade_2: {
    level: 6, power: 342, guardPower: 445,
    scouts: ['enemy_stump', 'enemy_sporeling'], helper: 'enemy_sporeling',
    hp: 1550, atk: 43, def: 24, dust: 8,
    prize: 'Телекинез', rule: 'Пока панцирь цел, защита вдвое выше.',
    after: 'Теперь у тебя есть Телекинез. Подними камень у Сердца тропы.',
    advice: 'Под конец Медведь свирепеет. Прибереги «Чары» до половины его здоровья.',
  },
  glade_3: {
    level: 12, power: 409, guardPower: 545,
    scouts: ['enemy_stump', 'enemy_mirrorling'], helper: 'enemy_wisp',
    hp: 1690, atk: 51, def: 28, dust: 10,
    prize: 'Лёд', rule: 'Начинает со щитом и отражает часть урона.',
    after: 'Теперь у тебя есть Лёд. После ритуала загляни к горячему ключу на опушке.',
    advice: 'Сначала убери огонька: он лечит Хозяйку. Её замах можно сорвать Телекинезом.',
  },
  glade_4: {
    level: 18, power: 478, guardPower: 595,
    scouts: ['enemy_golem', 'enemy_flour_ghost'], helper: 'enemy_flour_ghost',
    hp: 3300, atk: 64, def: 36, dust: 12,
    prize: 'Вихрь', rule: 'Жернов бьёт по всему отряду.',
    after: 'Мельница стихла. Тебе достался Вихрь.',
    advice: 'Оставь одну искру на Телекинез или две на Лёд. Бей Мельника, когда он замахнётся.',
  },
};

// Базовые характеристики рядового кошмара в начале его поляны.
export const CHAPTER_FOES = {
  enemy_briar:      { hp: 350, atk: 15, def: 10, rule: 'Колючки бьют по переднему ряду и крадут заряд «Чар».' },
  enemy_dream_moth: { hp: 260, atk: 13, def:  8, rule: 'Хрупкая цель в заднем ряду.' },
  enemy_stump:      { hp: 530, atk: 19, def: 18, rule: 'Толстая кора. Огонь по инею ослабит защиту.' },
  enemy_sporeling:  { hp: 370, atk: 16, def: 13, rule: 'Бьёт из-за спин союзников.' },
  enemy_wisp:       { hp: 410, atk: 20, def: 16, rule: 'Поднимает щит и лечит раненого.' },
  enemy_mirrorling: { hp: 455, atk: 20, def: 18, rule: 'Быстрые удары из заднего ряда.' },
  enemy_golem:      { hp: 760, atk: 26, def: 27, rule: 'Долго замахивается. Сорви удар Телекинезом.' },
  enemy_flour_ghost: { hp: 525, atk: 22, def: 18, rule: 'Часто бьёт, пока его прикрывают.' },
};
