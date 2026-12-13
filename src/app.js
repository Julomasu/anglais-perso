import { chargerContenu, composerSeance, etat, NOUVELLES_PAR_JOUR, revisionsDuJour } from "./contenu.js";
import { accepted, corriger } from "./correction.js";
import { enregistrer, exporter, getProgression, getReglages, importer, joursActifs7, serie, setReglages } from "./progression.js";
import { rendreCours, texte } from "./rendu.js";
import { LANGUES, lire, listerVoix, voixDisponible } from "./voix.js";

const app = document.getElementById("app");
let C = { matieres: [], modules: [], cartes: [] };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const NOM_LANGUE = { en: "anglais", nl: "néerlandais" };

const ICONES = {
  son: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>`,
  fermer: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M19.7 5.7 13.4 12l6.3 6.3-1.4 1.4-6.3-6.3-6.3 6.3-1.4-1.4 6.3-6.3-6.3-6.3 1.4-1.4 6.3 6.3 6.3-6.3z"/></svg>`,
  reglages: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4-2-1.6zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>`,
  retour: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M15.4 5.4 14 4l-8 8 8 8 1.4-1.4L8.8 12z"/></svg>`,
};

const barre = (vues, total) => `<span class="barre" aria-hidden="true"><span style="width:${total ? (vues / total) * 100 : 0}%"></span></span>`;
const matiere = (id) => C.matieres.find((m) => m.id === id);
const module = (cle) => C.modules.find((m) => m.cle === cle);
const cartesDe = (matId) => C.cartes.filter((c) => c.matiere === matId);

// Nombre lisible à la française : 7,67 ; 3,84 × 10⁵
function nombre(x) {
  if (!Number.isFinite(x)) return String(x);
  const a = Math.abs(x);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) {
    const e = Math.floor(Math.log10(a));
    const m = x / 10 ** e;
    return `${m.toLocaleString("fr-FR", { maximumSignificantDigits: 3 })} × 10<sup>${e}</sup>`;
  }
  return x.toLocaleString("fr-FR", { maximumSignificantDigits: 4 });
}

