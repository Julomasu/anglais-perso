// Mise en forme des cours : un petit sous-ensemble de Markdown, sans dépendance.
//   ## Titre, ### Sous-titre, paragraphes, listes « - » et « 1. », **gras**, *italique*,
//   tableaux « | a | b | », encadrés « > texte » (à retenir), formules $...$ (en ligne) et $$...$$ (bloc).
//   Dans une formule : a_b ou a_{bc} = indice, a^2 ou a^{-1} = exposant, sqrt(x) = racine.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function formule(src) {
  let s = esc(src);
  s = s.replace(/sqrt\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, '√<span class="sous-racine">$1</span>');
  s = s.replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  s = s.replace(/_([A-Za-z0-9α-ωΑ-Ω⊙⊕∞*]+)/g, "<sub>$1</sub>").replace(/\^([-−]?[A-Za-z0-9α-ω.]+)/g, "<sup>$1</sup>");
  return s;
}

export function texte(source) {
  return enLigne(String(source ?? ""));
}

function enLigne(texte) {
  const morceaux = texte.split(/(\$[^$]+\$)/g);
  return morceaux
    .map((m) => {
      if (/^\$[^$]+\$$/.test(m)) return `<span class="math">${formule(m.slice(1, -1))}</span>`;
      return esc(m)
        .replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0") // 6 371 km : pas de retour à la ligne dans un nombre
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>");
    })
    .join("");
}

export function rendreCours(source) {
  const lignes = String(source ?? "").replace(/\r/g, "").split("\n");
  const html = [];
  let i = 0;
  while (i < lignes.length) {
    const l = lignes[i];
    if (!l.trim()) {
      i++;
      continue;
    }
    if (l.trim().startsWith("$$")) {
      const bloc = [l.trim().replace(/^\$\$/, "")];
      while (!bloc[bloc.length - 1].trim().endsWith("$$") && i + 1 < lignes.length) bloc.push(lignes[++i]);
      const contenu = bloc.join(" ").replace(/\$\$\s*$/, "").trim();
      // plusieurs formules sur une ligne : « $$a$$  $$b$$ »
      for (const f of contenu.split(/\$\$\s*\$\$/)) html.push(`<p class="math bloc">${formule(f.trim())}</p>`);
      i++;
      continue;
    }
    if (/^###\s/.test(l)) {
      html.push(`<h4>${enLigne(l.replace(/^###\s+/, ""))}</h4>`);
      i++;
      continue;
    }
    if (/^##\s/.test(l)) {
      html.push(`<h3>${enLigne(l.replace(/^##\s+/, ""))}</h3>`);
      i++;
      continue;
    }
    if (/^>\s?/.test(l)) {
      const bloc = [];
      while (i < lignes.length && /^>\s?/.test(lignes[i])) bloc.push(lignes[i++].replace(/^>\s?/, ""));
      html.push(`<aside class="retenir">${bloc.map((b) => `<p>${enLigne(b)}</p>`).join("")}</aside>`);
      continue;
    }
    if (/^\|/.test(l)) {
      const rangs = [];
      while (i < lignes.length && /^\|/.test(lignes[i])) rangs.push(lignes[i++]);
      const cellules = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const [entete, ...corps] = rangs.filter((r) => !/^\|\s*:?-{2,}/.test(r));
      html.push(
        `<div class="tableau"><table><thead><tr>${cellules(entete).map((c) => `<th>${enLigne(c)}</th>`).join("")}</tr></thead><tbody>${corps
          .map((r) => `<tr>${cellules(r).map((c) => `<td>${enLigne(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`,
      );
      continue;
    }
    if (/^(-|\d+\.)\s/.test(l)) {
      const ordonnee = /^\d+\./.test(l);
      const items = [];
      while (i < lignes.length && /^(-|\d+\.)\s/.test(lignes[i])) items.push(lignes[i++].replace(/^(-|\d+\.)\s+/, ""));
      const tag = ordonnee ? "ol" : "ul";
      html.push(`<${tag}>${items.map((x) => `<li>${enLigne(x)}</li>`).join("")}</${tag}>`);
      continue;
    }
    const para = [l];
    while (i + 1 < lignes.length && lignes[i + 1].trim() && !/^(#|>|\||-\s|\d+\.\s|\$\$)/.test(lignes[i + 1])) para.push(lignes[++i]);
    html.push(`<p>${enLigne(para.join(" "))}</p>`);
    i++;
  }
  return html.join("\n");
}
