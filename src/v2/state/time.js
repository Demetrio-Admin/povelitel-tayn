/**
 * src/v2/state/time.js — московские сутки, циклы урожая и неделя для лимитов.
 */

import balanceConfig from '../../../config/balance.config.json' with { type: 'json' };

export function mskDateInfo(nowMs = Date.now()) {
  const mskMs = nowMs + balanceConfig.serverUtcOffsetHours * 3600_000;
  const d = new Date(mskMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hour = d.getUTCHours();
  const min = d.getUTCMinutes();
  const sec = d.getUTCSeconds();
  const dateStr = `${y}-${m}-${day}`;
  const cycle = `${dateStr}:${hour >= 20 ? '20' : hour >= 8 ? '08' : 'prev20'}`;
  // Минуты до 20:00 МСК (часа расчёта Арены)
  const curSecOfDay = hour * 3600 + min * 60 + sec;
  const payoutSecOfDay = balanceConfig.arenaAndShop.payoutHourServer * 3600;
  const secToPayout = curSecOfDay < payoutSecOfDay
    ? payoutSecOfDay - curSecOfDay
    : (86400 - curSecOfDay) + payoutSecOfDay;
  // ISO неделя для лимита 3/неделю
  const weekNum = Math.ceil((((d - new Date(Date.UTC(y, 0, 1))) / 86400000) + 1) / 7);
  return { dateStr, cycle, weekKey: `${y}-W${weekNum}`, secToPayout, hour, min };
}