// ---------- Navigation (adresse #/m/matière/chapitre) ----------
// Séance en cours (null hors séance). Chaque écouteur vérifie qu'il appartient bien à la séance active.
let seanceActive = null;
function router() {
  seanceActive = null;
  window.speechSynthesis?.cancel();
  const [, m, mod] = location.hash.match(/^#\/m\/([^/]+)(?:\/([^/]+))?/) ?? [];
  if (m && mod && module(`${m}/${mod}`)) return pageModule(module(`${m}/${mod}`));
  if (m && matiere(m)) return pageMatiere(matiere(m));
  return accueil();
}
window.addEventListener("hashchange", router);
const aller = (hash) => (location.hash === hash ? router() : (location.hash = hash));

// ---------- Accueil ----------
function accueil() {
  const actifs = joursActifs7();
  const aRevoir = revisionsDuJour(C.cartes, 9999).length;
  const vues = etat(C.cartes).vues;
  app.innerHTML = `
    <header class="entete">
      <h1>Cursus</h1>
      <button class="icone-bouton" id="ouvrir-reglages" aria-label="Réglages">${ICONES.reglages}</button>
    </header>
    <section class="chiffres" aria-label="Ta progression">
      <div><strong>${serie()}</strong><span>${serie() > 1 ? "jours de suite" : "jour de suite"}</span></div>
      <div class="${actifs >= 5 ? "atteint" : ""}"><strong>${actifs}/7</strong><span>jours cette semaine</span></div>
      <div><strong>${vues}</strong><span>cartes vues sur ${C.cartes.length}</span></div>
    </section>
    ${
      aRevoir
        ? `<section class="du-jour"><p class="sur-titre">À revoir aujourd'hui</p><p class="resume">${pluriel(aRevoir, "carte arrivée", "cartes arrivées")} à échéance, toutes matières confondues.</p><button class="primaire grand" id="tout-reviser">Tout réviser${aRevoir > 30 ? " (30 premières)" : ""}</button></section>`
        : ""
    }
    <section aria-labelledby="matieres-titre">
      <h2 id="matieres-titre">Matières</h2>
      <ul class="matieres">
        ${C.matieres
          .map((m) => {
            const pool = cartesDe(m.id);
            const e = etat(pool);
            return `<li><a class="matiere" href="#/m/${m.id}">
              <span class="nom">${esc(m.nom)}</span>
              <span class="desc">${esc(m.description)}</span>
              <span class="ligne">${barre(e.vues, pool.length)}<span class="compte">${e.dues.length ? `<b>${e.dues.length} à revoir</b> · ` : ""}${e.vues}/${pool.length}</span></span>
            </a></li>`;
          })
          .join("")}
      </ul>
    </section>
  `;
  document.getElementById("ouvrir-reglages").onclick = ouvrirReglages;
  document.getElementById("tout-reviser")?.addEventListener("click", () => demarrer(revisionsDuJour(C.cartes), "#"));
}

// ---------- Page d'une matière ----------
function pageMatiere(m) {
  const pool = cartesDe(m.id);
  const seance = composerSeance(pool, m.id);
  const p = getProgression().cartes;
  const nbRev = seance.filter((c) => p[c.id]).length;
  const nbNew = seance.length - nbRev;
  const e = etat(pool);
  const resume = seance.length
    ? [nbRev && pluriel(nbRev, "révision", "révisions"), nbNew && pluriel(nbNew, "nouvelle carte", "nouvelles cartes")].filter(Boolean).join(" · ")
    : e.nouvelles.length
      ? `C'est fait pour aujourd'hui : les ${NOUVELLES_PAR_JOUR} nouvelles cartes du jour sont vues.`
      : "Tout est vu. Il ne reste que les révisions, au fil des jours.";

  app.innerHTML = `
    <nav class="fil"><a href="#">${ICONES.retour}Accueil</a></nav>
    <header class="titre-page"><h1>${esc(m.nom)}</h1><p>${esc(m.description)}</p></header>
    <section class="du-jour">
      <p class="sur-titre">Séance du jour</p>
      <p class="resume">${esc(resume)}</p>
      ${seance.length ? `<button class="primaire grand" id="commencer">Commencer</button>` : ""}
      ${!seance.length && e.nouvelles.length ? `<button class="secondaire" id="en-plus">Encore 5 cartes</button>` : ""}
      <p class="aide">Les nouvelles cartes arrivent dans l'ordre des chapitres. Ouvre un chapitre pour lire son cours ou t'entraîner dessus.</p>
    </section>
    ${m.parties
      .map(
        (pt) => `<section class="partie"><h2>${esc(pt.nom)}</h2><ul class="modules">${pt.modules
          .map((mod) => {
            const vus = mod.cartes.filter((c) => p[c.id] && p[c.id].etape >= 0).length;
            return `<li><a class="module" href="#/m/${mod.cle}">
              <span class="nom">${esc(mod.nom)}</span>
              ${mod.niveau ? `<span class="niveau">${esc(mod.niveau)}</span>` : ""}
              ${barre(vus, mod.cartes.length)}
              <span class="compte">${vus}/${mod.cartes.length}</span>
            </a></li>`;
          })
          .join("")}</ul></section>`,
      )
      .join("")}
  `;
  const retour = `#/m/${m.id}`;
  document.getElementById("commencer")?.addEventListener("click", () => demarrer(seance, retour));
  document.getElementById("en-plus")?.addEventListener("click", () => demarrer(composerSeance(pool, m.id, { enPlus: true }), retour));
  window.scrollTo(0, 0);
}

