const S = { fa: {}, en: {} };
let lang = 'fa';
export function addStrings(fa, en) { Object.assign(S.fa, fa); Object.assign(S.en, en); }
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'fa';
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  document.body.classList.toggle('fa', lang === 'fa'); document.body.classList.toggle('en', lang === 'en');
}
export const getLang = () => lang;
export function t(key, vars) {
  let s = S[lang][key] ?? S.en[key] ?? key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
export const allStrings = S;
