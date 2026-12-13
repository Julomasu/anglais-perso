// Progression de Cursus, stockée dans le navigateur (localStorage). Aucun compte, aucun serveur.
// Repris du module progress.js d'Excel Dojo : révision espacée, jours d'activité, sauvegarde.
// Forme : { v, cartes: { "matière/module/n": { etape, due, vu, ratees } }, jours: ["2026-12-13", …],
//          nouvelles: { jour, parMatiere: { anglais: 4 } } }

const CLE = "anglais-perso.v1";
const vide = () => ({ v: 2, cartes: {}, jours: [], nouvelles: { jour: "", parMatiere: {} }, maj: 0 });

// Version 1 (app d'anglais seule) : identifiants « moi-1 » → « anglais/b1-moi/1 »
function migrer(s) {
  if ((s.v ?? 1) >= 2) return s;
  const cartes = {};
  for (const [id, c] of Object.entries(s.cartes ?? {})) {
    const m = id.match(/^([a-z]+)-(\d+)$/);
    cartes[m ? `anglais/b1-${m[1]}/${m[2]}` : id] = c;
  }
  const n = s.nouvelles?.n ?? 0;
  return { ...s, v: 2, cartes, nouvelles: { jour: s.nouvelles?.jour ?? "", parMatiere: n ? { anglais: n } : {} } };
}

// Intervalles (en jours) entre deux révisions réussies, comme dans Excel Dojo
export const INTERVALLES = [1, 3, 7, 16, 35, 90];
const JOUR_MS = 864e5;

let memoire = null; // repli si le stockage est bloqué (navigation privée)

function lire() {
  try {
    const s = JSON.parse(localStorage.getItem(CLE));
    return s && s.cartes ? { ...vide(), ...migrer(s) } : vide();
  } catch {
    return memoire ?? vide();
  }
}

function ecrire(etat) {
  etat.maj = Date.now();
  memoire = etat;
  try {
    localStorage.setItem(CLE, JSON.stringify(etat));
  } catch {
    /* stockage indisponible : la progression ne survivra pas à la fermeture */
  }
}

export const cleJour = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const getProgression = () => lire();

// Une réponse juste : première fois → étape 0 (revoir demain) ; révision arrivée à échéance → étape suivante.
// Une réponse fausse : l'étape repart de -1, la carte revient à la prochaine séance (et plus tard dans celle-ci).
export function enregistrer(id, juste, maintenant = Date.now(), matiere = id.split("/")[0]) {
  const s = lire();
  const avant = s.cartes[id];
  let etape;
  let due;
  if (!juste) {
    etape = -1;
    due = maintenant;
  } else {
    const echue = !avant || (avant.due ?? 0) <= maintenant;
    etape = avant ? Math.min((avant.etape ?? 0) + (echue ? 1 : 0), INTERVALLES.length - 1) : 0;
    due = maintenant + INTERVALLES[Math.max(etape, 0)] * JOUR_MS;
  }
  if (!avant) {
    const jour = cleJour(new Date(maintenant));
    const par = s.nouvelles?.jour === jour ? { ...(s.nouvelles.parMatiere ?? {}) } : {};
    par[matiere] = (par[matiere] ?? 0) + 1;
    s.nouvelles = { jour, parMatiere: par };
  }
  s.cartes[id] = { etape, due, vu: maintenant, ratees: (avant?.ratees ?? 0) + (juste ? 0 : 1) };
  const jour = cleJour(new Date(maintenant));
  s.jours = [...new Set([...(s.jours ?? []), jour])].sort().slice(-120);
  ecrire(s);
}

export const nouvellesAujourdhui = (matiere) => {
  const n = lire().nouvelles;
  return n?.jour === cleJour() ? (n.parMatiere?.[matiere] ?? 0) : 0;
};

// Série : jours consécutifs avec au moins une carte travaillée (aujourd'hui ou hier compte)
export function serie() {
  const jours = new Set(lire().jours ?? []);
  const d = new Date();
  if (!jours.has(cleJour(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (jours.has(cleJour(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

// L'indicateur du board : nombre de jours actifs sur les 7 derniers jours (aujourd'hui compris)
export function joursActifs7() {
  const jours = new Set(lire().jours ?? []);
  const d = new Date();
  let n = 0;
  for (let k = 0; k < 7; k++) {
    if (jours.has(cleJour(d))) n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export const exporter = () => JSON.stringify(lire());

// Fusion de deux sauvegardes (deux appareils) : pour chaque carte, la révision la plus récente décide.
export function fusionner(a, b) {
  const out = vide();
  for (const src of [a, b]) {
    for (const [id, c] of Object.entries(src?.cartes ?? {})) {
      const p = out.cartes[id];
      out.cartes[id] = !p || (c.vu ?? 0) > (p.vu ?? 0) ? { ...c, ratees: Math.max(c.ratees ?? 0, p?.ratees ?? 0) } : p;
    }
  }
  out.jours = [...new Set([...(a?.jours ?? []), ...(b?.jours ?? [])])].sort().slice(-120);
  const aujourdhui = cleJour();
  const par = {};
  for (const x of [a, b]) {
    if (x?.nouvelles?.jour !== aujourdhui) continue;
    for (const [m, n] of Object.entries(x.nouvelles.parMatiere ?? {})) par[m] = Math.max(par[m] ?? 0, n);
  }
  out.nouvelles = { jour: aujourdhui, parMatiere: par };
  return out;
}

// Restauration d'une sauvegarde : fusionnée avec l'existant, rien n'est écrasé
export function importer(texte) {
  const entrant = migrer(JSON.parse(texte) ?? {});
  if (!entrant || typeof entrant.cartes !== "object") throw new Error("Ce texte n'est pas une sauvegarde de Cursus.");
  const fusion = fusionner(lire(), entrant);
  ecrire(fusion);
  return Object.keys(fusion.cartes).length;
}

// Réglages (voix, vitesse, lecture automatique)
const CLE_REGLAGES = "anglais-perso.reglages";
export function getReglages() {
  try {
    const r = { voix: {}, vitesse: 0.95, auto: true, ...JSON.parse(localStorage.getItem(CLE_REGLAGES)) };
    if (typeof r.voix === "string") r.voix = { en: r.voix }; // ancien format : une seule voix anglaise
    return r;
  } catch {
    return { voix: {}, vitesse: 0.95, auto: true };
  }
}
export function setReglages(r) {
  try {
    localStorage.setItem(CLE_REGLAGES, JSON.stringify(r));
  } catch {
    /* rien */
  }
}
