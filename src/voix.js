// Audio : synthèse vocale intégrée au navigateur (gratuite, hors ligne sur la plupart des appareils)
import { getReglages } from "./progression.js";

const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
export const voixDisponible = () => !!synth;

export const LANGUES = { en: "anglaise", nl: "néerlandaise" };
const PAR_DEFAUT = { en: "en-GB", nl: "nl-NL" };

// Voix « gadgets » de macOS (noms anglais et français), inutilisables pour apprendre
const GADGETS = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|kathy|grandma|grandpa|rocko|shelley|flo|eddy|reed|sandy|bonnes nouvelles|mauvaises nouvelles|bouffon|bulles|cloches|murmure|orgue|trino|violoncelles)\b/i;
const PREFEREES = /(google|samantha|daniel|serena|karen|moira|arthur|martha|xander|ellen|natural|neural|premium|enhanced)/i;
const score = (v, lang) =>
  (PREFEREES.test(v.name) ? 2 : 0) + (v.lang.replace("_", "-").toLowerCase().startsWith(PAR_DEFAUT[lang].toLowerCase()) ? 1 : 0);

export function listerVoix(lang = "en") {
  if (!synth) return [];
  return synth
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith(lang) && !GADGETS.test(v.name))
    .sort((a, b) => score(b, lang) - score(a, lang) || a.name.localeCompare(b.name));
}

export function lire(texte, lang = "en") {
  if (!synth) return;
  const { voix, vitesse } = getReglages();
  const toutes = listerVoix(lang);
  const u = new SpeechSynthesisUtterance(texte);
  u.voice = toutes.find((v) => v.name === voix?.[lang]) ?? toutes[0] ?? null;
  u.lang = u.voice?.lang ?? PAR_DEFAUT[lang] ?? lang;
  u.rate = vitesse || 0.95;
  synth.cancel();
  synth.speak(u);
}

// Certains navigateurs chargent la liste des voix en différé
synth?.getVoices();
