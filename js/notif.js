// Notifications : bandeau dans l'appli, vibration, son et notification du système. Réglages propres à l'appareil.
// app.js donne la liste de ce qui attend (items : { id, go, … }) ; ici on retient ce qui a déjà été annoncé.
// Pas d'envoi par un serveur : rien n'arrive quand l'appli est fermée.
const KEY = 'insmv.notif', SEEN = 'insmv.notifvu';
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const pref = { vib: true, son: false, sys: false, ...load(KEY) };
const seen = load(SEEN); // { [fil]: ids en attente déjà montrés dans un bandeau }
const dit = new Set();   // déjà sonnés pendant cette visite
export const DUREE = 8000;

export const canVib = () => 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;
export const canSys = () => 'Notification' in window;
export const sysOn = () => pref.sys && canSys() && Notification.permission === 'granted';
export const get = (k) => (k === 'sys' ? sysOn() : pref[k]);
// Renvoie un message à afficher, ou ''
export async function toggle(k) {
  if (k === 'sys' && !sysOn()) {
    const p = await Notification.requestPermission();
    if (p !== 'granted') return 'Notifications refusées : autorise-les pour ce site dans les réglages du navigateur';
    pref.sys = true;
  } else pref[k] = !pref[k];
  localStorage.setItem(KEY, JSON.stringify(pref));
  if (k === 'son' && pref.son) ding();
  if (k === 'vib' && pref.vib) navigator.vibrate?.(120);
  return '';
}
let ctx = null;
function ding(grave = false) {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume();
    (grave ? [196, 147] : [784, 1047]).forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.16;
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.5);
    });
  } catch { /* son bloqué par le navigateur */ }
}
async function system(m, go) {
  const o = { body: m.sub || '', tag: 'insmv', renotify: true, icon: 'icons/icon-192.png', badge: 'icons/favicon-64.png', data: go };
  try {
    const r = await navigator.serviceWorker?.getRegistration();
    if (r) await r.showNotification(m.titre, o);
    else { const n = new Notification(m.titre, { body: o.body, tag: o.tag, icon: o.icon }); n.onclick = () => { window.focus(); n.close(); onGo(go); }; }
  } catch { /* refusé par le système */ }
}

let onGo = () => {}; let cur = null; let timer = 0;
export function init(fn) {
  onGo = fn;
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.notif) onGo(e.data.notif); });
}
const box = () => document.getElementById('notif');
export function hide() { cur = null; clearTimeout(timer); box().className = ''; box().replaceChildren(); }
function show(fil, items, m) {
  hide(); cur = { fil, items };
  const b = document.createElement('button'); b.className = 'nf-t'; const t = document.createElement('b'); t.textContent = m.titre; b.append(t);
  if (m.sub) { const s = document.createElement('small'); s.textContent = m.sub; b.append(s); }
  b.onclick = () => { hide(); onGo(m.go); };
  const x = document.createElement('button'); x.className = 'nf-x'; x.setAttribute('aria-label', 'Fermer la notification'); x.textContent = '✕'; x.onclick = hide;
  box().append(b, x); box().className = 'show' + (m.fort ? ' fort' : '');
  if (!m.fort) timer = setTimeout(hide, DUREE);
}
// fil : 'mj:TABLE' ou 'pj:PERSO' ; items : tout ce qui attend ; dire(items) → { titre, sub, go, fort }
// libre : le bandeau peut s'afficher (pas de fenêtre ouverte) ; sinon il attend le prochain appel
export function poll(fil, items, dire, libre) {
  if (cur && cur.fil !== fil) hide();
  const vus = new Set(seen[fil] || []);
  const neufs = items.filter((x) => !vus.has(x.id)); const sonner = neufs.filter((x) => !dit.has(x.id));
  if (sonner.length) {
    sonner.forEach((x) => dit.add(x.id)); const m = dire(sonner);
    if (pref.vib) navigator.vibrate?.(m.fort ? [200, 100, 200, 100, 400] : [120, 60, 120]);
    if (pref.son) ding(m.fort);
    if (document.hidden && sysOn()) system(m, m.go);
  }
  const aVoir = neufs.filter((x) => !x.ouvert); // le fil affiché se lit déjà à l'écran
  if (document.hidden || (aVoir.length && !libre)) return;
  const ids = items.map((x) => x.id);
  if (ids.join() !== (seen[fil] || []).join()) { if (ids.length) seen[fil] = ids; else delete seen[fil]; localStorage.setItem(SEEN, JSON.stringify(seen)); }
  if (cur) { // bandeau encore affiché : retirer ce qui est lu, regrouper ce qui arrive
    const reste = cur.items.filter((x) => ids.includes(x.id) && !items.find((y) => y.id === x.id).ouvert);
    if (!reste.length && !aVoir.length) return hide();
    if (aVoir.length || reste.length !== cur.items.length) { const l = [...reste, ...aVoir]; show(fil, l, dire(l)); }
  } else if (aVoir.length) show(fil, aVoir, dire(aVoir));
}