// ---------- Page d'un chapitre (cours + entraînement) ----------
function pageModule(mod) {
  const m = matiere(mod.matiere);
  const e = etat(mod.cartes);
  const seance = () => {
    const s = composerSeance(mod.cartes, m.id);
    return s.length ? s : composerSeance(mod.cartes, m.id, { enPlus: true });
  };
  const n = seance().length;
  const bouton = (id) =>
    n
      ? `<button class="primaire grand" id="${id}">S'entraîner sur ce chapitre (${pluriel(n, "carte", "cartes")})</button>`
      : `<p class="aide">Toutes les cartes de ce chapitre sont vues. Elles reviendront en révision.</p>`;
  app.innerHTML = `
    <nav class="fil"><a href="#/m/${m.id}">${ICONES.retour}${esc(m.nom)}</a></nav>
    <header class="titre-page">
      ${mod.niveau ? `<p class="sur-titre">${esc(mod.niveau)}</p>` : ""}
      <h1>${esc(mod.nom)}</h1>
      <p>${e.vues}/${mod.cartes.length} cartes vues${e.dues.length ? ` · ${e.dues.length} à revoir` : ""}</p>
    </header>
    ${mod.cours ? `<div class="haut">${bouton("entrainer-haut")}</div><article class="cours">${rendreCours(mod.cours)}</article>` : ""}
    <div class="bas">${bouton("entrainer")}</div>
  `;
  for (const id of ["entrainer", "entrainer-haut"]) document.getElementById(id)?.addEventListener("click", () => demarrer(seance(), `#/m/${mod.cle}`));
  window.scrollTo(0, 0);
}

// ---------- Séance ----------
function demarrer(cartes, retour) {
  if (!cartes.length) return;
  const s = { file: cartes.map((c) => ({ carte: c, reprise: false })), total: cartes.length, faites: 0, justes: 0, retour };
  seanceActive = s;
  carteSuivante(s);
}

