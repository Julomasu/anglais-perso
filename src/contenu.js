// Chargement du contenu : matières → parties → chapitres (modules) → cours + cartes.
// Un module = un fichier matieres/<matière>/<module>.json : { nom, niveau, cours, cartes: [...] }
// Types de cartes :
//   trad : { t, fr, r, ok?, n? }              traduction depuis le français (langue de la matière)
//   txt  : { t, q, r, ok?, n? }               réponse courte (mot, numéro de compte…)
//   num  : { t, q, r, tol?, u?, calc?, n? }   réponse numérique, tolérance relative (0,02 par défaut)
//   qcm  : { t, q, c: [choix], r: index, n? } choix multiple (la bonne réponse = c[r])
import { getProgression, nouvellesAujourdhui } from "./progression.js";

export const TAILLE_SEANCE = 15;
export const NOUVELLES_PAR_JOUR = 10;

export async function chargerContenu(base = ".", lireJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Fichier introuvable : ${url}`))))) {
  const index = await lireJson(`${base}/matieres/index.json`);
  const fichiers = index.matieres.flatMap((m) => m.parties.flatMap((p) => p.modules.map((mod) => [m.id, mod])));
  const modulesJson = await Promise.all(fichiers.map(([m, mod]) => lireJson(`${base}/matieres/${m}/${mod}.json`)));
  return construire(index, fichiers.map(([m, mod], i) => ({ matiere: m, id: mod, ...modulesJson[i] })));
}

export function construire(index, modulesBruts) {
  const matieres = [];
  const modules = [];
  const cartes = [];
  for (const m of index.matieres) {
    const mat = { id: m.id, nom: m.nom, description: m.description ?? "", lang: m.lang ?? "fr", parties: [] };
    for (const p of m.parties) {
      const partie = { nom: p.nom, modules: [] };
      for (const modId of p.modules) {
        const brut = modulesBruts.find((x) => x.matiere === m.id && x.id === modId);
        const mod = {
          id: modId,
          cle: `${m.id}/${modId}`,
          matiere: m.id,
          nom: brut.nom,
          niveau: brut.niveau ?? "",
          cours: brut.cours ?? "",
          lang: brut.lang ?? mat.lang,
          cartes: [],
        };
        brut.cartes.forEach((c, i) => {
          const carte = { ...c, id: `${mod.cle}/${i + 1}`, module: mod.cle, matiere: m.id, lang: c.lang ?? mod.lang };
          mod.cartes.push(carte);
          cartes.push(carte);
        });
        partie.modules.push(mod);
        modules.push(mod);
      }
      mat.parties.push(partie);
    }
    matieres.push(mat);
  }
  return { matieres, modules, cartes };
}

const dues = (pool, p, maintenant) =>
  pool.filter((c) => p[c.id] && (p[c.id].due ?? 0) <= maintenant).sort((a, b) => p[a.id].due - p[b.id].due);

export function etat(pool, maintenant = Date.now()) {
  const p = getProgression().cartes;
  return {
    dues: dues(pool, p, maintenant),
    nouvelles: pool.filter((c) => !p[c.id]),
    vues: pool.filter((c) => p[c.id] && p[c.id].etape >= 0).length,
    solides: pool.filter((c) => p[c.id] && p[c.id].etape >= 3).length,
  };
}

// Séance : d'abord les révisions dues, puis des cartes nouvelles dans l'ordre des chapitres
// (10 nouvelles par jour et par matière au plus ; « en plus » en ajoute 5).
export function composerSeance(pool, matiere, { enPlus = false } = {}) {
  const { dues: aRevoir, nouvelles } = etat(pool);
  const seance = aRevoir.slice(0, TAILLE_SEANCE);
  const place = enPlus ? 5 : Math.min(Math.max(0, NOUVELLES_PAR_JOUR - nouvellesAujourdhui(matiere)), TAILLE_SEANCE - seance.length);
  return [...seance, ...nouvelles.slice(0, Math.max(0, place))];
}

// Toutes les révisions dues, toutes matières confondues
export const revisionsDuJour = (cartes, max = 30) => etat(cartes).dues.slice(0, max);
