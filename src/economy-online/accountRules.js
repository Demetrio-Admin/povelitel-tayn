// Nickname accounts: the nickname is both the login and the displayed name.
// The economy-account Edge function applies the same rules on the server;
// tests/economy-account-rules.mjs keeps both copies identical.
export const NICK_MIN=3, NICK_MAX=20, PASSWORD_MIN=8, PASSWORD_MAX_BYTES=72;
export function accountNickname(raw){
  const value=typeof raw==='string'?raw.trim():'';
  const latin=/[A-Za-z]/.test(value), cyrillic=/[А-Яа-яЁё]/.test(value);
  return value.length>=NICK_MIN&&value.length<=NICK_MAX&&/^[A-Za-zА-Яа-яЁё0-9_]+$/.test(value)&&latin!==cyrillic?value:null;
}
export function accountPassword(raw){
  return typeof raw==='string'&&raw.length>=PASSWORD_MIN&&new TextEncoder().encode(raw).length<=PASSWORD_MAX_BYTES;
}