function melanger(t) {
  const a = [...t];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function carteSuivante(s) {
  if (s !== seanceActive) return;
  const item = s.file.shift();
  if (!item) return fin(s);
  const { carte } = item;
  const mod = module(carte.module);
  const nouvelle = !getProgression().cartes[carte.id];
  const choix = carte.t === "qcm" ? melanger(carte.c.map((texteChoix, i) => ({ texteChoix, i }))) : null;

  const consigne = {
    trad: `Traduis en ${NOM_LANGUE[carte.lang] ?? carte.lang}`,
    txt: "Réponds",
    num: `Calcule${carte.u ? ` (en ${carte.u})` : ""}`,
    qcm: "Choisis la bonne réponse",
  }[carte.t];
  const enonce = carte.t === "trad" ? `<p class="phrase-fr" lang="fr">${esc(carte.fr)}</p>` : `<p class="question">${texte(carte.q)}</p>`;
  const saisie =
    carte.t === "qcm"
      ? `<div class="choix" role="group" aria-label="Réponses possibles">${choix
          .map((c, k) => `<button type="button" class="option" data-i="${c.i}"><span class="touche">${k + 1}</span><span>${texte(c.texteChoix)}</span></button>`)
          .join("")}</div>`
      : `<form id="saisie" autocomplete="off">
          <label for="reponse" class="visuellement-cache">Ta réponse</label>
          ${
            carte.t === "trad"
              ? `<textarea id="reponse" rows="2" lang="${carte.lang}" placeholder="En ${NOM_LANGUE[carte.lang] ?? ""}…" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></textarea>`
              : `<div class="champ-ligne"><input id="reponse" ${carte.t === "num" ? 'inputmode="decimal"' : ""} autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="${carte.t === "num" ? "Ta valeur" : "Ta réponse"}" />${carte.u ? `<span class="unite">${esc(carte.u)}</span>` : ""}</div>`
          }
          <div class="rangee">
            <button type="button" class="secondaire" id="passer">Je ne sais pas</button>
            <button type="submit" class="primaire">Vérifier</button>
          </div>
        </form>`;

  app.innerHTML = `
    <header class="barre-seance">
      <button class="icone-bouton" id="quitter" aria-label="Quitter la séance">${ICONES.fermer}</button>
      <div class="progres" role="progressbar" aria-valuemin="0" aria-valuemax="${s.total}" aria-valuenow="${s.faites}"><span style="width:${(s.faites / s.total) * 100}%"></span></div>
      <span class="compteur">${s.faites}/${s.total}</span>
    </header>
    <article class="carte">
      <p class="sur-titre">${esc(mod?.nom ?? "")}${item.reprise ? " · à revoir" : nouvelle ? " · nouvelle" : ""}</p>
      <p class="consigne">${consigne}</p>
      ${enonce}
      ${saisie}
      <div id="retour"></div>
    </article>
  `;
  window.scrollTo(0, 0);
  document.getElementById("quitter").onclick = () => {
    if (s.faites === 0 || confirm("Quitter la séance ? Les cartes déjà faites sont enregistrées.")) {
      seanceActive = null;
      aller(s.retour);
    }
  };

  const acc = carte.t === "trad" || carte.t === "txt" ? accepted(carte) : null;
  const champ = document.getElementById("reponse");
  champ?.focus();
  champ?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      document.getElementById("saisie").requestSubmit();
    }
  });

  const reponseAttendue = () => {
    if (carte.t === "qcm") return texte(carte.c[carte.r]);
    if (carte.t === "num") return `${nombre(carte.r)}${carte.u ? ` ${esc(carte.u)}` : ""}`;
    return esc(carte.r);
  };

  let toucheQcm = null;
  const repondre = (valeur) => {
    let verdict;
    if (carte.t === "qcm") verdict = valeur === carte.r ? "juste" : "faux";
    else if (valeur === null) verdict = "faux";
    else verdict = corriger(valeur, carte, acc).verdict;
    if (verdict === "vide") return champ?.focus();
    let juste = verdict !== "faux";

    if (carte.t === "qcm") {
      document.removeEventListener("keydown", toucheQcm);
      app.querySelectorAll(".option").forEach((b) => {
        b.disabled = true;
        const i = Number(b.dataset.i);
        if (i === carte.r) b.classList.add("bonne");
        else if (i === valeur) b.classList.add("mauvaise");
      });
    } else {
      champ.disabled = true;
      document.querySelector("#saisie .rangee").remove();
    }

    const titre = { juste: "Juste", faute: "Juste, à une faute de frappe près", faux: valeur === null ? "La réponse" : "Pas tout à fait" }[verdict];
    const audio = carte.t === "trad" && carte.lang !== "fr" && voixDisponible();
    const retour = document.getElementById("retour");
    retour.className = `retour ${verdict}`;
    retour.innerHTML = `
      <p class="verdict">${titre}</p>
      ${carte.t === "qcm" && verdict === "juste" ? "" : `<p class="reponse-attendue" ${carte.t === "trad" ? `lang="${carte.lang}"` : ""}><span>${reponseAttendue()}</span>${audio ? `<button type="button" class="icone-bouton son" id="ecouter" aria-label="Écouter">${ICONES.son}</button>` : ""}</p>`}
      ${carte.n ? `<p class="note">${texte(carte.n)}</p>` : ""}
      <div class="rangee">
        ${verdict === "faux" && valeur !== null && carte.t !== "qcm" ? `<button type="button" class="lien" id="javais-bon">J'avais bon</button>` : ""}
        <button type="button" class="primaire" id="continuer">Continuer</button>
      </div>
    `;
    document.getElementById("ecouter")?.addEventListener("click", () => lire(carte.r, carte.lang));
    if (audio && getReglages().auto) lire(carte.r, carte.lang);

    const continuer = () => {
      document.removeEventListener("keydown", entree);
      if (s !== seanceActive) return;
      enregistrer(carte.id, juste, Date.now(), carte.matiere);
      if (!item.reprise) {
        s.faites++;
        if (juste) s.justes++;
      }
      if (!juste && !item.reprise) s.file.push({ carte, reprise: true });
      carteSuivante(s);
    };
    const entree = (e) => {
      if (s !== seanceActive) return document.removeEventListener("keydown", entree);
      if (e.key === "Enter" && !e.repeat && !["ecouter", "javais-bon"].includes(e.target.id)) {
        e.preventDefault();
        continuer();
      }
    };
    const bouton = document.getElementById("continuer");
    bouton.onclick = continuer;
    document.getElementById("javais-bon")?.addEventListener("click", (e) => {
      juste = true;
      retour.className = "retour juste";
      retour.querySelector(".verdict").textContent = "Compté juste";
      e.currentTarget.remove();
      bouton.focus();
    });
    setTimeout(() => {
      document.addEventListener("keydown", entree);
      bouton.focus({ preventScroll: true });
      retour.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 50);
  };

  if (carte.t === "qcm") {
    app.querySelectorAll(".option").forEach((b) => b.addEventListener("click", () => repondre(Number(b.dataset.i))));
    toucheQcm = (e) => {
      if (s !== seanceActive) return document.removeEventListener("keydown", toucheQcm);
      const k = Number(e.key);
      if (k >= 1 && k <= choix.length) repondre(choix[k - 1].i);
    };
    document.addEventListener("keydown", toucheQcm);
  } else {
    document.getElementById("saisie").onsubmit = (e) => {
      e.preventDefault();
      repondre(champ.value);
    };
    document.getElementById("passer").onclick = () => repondre(null);
  }
}

function fin(s) {
  seanceActive = null;
  const actifs = joursActifs7();
  app.innerHTML = `
    <section class="fin">
      <p class="sur-titre">Séance terminée</p>
      <p class="grand-chiffre">${s.justes}<small>/${s.total}</small></p>
      <p>${s.justes === s.total ? "Tout juste du premier coup." : "justes du premier coup. Les autres reviendront demain."}</p>
      <ul class="liste-fin">
        <li><strong>${serie()}</strong> ${serie() > 1 ? "jours de suite" : "jour de suite"}</li>
        <li><strong>${actifs}/7</strong> jours actifs cette semaine${actifs >= 5 ? " : objectif atteint" : " (objectif : 5)"}</li>
      </ul>
      <button class="primaire grand" id="retour-page">Continuer</button>
    </section>
  `;
  const b = document.getElementById("retour-page");
  b.onclick = () => aller(s.retour);
  b.focus();
}

// ---------- Réglages ----------
const dlg = document.getElementById("reglages");
function remplirVoix() {
  const r = getReglages();
  document.getElementById("r-voix").innerHTML = Object.entries(LANGUES)
    .map(([lang, nom]) => {
      const voix = listerVoix(lang);
      return `<label class="champ"><span>Voix ${nom}</span><select data-lang="${lang}">${
        voix.length
          ? `<option value="">Automatique</option>` + voix.map((v) => `<option value="${esc(v.name)}" ${v.name === r.voix?.[lang] ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("")
          : `<option value="">Aucune voix ${nom} sur cet appareil</option>`
      }</select></label>`;
    })
    .join("");
  document.querySelectorAll("#r-voix select").forEach((sel) => sel.addEventListener("change", sauverReglages));
}
function ouvrirReglages() {
  const r = getReglages();
  remplirVoix();
  document.getElementById("r-vitesse").value = String(r.vitesse);
  document.getElementById("r-auto").checked = r.auto;
  document.getElementById("r-message").textContent = "";
  dlg.showModal();
}
function sauverReglages() {
  const voix = {};
  document.querySelectorAll("#r-voix select").forEach((sel) => (voix[sel.dataset.lang] = sel.value));
  setReglages({ voix, vitesse: Number(document.getElementById("r-vitesse").value), auto: document.getElementById("r-auto").checked });
}
["r-vitesse", "r-auto"].forEach((id) => document.getElementById(id).addEventListener("change", sauverReglages));
document.getElementById("r-tester-en").onclick = () => lire("Nice to meet you. I'm looking forward to working with you.", "en");
document.getElementById("r-tester-nl").onclick = () => lire("Goedemorgen! Ik leer Nederlands.", "nl");
document.getElementById("r-exporter").onclick = () => {
  const url = URL.createObjectURL(new Blob([exporter()], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `cursus-sauvegarde-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  document.getElementById("r-message").textContent = "Sauvegarde téléchargée.";
};
document.getElementById("r-importer").onchange = async (e) => {
  const fichier = e.target.files?.[0];
  if (!fichier) return;
  const msg = document.getElementById("r-message");
  try {
    const n = importer(await fichier.text());
    msg.textContent = `Sauvegarde restaurée : ${pluriel(n, "carte", "cartes")} au total.`;
  } catch (err) {
    msg.textContent = err.message.startsWith("Ce texte") ? err.message : "Ce fichier n'est pas une sauvegarde valide.";
  }
  e.target.value = "";
};
dlg.addEventListener("close", () => {
  if (!seanceActive) router();
});
window.speechSynthesis?.addEventListener?.("voiceschanged", () => dlg.open && remplirVoix());

// ---------- Démarrage ----------
try {
  C = await chargerContenu();
  router();
} catch (e) {
  app.innerHTML = `<p class="erreur">${esc(e.message)} Ouvre l'app par son adresse web (pas en double-cliquant sur le fichier).</p>`;
}

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("./sw.js").catch(() => {});
