// Correction tolérante d'une traduction FR → EN.
// On compare des formes « normalisées » : minuscules, sans accents ni ponctuation,
// contractions développées (I'm = I am), orthographe britannique ramenée à une seule forme.

const CONTRACTIONS = [
  [/\bcan't\b/g, "can not"],
  [/\bcannot\b/g, "can not"],
  [/\bwon't\b/g, "will not"],
  [/\bshan't\b/g, "shall not"],
  [/\b([a-z]+)n't\b/g, "$1 not"],
  [/\bi'm\b/g, "i am"],
  [/\blet's\b/g, "let us"],
  [/\b([a-z]+)'re\b/g, "$1 are"],
  [/\b([a-z]+)'ll\b/g, "$1 will"],
  [/\b([a-z]+)'ve\b/g, "$1 have"],
  [/\b([a-z]+)'d\b/g, "$1 would"],
  [/\b(he|she|it|that|there|what|where|who|how|here)'s\b/g, "$1 is"],
];

// « it's been » = « it has been » : on corrige le développement automatique
const HAS_FIX = /\b(he|she|it|that|there|what|who) is (been|got|gone)\b/g;

// Orthographe britannique et américaine : les deux sont justes, on garde une seule forme pour comparer
const SPELLING = {
  colour: "color", colours: "colors", favourite: "favorite", favourites: "favorites", favour: "favor",
  neighbour: "neighbor", neighbours: "neighbors", organise: "organize", organised: "organized",
  organising: "organizing", realise: "realize", realised: "realized", apologise: "apologize",
  apologised: "apologized", centre: "center", theatre: "theater", travelled: "traveled",
  travelling: "traveling", traveller: "traveler", cancelled: "canceled", cancelling: "canceling",
  programme: "program", okay: "ok", alright: "all right", grey: "gray",
  // contractions tapées sans apostrophe (fréquent sur téléphone) ; on évite les vrais mots (its, ill, wont, lets…)
  im: "i am", ive: "i have", youre: "you are", theyre: "they are", thats: "that is", whats: "what is",
  theres: "there is", dont: "do not", doesnt: "does not", didnt: "did not", isnt: "is not", arent: "are not",
  wasnt: "was not", werent: "were not", havent: "have not", hasnt: "has not", hadnt: "had not",
  cant: "can not", couldnt: "could not", shouldnt: "should not", wouldnt: "would not",
};

export function normalize(text, lang = "en") {
  let s = String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’ʼ`´]/g, "'");
  if (lang === "en") {
    for (const [re, by] of CONTRACTIONS) s = s.replace(re, by);
    s = s.replace(HAS_FIX, "$1 has $2");
  }
  s = s
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/'/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (lang !== "en") return s;
  return s
    .split(" ")
    .map((w) => SPELLING[w] ?? w)
    .join(" ");
}

// Développe un motif : (a|b) = au choix, [mot] ou [a|b] = facultatif.
const MAX_VARIANTES = 5000;
export function expand(motif) {
  let i = 0;
  const cross = (gauche, droite) => {
    const out = [];
    for (const g of gauche) for (const d of droite) out.push(g + d);
    if (out.length > MAX_VARIANTES) throw new Error(`Motif trop large : ${motif}`);
    return out;
  };
  const suite = () => {
    let outs = [""];
    while (i < motif.length) {
      const c = motif[i];
      if (c === "(" || c === "[") {
        i++;
        const choix = groupe();
        const fin = c === "(" ? ")" : "]";
        if (motif[i] !== fin) throw new Error(`Motif mal formé (il manque « ${fin} ») : ${motif}`);
        i++;
        outs = cross(outs, c === "[" ? ["", ...choix] : choix);
      } else if (c === ")" || c === "]" || c === "|") {
        break;
      } else {
        outs = outs.map((o) => o + c);
        i++;
      }
    }
    return outs;
  };
  const groupe = () => {
    const choix = [...suite()];
    while (motif[i] === "|") {
      i++;
      choix.push(...suite());
    }
    return choix;
  };
  const res = groupe();
  if (i !== motif.length) throw new Error(`Motif mal formé (« ${motif[i]} » en trop) : ${motif}`);
  return res;
}

// Toutes les réponses acceptées pour une carte, normalisées
export function accepted(carte) {
  const lang = carte.lang ?? "en";
  const set = new Set([normalize(carte.r, lang)]);
  for (const motif of carte.ok ?? []) for (const v of expand(motif)) set.add(normalize(v, lang));
  set.delete("");
  return set;
}

function distance(a, b) {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

// Mots qui ne diffèrent que d'une lettre mais dont la confusion est une vraie faute d'anglais
const CONFUSIONS = new Set(
  ["then/than", "were/where", "make/take", "lose/loose", "advice/advise", "live/life", "affect/effect", "quite/quiet", "their/there", "here/hear", "fell/feel", "felt/fell", "rise/raise", "lend/send", "price/prize", "word/work"]
    .flatMap((p) => [p, p.split("/").reverse().join("/")]),
);

// Faute de frappe tolérée : mêmes mots, au plus 2 mots différents d'une seule lettre,
// seulement sur des mots d'au moins 4 lettres (he/she, a/an restent fausses),
// et jamais pour une confusion connue (then/than, were/where…) ni un « s » en plus ou en moins.
function fauteDeFrappe(reponse, cible) {
  const a = reponse.split(" ");
  const b = cible.split(" ");
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let k = 0; k < a.length; k++) {
    if (a[k] === b[k]) continue;
    if (a[k].length < 4 || b[k].length < 4 || distance(a[k], b[k]) > 1) return false;
    if (CONFUSIONS.has(`${a[k]}/${b[k]}`)) return false;
    // un « s » en plus ou en moins à la fin, c'est de la grammaire (informations, he go), pas une faute de frappe
    if (a[k] + "s" === b[k] || b[k] + "s" === a[k]) return false;
    if (++diff > 2) return false;
  }
  return diff > 0;
}

// Résultat : { verdict: "juste" | "faute" | "faux" | "vide" }
export function corriger(saisie, carte, acceptees = accepted(carte)) {
  if (carte.t === "num") return corrigerNombre(saisie, carte);
  const r = normalize(saisie, carte.lang ?? "en");
  if (!r) return { verdict: "vide" };
  if (acceptees.has(r)) return { verdict: "juste" };
  // numéro de compte : 411000 = 411 (les logiciels complètent avec des zéros)
  if (/^\d+$/.test(carte.r) && /^\d+$/.test(r) && r.length > carte.r.length && r.startsWith(carte.r) && /^0+$/.test(r.slice(carte.r.length))) {
    return { verdict: "juste" };
  }
  if (carte.t === "txt" && /^\d+$/.test(carte.r)) return { verdict: "faux" }; // pas de « faute de frappe » sur un numéro
  for (const cible of acceptees) if (fauteDeFrappe(r, cible)) return { verdict: "faute" };
  return { verdict: "faux" };
}

// Lecture d'un nombre tapé à la française ou à l'anglaise : « 7,67 », « 7.67 km/s », « 3e8 », « 3×10^8 », « 1,5 10^11 »
export function lireNombre(saisie) {
  let t = String(saisie ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s\u00a0\u202f]+(?=\d)/g, "") // espaces des milliers
    .replace(/\s*[×x*·.]?\s*10\s*\^\s*/g, "e") // 3×10^8 → 3e8
    .replace(/^10\^/, "1e")
    .replace(/−/g, "-")
    .replace(/,/g, ".");
  t = t.replace(/^e/, "1e");
  const m = t.match(/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/);
  return m ? parseFloat(m[0]) : NaN;
}

export function corrigerNombre(saisie, carte) {
  const x = lireNombre(saisie);
  if (Number.isNaN(x)) return { verdict: String(saisie ?? "").trim() ? "faux" : "vide" };
  const tol = carte.tol ?? 0.02;
  const ecart = carte.r === 0 ? Math.abs(x) : Math.abs(x - carte.r) / Math.abs(carte.r);
  return { verdict: ecart <= tol ? "juste" : "faux" };
}
