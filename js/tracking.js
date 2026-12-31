'use strict';

// ---------------------------------------------------------------- Reminders: vitamin D, diaper check, vaccines

// Each country's routine childhood schedule from birth to 5 years, with the names used in that
// country's own vaccine booklet (shown as guidance: the health centre has the final word).
// `id` is kept in the synced marks (`vac:<id>`); Portugal keeps its first ids.
// Portugal: Plano Nacional de Vacinação (DGS): hexavalente at 2 and 6 months, pentavalente at 4 and
// 18 months, pneumococcal and meningitis B at 2, 4 and 12 months, MenC and MMR at 12 months,
// tetravalente and MMR 2 at 5 years
const COUNTRIES = {
  PT: {
    name: [`Portugal`, `Portugal`, `Portugal`, `Portugal`, `Portugal`, `Portogallo`],
    plan: `Programa Nacional de Vacinação (PNV 2025/2026) + Opcionais`,
    vaccines: [
      {
        id: 'v0',
        months: 0,
        list: 'Vacina contra a Hepatite B — 1.ª dose (VHB 1) · Imunização contra o Vírus Sincicial Respiratório — sazonal outono/inverno (VSR / Nirsevimab) · Vacina contra a Tuberculose — grupos de risco (BCG - opcional)',
      },
      {
        id: 'v2',
        months: 2,
        list: 'Vacina Hexavalente: Difteria, Tétano, Tosse Convulsa, Haemophilus influenzae b, Poliomielite e Hepatite B — 1.ª dose (DTPaHibVIPVHB 1) · Vacina Pneumocócica 20-valente — 1.ª dose (Pn20 1) · Vacina contra a Doença Invasiva Meningocócica B — 1.ª dose (MenB 1) · Vacina contra o Rotavírus — 1.ª dose (Rota 1 - opcional)',
      },
      {
        id: 'v4',
        months: 4,
        list: 'Vacina Pentavalente: Difteria, Tétano, Tosse Convulsa, Haemophilus influenzae b e Poliomielite — 2.ª dose (DTPaHibVIP 2) · Vacina Pneumocócica 20-valente — 2.ª dose (Pn20 2) · Vacina contra a Doença Invasiva Meningocócica B — 2.ª dose (MenB 2) · Vacina contra o Rotavírus — 2.ª dose (Rota 2 - opcional)',
      },
      {
        id: 'v6',
        months: 6,
        list: 'Vacina Hexavalente: Difteria, Tétano, Tosse Convulsa, Haemophilus influenzae b, Poliomielite e Hepatite B — 3.ª dose (DTPaHibVIPVHB 3) · Vacina contra o Rotavírus — 3.ª dose, se esquema de 3 doses (Rota 3 - opcional) · Vacina contra a Gripe — anual sazonal a partir dos 6 meses (Gripe - opcional)',
      },
      {
        id: 'v12',
        months: 12,
        list: 'Vacina contra a Doença Invasiva Meningocócica ACWY — dose única (MenACWY) · Vacina contra Sarampo, Parotidite Epidémica e Rubéola — 1.ª dose (VASPR 1) · Vacina Pneumocócica 20-valente — 3.ª dose (Pn20 3) · Vacina contra a Doença Invasiva Meningocócica B — 3.ª dose (MenB 3) · Vacina contra a Varicela — 1.ª dose (Varicela 1 - opcional) · Vacina contra a Hepatite A — 1.ª dose (VHA 1 - opcional)',
      },
      {
        id: 'v18',
        months: 18,
        list: 'Vacina Pentavalente: Difteria, Tétano, Tosse Convulsa, Haemophilus influenzae b e Poliomielite — 4.ª dose (DTPaHibVIP 4) · Vacina contra a Hepatite A — 2.ª dose, 6 a 12 meses após a 1.ª (VHA 2 - opcional)',
      },
      {
        id: 'v60',
        months: 60,
        list: 'Vacina Tetravalente: Difteria, Tétano, Tosse Convulsa e Poliomielite — 5.ª dose (DTPaVIP 5) · Vacina contra Sarampo, Parotidite Epidémica e Rubéola — 2.ª dose (VASPR 2) · Vacina contra a Varicela — 2.ª dose (Varicela 2 - opcional)',
      },
    ],
    legend: 'PNV 2025/2026 (DGS): Pn20 substituiu Pn13 e MenACWY substituiu MenC aos 12 meses. A imunização contra o Vírus Sincicial Respiratório (VSR / Nirsevimab) é gratuita sazonalmente no outono/inverno. As vacinas assinaladas com "(... - opcional)" são extra-PNV recomendadas pela Sociedade Portuguesa de Pediatria ou para grupos de risco.',
    // Dia da Mãe: first Sunday of May
    mothers: 'may1',
  },
  BR: {
    name: [`Brazil`, `Brasil`, `Brasil`, `Brésil`, `Brasilien`, `Brasile`],
    plan: `Calendário Nacional de Vacinação (PNI)`,
    vaccines: [
      { id: 'br0', months: 0, list: 'BCG · Hepatite B' },
      { id: 'br2', months: 2, list: 'Penta 1 · VIP 1 · Pneumo 10 1 · Rotavírus 1' },
      { id: 'br3', months: 3, list: 'Meningo C 1' },
      { id: 'br4', months: 4, list: 'Penta 2 · VIP 2 · Pneumo 10 2 · Rotavírus 2' },
      { id: 'br5', months: 5, list: 'Meningo C 2' },
      { id: 'br6', months: 6, list: 'Penta 3 · VIP 3' },
      { id: 'br9', months: 9, list: 'Febre amarela' },
      { id: 'br12', months: 12, list: 'Tríplice viral 1 · Pneumo 10 reforço · Meningo C reforço' },
      { id: 'br15', months: 15, list: 'DTP reforço 1 · VIP reforço · Hepatite A · Tetra viral' },
      { id: 'br48', months: 48, list: 'DTP reforço 2 · Varicela · Febre amarela reforço' },
    ],
    legend: 'Penta: difteria, tétano, coqueluche, Hib, hepatite B · VIP: poliomielite · Tríplice viral: sarampo, caxumba, rubéola · Tetra viral: + varicela',
    mothers: 'may2',
  },
  ES: {
    name: [`Spain`, `Espanha`, `España`, `Espagne`, `Spanien`, `Spagna`],
    plan: `Calendario común de vacunación`,
    vaccines: [
      { id: 'es2', months: 2, list: 'Hexavalente 1 · Neumococo 1 · MenB 1' },
      { id: 'es4', months: 4, list: 'Hexavalente 2 · Neumococo 2 · MenC · MenB 2' },
      { id: 'es11', months: 11, list: 'Hexavalente 3 · Neumococo 3' },
      { id: 'es12', months: 12, list: 'Triple vírica 1 · MenACWY · MenB 3' },
      { id: 'es15', months: 15, list: 'Varicela 1' },
      { id: 'es36', months: 36, list: 'Triple vírica 2 · Varicela 2' },
    ],
    legend: 'Hexavalente: difteria, tétanos, tosferina, polio, Hib, hepatitis B · Triple vírica: sarampión, rubeola, parotiditis · MenB / MenC / MenACWY: meningococo',
    mothers: 'may1',
  },
  FR: {
    name: [`France`, `França`, `Francia`, `France`, `Frankreich`, `Francia`],
    plan: `Calendrier des vaccinations`,
    vaccines: [
      { id: 'fr2', months: 2, list: 'Hexavalent 1 · Pneumocoque 1' },
      { id: 'fr3', months: 3, list: 'Méningocoque B 1' },
      { id: 'fr4', months: 4, list: 'Hexavalent 2 · Pneumocoque 2' },
      { id: 'fr5', months: 5, list: 'Méningocoque B 2' },
      { id: 'fr6', months: 6, list: 'Méningocoque ACWY 1' },
      { id: 'fr11', months: 11, list: 'Hexavalent 3 · Pneumocoque 3' },
      { id: 'fr12', months: 12, list: 'ROR 1 · Méningocoque ACWY 2 · Méningocoque B 3' },
      { id: 'fr16', months: 16, list: 'ROR 2' },
    ],
    legend: 'Hexavalent : diphtérie, tétanos, coqueluche, polio, Hib, hépatite B · ROR : rougeole, oreillons, rubéole',
    mothers: 'mayLast',
  },
  DE: {
    name: [`Germany`, `Alemanha`, `Alemania`, `Allemagne`, `Deutschland`, `Germania`],
    plan: `STIKO-Impfkalender`,
    vaccines: [
      { id: 'de2', months: 2, list: '6-fach 1 · Pneumokokken 1 · MenB 1 · Rotaviren' },
      { id: 'de4', months: 4, list: '6-fach 2 · Pneumokokken 2 · MenB 2' },
      { id: 'de11', months: 11, list: '6-fach 3 · Pneumokokken 3 · MMR 1 · Varizellen 1' },
      { id: 'de12', months: 12, list: 'MenC · MenB 3' },
      { id: 'de15', months: 15, list: 'MMR 2 · Varizellen 2' },
    ],
    legend: '6-fach: Diphtherie, Tetanus, Keuchhusten, Polio, Hib, Hepatitis B · MMR: Masern, Mumps, Röteln',
    mothers: 'may2',
  },
  IT: {
    name: [`Italy`, `Itália`, `Italia`, `Italie`, `Italien`, `Italia`],
    plan: `Calendario vaccinale (PNPV)`,
    vaccines: [
      { id: 'it2', months: 2, list: 'Esavalente 1 · Pneumococco 1 · MenB 1 · Rotavirus' },
      { id: 'it4', months: 4, list: 'Esavalente 2 · Pneumococco 2 · MenB 2' },
      { id: 'it10', months: 10, list: 'Esavalente 3 · Pneumococco 3' },
      { id: 'it12', months: 12, list: 'MPRV 1 · MenACWY · MenB 3' },
      { id: 'it60', months: 60, list: 'DTPa-IPV · MPRV 2' },
    ],
    legend: 'Esavalente: difterite, tetano, pertosse, polio, Hib, epatite B · MPRV: morbillo, parotite, rosolia, varicella',
    mothers: 'may2',
  },
  GB: {
    name: [`United Kingdom`, `Reino Unido`, `Reino Unido`, `Royaume-Uni`, `Vereinigtes Königreich`, `Regno Unito`],
    plan: `NHS vaccination schedule`,
    vaccines: [
      { id: 'gb2', months: 2, list: '6-in-1 1 · MenB 1 · Rotavirus 1' },
      { id: 'gb3', months: 3, list: '6-in-1 2 · Pneumococcal 1 · Rotavirus 2' },
      { id: 'gb4', months: 4, list: '6-in-1 3 · MenB 2' },
      { id: 'gb12', months: 12, list: 'MMR 1 · Pneumococcal 2 · MenB 3' },
      { id: 'gb18', months: 18, list: '6-in-1 4 · MMRV' },
      { id: 'gb40', months: 40, list: '4-in-1 pre-school booster' },
    ],
    legend: '6-in-1: diphtheria, tetanus, whooping cough, polio, Hib, hepatitis B · MMR(V): measles, mumps, rubella (and chickenpox)',
    // Mothering Sunday: three weeks before Easter
    mothers: 'lent4',
  },
  US: {
    name: [`United States`, `Estados Unidos`, `Estados Unidos`, `États-Unis`, `USA`, `Stati Uniti`],
    plan: `CDC immunization schedule`,
    vaccines: [
      { id: 'us0', months: 0, list: 'HepB 1' },
      { id: 'us2', months: 2, list: 'DTaP 1 · Hib 1 · IPV 1 · PCV 1 · RV 1 · HepB 2' },
      { id: 'us4', months: 4, list: 'DTaP 2 · Hib 2 · IPV 2 · PCV 2 · RV 2' },
      { id: 'us6', months: 6, list: 'DTaP 3 · PCV 3 · RV 3 · HepB 3 · IPV 3 · Flu' },
      { id: 'us12', months: 12, list: 'MMR 1 · Varicella 1 · HepA 1 · Hib 4 · PCV 4' },
      { id: 'us15', months: 15, list: 'DTaP 4' },
      { id: 'us18', months: 18, list: 'HepA 2' },
      { id: 'us48', months: 48, list: 'DTaP 5 · IPV 4 · MMR 2 · Varicella 2' },
    ],
    legend: 'DTaP: diphtheria, tetanus, whooping cough · IPV: polio · PCV: pneumococcal · RV: rotavirus · MMR: measles, mumps, rubella',
    mothers: 'may2',
  },
  // Another country: the WHO's basic schedule
  XX: {
    name: [`Other country`, `Outro país`, `Otro país`, `Autre pays`, `Anderes Land`, `Altro paese`],
    plan: `WHO`,
    vaccines: [
      { id: 'who0', months: 0, list: 'BCG · HepB · OPV 0' },
      { id: 'who2', months: 2, list: 'DTP-HepB-Hib 1 · Polio 1 · PCV 1 · Rota 1' },
      { id: 'who3', months: 3, list: 'DTP-HepB-Hib 2 · Polio 2 · PCV 2 · Rota 2' },
      { id: 'who4', months: 4, list: 'DTP-HepB-Hib 3 · Polio 3 · IPV · PCV 3' },
      { id: 'who9', months: 9, list: 'Measles 1' },
      { id: 'who15', months: 15, list: 'Measles 2' },
      { id: 'who18', months: 18, list: 'DTP booster' },
    ],
    legend: 'DTP: diphtheria, tetanus, pertussis · HepB: hepatitis B · Hib: Haemophilus influenzae b · PCV: pneumococcal · Rota: rotavirus',
    mothers: 'may2',
  },
};
const COUNTRY_ORDER = ['PT', 'BR', 'ES', 'FR', 'DE', 'IT', 'GB', 'US', 'XX'];

// Round little flags (emoji flags show as letters on Windows)
const FLAG_SVG = {
  PT: '<rect width="24" height="24" fill="#E8333B"/><rect width="9.6" height="24" fill="#1F8A3B"/><circle cx="9.6" cy="12" r="4.2" fill="#FFD43B"/><circle cx="9.6" cy="12" r="2.4" fill="#fff" stroke="#E8333B" stroke-width="1"/>',
  BR: '<rect width="24" height="24" fill="#2BA84A"/><path d="M12 3.5 22 12 12 20.5 2 12z" fill="#FFD43B"/><circle cx="12" cy="12" r="4.6" fill="#2A4FA8"/><path d="M7.6 11.2q4.4-1.4 8.8 1.2" stroke="#fff" stroke-width="1" fill="none"/>',
  ES: '<rect width="24" height="24" fill="#E8333B"/><rect y="6" width="24" height="12" fill="#FFD43B"/>',
  FR: '<rect width="24" height="24" fill="#fff"/><rect width="8" height="24" fill="#2A4FA8"/><rect x="16" width="8" height="24" fill="#E8333B"/>',
  DE: '<rect width="24" height="8" fill="#2b2b2b"/><rect y="8" width="24" height="8" fill="#E8333B"/><rect y="16" width="24" height="8" fill="#FFD43B"/>',
  IT: '<rect width="24" height="24" fill="#fff"/><rect width="8" height="24" fill="#2BA84A"/><rect x="16" width="8" height="24" fill="#E8333B"/>',
  GB: '<rect width="24" height="24" fill="#2A4FA8"/><path d="M0 0 24 24M24 0 0 24" stroke="#fff" stroke-width="5"/><path d="M0 0 24 24M24 0 0 24" stroke="#E8333B" stroke-width="1.8"/><path d="M12 0v24M0 12h24" stroke="#fff" stroke-width="7"/><path d="M12 0v24M0 12h24" stroke="#E8333B" stroke-width="4"/>',
  US: '<rect width="24" height="24" fill="#fff"/><path d="M0 1.7h24M0 5.1h24M0 8.5h24M0 11.9h24M0 15.3h24M0 18.7h24M0 22.1h24" stroke="#E8333B" stroke-width="1.7"/><rect width="11" height="11.9" fill="#2A4FA8"/><g fill="#fff"><circle cx="3" cy="3" r="0.9"/><circle cx="7" cy="3" r="0.9"/><circle cx="5" cy="6" r="0.9"/><circle cx="3" cy="9" r="0.9"/><circle cx="7" cy="9" r="0.9"/></g>',
  XX: '<rect width="24" height="24" fill="#7CC4F2"/><path d="M5 6q4-2 6 1t-1 5-1 6-4-4-3-4 3-4zM14 4q5 1 6 5-2 2-4 1-3 2-1 5t2 5q-4 0-5-3t1-6-1-4 2-3z" fill="#5CB85C"/>',
};

function flagSvg(code) {
  return `<svg class="flag" viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="flag-${code}"><circle cx="12" cy="12" r="12"/></clipPath></defs>`
    + `<g clip-path="url(#flag-${code})">${FLAG_SVG[code] || FLAG_SVG.XX}</g><circle cx="12" cy="12" r="11.4" fill="none" stroke="rgba(0,0,0,0.12)" stroke-width="1.2"/></svg>`;
}

function countryInfo() {
  return COUNTRIES[config.country] || COUNTRIES.PT;
}

function countryName(code) {
  const info = COUNTRIES[code] || COUNTRIES.PT;

  return info.name[langCurrent()];
}

function vaccines() {
  return countryInfo().vaccines;
}

// What the short names mean (as in that country's vaccine booklet)
function vaccineNames() {
  return countryInfo().legend;
}

function vaccineTitle() {
  const info = countryInfo();

  return `${T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`)} (${info.plan})`;
}

function ageWords(months) {
  if (months === 0) {
    return T(`At birth`, `Ao nascer`, `Al nacer`, `À la naissance`, `Bei Geburt`, `Alla nascita`);
  }
  if (months % 12 === 0) {
    return `${months / 12} ${wordYear(months / 12)}`;
  }
  if (months > 12) {
    return `${Math.floor(months / 12)} ${wordYear(Math.floor(months / 12))} ${wordAnd()} ${months % 12} ${wordMonth(months % 12)}`;
  }
  return `${months} ${wordMonth(months)}`;
}

// The day number a vaccine visit is due: the same day of the month, months after birth
function vaccineDay(vaccine) {
  const month = config.birth_month - 1 + vaccine.months;
  const year = config.birth_year + Math.floor(month / 12);
  const realMonth = (month % 12) + 1;

  return dayNumberOf(year, realMonth, Math.min(config.birth_day, clockDaysInMonth(year, realMonth)));
}

function vaccineDone(vaccine) {
  return markGet('vac:' + vaccine.id, 0);
}

// The first visit not marked done, if it is due within a week or late by up to two months
function vaccineDue() {
  const today = todayNumber();

  for (const vaccine of vaccines()) {
    if (vaccineDone(vaccine)) {
      continue;
    }

    const day = vaccineDay(vaccine);

    if (day - today <= 7 && today - day <= 60) {
      return vaccine;
    }
    if (day > today) {
      return null;
    }
  }
  return null;
}

function vaccineName(vaccine) {
  return T(`Vaccines ${vaccine.months === 0 ? 'at birth' : 'at ' + ageWords(vaccine.months)}`, `Vacinas ${vaccine.months === 0 ? 'ao nascer' : 'dos ' + ageWords(vaccine.months)}`, `Vacunas ${vaccine.months === 0 ? 'al nacer' : 'de los ' + ageWords(vaccine.months)}`, `Vaccins ${vaccine.months === 0 ? 'de naissance' : 'des ' + ageWords(vaccine.months)}`, `Impfungen ${vaccine.months === 0 ? 'bei Geburt' : 'mit ' + ageWords(vaccine.months)}`, `Vaccini ${vaccine.months === 0 ? 'alla nascita' : 'dei ' + ageWords(vaccine.months)}`);
}

function vitdEntryForDay(day) {
  for (const record of moreList('vitd')) {
    if (clockDayNumber(record.start) === day) {
      return record;
    }
  }
  return null;
}

function vitdTimeForDay(day) {
  const entry = vitdEntryForDay(day);

  if (entry !== null) {
    return entry.start;
  }
  const value = Number(markGet('vitd:' + day, 0));

  return value > 1000000000 ? value : 0;
}

function vitdGiven(day) {
  return vitdEntryForDay(day) !== null || markGet('vitd:' + day, 0) !== 0;
}

function vitdAllEntries() {
  const result = [];
  const seenDays = {};

  for (const record of moreList('vitd')) {
    const day = clockDayNumber(record.start);

    if (seenDays[day]) {
      continue;
    }
    seenDays[day] = true;
    result.push({ id: record.id, start: record.start, day: day, legacy: false });
  }
  for (const [key, entry] of Object.entries(marks)) {
    if (!key.startsWith('vitd:') || !entry || !entry.v) {
      continue;
    }
    const day = Number(key.slice(5));

    if (!Number.isFinite(day) || seenDays[day]) {
      continue;
    }
    const value = Number(entry.v);

    seenDays[day] = true;
    result.push({ id: null, start: value > 1000000000 ? value : 0, day: day, legacy: true });
  }
  result.sort(function (a, b) {
    if (b.day !== a.day) {
      return b.day - a.day;
    }
    return b.start - a.start;
  });
  return result;
}

function vitdSave(startEpoch, existingRecord) {
  const newDay = clockDayNumber(startEpoch);
  const existingId = existingRecord && existingRecord.id ? existingRecord.id : null;
  const oldDay = existingRecord ? (existingRecord.start ? clockDayNumber(existingRecord.start) : existingRecord.day) : null;

  if (oldDay !== null && oldDay !== newDay) {
    markSet('vitd:' + oldDay, 0);
  }
  let targetId = existingId;

  for (const record of moreList('vitd').slice()) {
    if (clockDayNumber(record.start) === newDay && record.id !== existingId) {
      if (targetId === null) {
        targetId = record.id;
      } else {
        moreDelete('vitd', record.id);
      }
    }
  }
  const saved = moreSave('vitd', Object.assign({ start: startEpoch }, targetId ? { id: targetId } : {}));

  markSet('vitd:' + newDay, startEpoch);
  return saved;
}

function vitdDelete(record) {
  if (!record) {
    return;
  }
  const day = record.start ? clockDayNumber(record.start) : record.day;

  if (record.id) {
    moreDelete('vitd', record.id);
  }
  markSet('vitd:' + day, 0);
}

function vitdGiveCb() {
  vitdSave(clockNow(), null);
  happySound();
  alertClose();
  toast(T(`Vitamin D given today ✓`, `Vitamina D dada hoje ✓`, `Vitamina D dada hoy ✓`, `Vitamine D donnée aujourd'hui ✓`, `Vitamin D heute gegeben ✓`, `Vitamina D data oggi ✓`));
  refresh();
}

// Pop-ups on Home when a reminder is due, once each on this phone
function bathLastAt() {
  return Number(markGet('bath_at', 0) || 0);
}

function bathGivenToday(today) {
  const d = today === undefined ? todayNumber() : today;
  const last = bathLastAt();

  return last > 0 && clockDayNumber(last) === d;
}

function bathDueToday(today) {
  if (config.bath_days <= 0) {
    return false;
  }
  const d = today === undefined ? todayNumber() : today;
  const last = bathLastAt();

  return !last || (d - clockDayNumber(last)) >= config.bath_days;
}

function bathDaysLabel(days) {
  if (days <= 0) {
    return T(`Off`, `Desligado`, `Apagado`, `Désactivé`, `Aus`, `Spento`);
  }
  if (days === 1) {
    return T(`Every day`, `Todos os dias`, `Cada día`, `Chaque jour`, `Jeden Tag`, `Ogni giorno`);
  }
  return T(`Every ${days} days`, `A cada ${days} dias`, `Cada ${days} días`, `Tous les ${days} jours`, `Alle ${days} Tage`, `Ogni ${days} giorni`);
}

function bathGiveCb() {
  markSet('bath_at', clockNow());
  phoneSet('bath-asked', todayNumber());
  alertDismiss();
  happySound();
  heartShower(homeRefs ? homeRefs.ringBox : null, 12);
  toast(T(`Bath logged ✓`, `Banho registado ✓`, `Baño anotado ✓`, `Bain noté ✓`, `Bad eingetragen ✓`, `Bagnetto segnato ✓`));
  refresh();
  if (typeof pushPlanUpdate === 'function') {
    pushPlanUpdate();
  }
}

function stockItemStatus(record, today, atNow) {
  if (record.place === 'thawed') {
    const nowSec = atNow === undefined ? clockNow() : atNow;
    const thawedAt = Number(record.thawed_at || record.start);
    const expAt = thawedAt + THAWED_HOURS * 3600;
    const leftSec = expAt - nowSec;
    const state = leftSec <= 0 ? 'expired' : (leftSec <= THAWED_WARN_HOURS * 3600 ? 'soon' : 'thawed');

    return {
      record: record,
      limit: 1,
      ageDays: 0,
      left: leftSec <= 0 ? -1 : 0,
      leftSec: leftSec,
      expAt: expAt,
      thawed: true,
      warnDays: 1,
      state: state,
      alert: leftSec <= THAWED_WARN_HOURS * 3600,
    };
  }
  const d = today === undefined ? todayNumber() : today;
  const limit = record.place === 'freezer' ? FREEZER_DAYS : FRIDGE_DAYS;
  const ageDays = d - clockDayNumber(record.start);
  const left = limit - ageDays;
  const warnDays = record.place === 'freezer' ? Number(config.stock_freezer_warn || 0) : Number(config.stock_fridge_warn || 0);
  let state = 'ok';

  if (left < 0) {
    state = 'expired';
  } else if (left === 0) {
    state = 'today';
  } else if (warnDays > 0 && left <= warnDays) {
    state = 'soon';
  }
  return {
    record: record,
    limit: limit,
    ageDays: ageDays,
    left: left,
    leftSec: left * 86400,
    thawed: false,
    warnDays: warnDays,
    state: state,
    alert: warnDays > 0 && left <= warnDays,
  };
}

function stockExpiring(today) {
  return stockList().map(function (record) {
    return stockItemStatus(record, today);
  }).filter(function (item) {
    return item.alert;
  }).sort(function (a, b) {
    if (a.left !== b.left) {
      return a.left - b.left;
    }
    return (a.leftSec || 0) - (b.leftSec || 0);
  });
}

function stockItemLeftText(info) {
  if (info.thawed) {
    if (info.leftSec <= 0) {
      return T(`Expired (>24h)`, `Fora de prazo (>24h)`, `Caducada (>24h)`, `Expiré (>24h)`, `Abgelaufen (>24 Std.)`, `Scaduto (>24h)`);
    }
    const leftStr = clockFormatDuration(info.leftSec);

    return T(`${leftStr} left · max 24h`, `faltam ${leftStr} · máx. 24h`, `quedan ${leftStr} · máx. 24h`, `encore ${leftStr} · 24h max`, `noch ${leftStr} · max. 24 Std.`, `ancora ${leftStr} · max 24h`);
  }
  return stockLeftText(info.left);
}

function stockLeftText(left) {
  if (left < 0) {
    return T(`Expired`, `Fora de prazo`, `Caducada`, `Expiré`, `Abgelaufen`, `Scaduto`);
  }
  if (left === 0) {
    return T(`Expires today`, `Termina hoje`, `Caduca hoy`, `Expire aujourd'hui`, `Läuft heute ab`, `Scade oggi`);
  }
  if (left === 1) {
    return T(`1 day left`, `Falta 1 dia`, `Queda 1 día`, `Encore 1 jour`, `Noch 1 Tag`, `Manca 1 giorno`);
  }
  return T(`${left} days left`, `Faltam ${left} dias`, `Quedan ${left} días`, `Encore ${left} jours`, `Noch ${left} Tage`, `Ancora ${left} giorni`);
}

function stockWarnDaysLabel(days) {
  if (days <= 0) {
    return T(`Off`, `Desligado`, `Apagado`, `Désactivé`, `Aus`, `Spento`);
  }
  if (days === 1) {
    return T(`1 day`, `1 dia`, `1 día`, `1 jour`, `1 Tag`, `1 giorno`);
  }
  if (days === 7) {
    return T(`1 week`, `1 semana`, `1 semana`, `1 semaine`, `1 Woche`, `1 settimana`);
  }
  return T(`${days} days`, `${days} dias`, `${days} días`, `${days} jours`, `${days} Tage`, `${days} giorni`);
}

function reminderCheck() {
  if (!babyBorn() || alertBox !== null || loginOpen || currentScreen !== SCREEN_HOME
    || document.visibilityState === 'hidden' || document.querySelector('.mum') !== null || feedActive()) {
    return;
  }

  const now = clockNow();
  const today = todayNumber();
  const hour = clockSplit(now).hour;

  if (config.vitd_hour > 0 && hour >= config.vitd_hour && !vitdGiven(today)) {
    const lastAsked = Number(phoneGet('vitd-asked-at') || 0);

    if (lastAsked === 0 || clockDayNumber(lastAsked) !== today || (now - lastAsked) >= 3600) {
      phoneSet('vitd-asked-at', now);
      alertShow(MOOD_HAPPY, T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`), T(`Time for ${config.name}'s vitamin D drops.`, `Está na hora das gotinhas de vitamina D.`, `Es la hora de las gotitas de vitamina D.`, `C'est l'heure des gouttes de vitamine D.`, `Zeit für die Vitamin-D-Tropfen.`, `È l'ora delle gocce di vitamina D.`), T(`Given`, `Já dei`, `Ya se la di`, `C'est fait`, `Gegeben`, `Fatto`), vitdGiveCb, T(`Remind in 1h`, `Lembrar em 1h`, `Recordar en 1h`, `Rappeler dans 1h`, `In 1 Std. erinnern`, `Ricorda tra 1h`), null);
      return;
    }
  }

  if (config.bath_days > 0 && hour >= config.bath_hour && bathDueToday(today) && phoneGet('bath-asked') !== today) {
    phoneSet('bath-asked', today);
    alertShow(MOOD_HAPPY, T(`Bath time!`, `Hora do banho!`, `¡Hora del baño!`, `L'heure du bain !`, `Badezeit!`, `Ora del bagnetto!`), T(`Time for ${config.name}'s warm bath.`, `Está na hora do banho quentinho.`, `Es la hora del baño calentito.`, `C'est l'heure du bain chaud.`, `Zeit für das warme Bad.`, `È l'ora del bagnetto caldo.`), T(`Bath done`, `Já tomou`, `Ya se bañó`, `C'est fait`, `Gebadet`, `Fatto`), bathGiveCb, T(`Later`, `Depois`, `Después`, `Plus tard`, `Später`, `Dopo`), null);
    return;
  }

  const thawedAlert = stockList().filter(function (record) {
    return record.place === 'thawed';
  }).map(function (record) {
    return stockItemStatus(record, today, now);
  }).filter(function (item) {
    return item.alert;
  }).sort(function (a, b) {
    return (a.leftSec || 0) - (b.leftSec || 0);
  })[0] || null;

  if (thawedAlert !== null) {
    const level = thawedAlert.leftSec <= 0 ? 'expired' : 'soon';
    const askedKey = 'thaw-asked:' + thawedAlert.record.id;

    if (phoneGet(askedKey) !== level) {
      phoneSet(askedKey, level);
      alertShow(
        MOOD_NORMAL,
        level === 'expired'
          ? T(`Thawed milk expired (>24h)`, `Leite descongelado expirado (>24h)`, `Leche descongelada caducada (>24h)`, `Lait décongelé expiré (>24h)`, `Aufgetaute Milch abgelaufen (>24 Std.)`, `Latte scongelato scaduto (>24h)`)
          : T(`Thawed milk · use soon`, `Leite descongelado · usar já`, `Leche descongelada · usar pronto`, `Lait décongelé · utiliser vite`, `Aufgetaute Milch · bald nutzen`, `Latte scongelato · usare presto`),
        `${shortDate(thawedAlert.record.start)} · ${thawedAlert.record.ml} ml · ${stockItemLeftText(thawedAlert)}`,
        T(`See stock`, `Ver stock`, `Ver reserva`, `Voir réserve`, `Vorrat öffnen`, `Vedi scorta`),
        function () {
          alertDismiss();
          milkTab = 'stock';
          openPage('milk');
        },
        T(`Later`, `Depois`, `Después`, `Plus tard`, `Später`, `Dopo`),
        null
      );
      return;
    }
  }

  const expiring = stockExpiring(today);

  if (expiring.length > 0 && phoneGet('stock-asked') !== today) {
    phoneSet('stock-asked', today);
    const top = expiring[0];
    const extra = expiring.length > 1 ? ` (+${expiring.length - 1})` : '';

    alertShow(
      MOOD_NORMAL,
      T(`Milk expiry alert`, `Aviso de validade do leite`, `Aviso de caducidad`, `Alerte lait stocké`, `Milch-Haltbarkeit`, `Avviso scadenza latte`),
      `${placeName(top.record.place)} · ${top.record.ml} ml · ${stockItemLeftText(top)}${extra}`,
      T(`See stock`, `Ver stock`, `Ver reserva`, `Voir réserve`, `Vorrat öffnen`, `Vedi scorta`),
      function () {
        alertDismiss();
        milkTab = 'stock';
        openPage('milk');
      },
      T(`Later`, `Depois`, `Después`, `Plus tard`, `Später`, `Dopo`),
      null
    );
    return;
  }

  const last = markGet('diaper_at', 0);

  if (config.diaper_hours > 0 && last > 0 && now >= last + config.diaper_hours * 3600 && phoneGet('diaper-asked') !== last) {
    phoneSet('diaper-asked', last);
    alertShow(MOOD_NORMAL, T(`Diaper check`, `Ver a fralda`, `Revisar el pañal`, `Vérifier la couche`, `Windel prüfen`, `Controlla il pannolino`), T(`It has been ${config.diaper_hours} h since the last change.`, `Já passaram ${config.diaper_hours} h desde a última muda.`, `Han pasado ${config.diaper_hours} h desde el último cambio.`, `${config.diaper_hours} h depuis le dernier change.`, `${config.diaper_hours} Std. seit dem letzten Wechsel.`, `Sono passate ${config.diaper_hours} ore dall'ultimo cambio.`), T(`OK`, `Ok`, `Vale`, `OK`, `OK`, `OK`), alertDismiss);
    return;
  }

  const vaccine = config.vaccine_remind ? vaccineDue() : null;

  if (vaccine !== null && phoneGet('vac-asked') !== today) {
    phoneSet('vac-asked', today);

    const day = vaccineDay(vaccine);
    const when = dmy(day);

    alertShow(MOOD_HAPPY, vaccineName(vaccine), `${vaccine.list} · ${when}`, T(`Done`, `Já levou`, `Ya puesta`, `Fait`, `Erledigt`, `Fatto`), function () {
      markSet('vac:' + vaccine.id, today);
      alertDismiss();
      heartShower(homeRefs ? homeRefs.ringBox : null, 12);
    }, T(`Later`, `Depois`, `Después`, `Plus tard`, `Später`, `Dopo`), null);
  }
}

// The next moments for the notification bar: { id: at (epoch s) } with their texts
function reminderEvents(now, quiet) {
  const events = [];
  const today = clockDayNumber(now);
  const at = function (day, hour) {
    const date = new Date(day * 86400000 + 12 * 3600000);

    return Math.floor(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, 0, 0).getTime() / 1000);
  };

  const VITD_FOLLOWUPS = 8;
  const vitdSlots = [];

  if (config.setup_done !== 0 && config.vitd_hour > 0) {
    if (vitdGiven(today)) {
      vitdSlots.push(at(today + 1, config.vitd_hour));
    } else {
      for (let h = config.vitd_hour; h <= 23; h++) {
        const ts = at(today, h);

        if (ts > now) {
          vitdSlots.push(ts);
        }
      }
      if (vitdSlots.length === 0) {
        vitdSlots.push(at(today + 1, config.vitd_hour));
      }
    }
  }
  for (let i = 0; i <= VITD_FOLLOWUPS; i++) {
    const ts = vitdSlots[i] || 0;
    const id = i === 0 ? 'vitd' : `vitd_${i}`;

    events.push(Object.assign({ id: id, at: ts * 1000 }, ts ? {
      title: T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`),
      body: T(`Time for the vitamin D drops.`, `Está na hora das gotinhas de vitamina D.`, `Es la hora de las gotitas de vitamina D.`, `C'est l'heure des gouttes de vitamine D.`, `Zeit für die Vitamin-D-Tropfen.`, `È l'ora delle gocce di vitamina D.`),
      silent: quiet(ts),
    } : {}));
  }

  let bathAt = 0;

  if (config.setup_done !== 0 && config.bath_days > 0) {
    const lastBath = bathLastAt();
    const nextDay = lastBath > 0 ? Math.max(today, clockDayNumber(lastBath) + config.bath_days) : today;
    let ts = at(nextDay, config.bath_hour);

    if (ts <= now) {
      ts = at(nextDay + 1, config.bath_hour);
    }
    bathAt = ts;
  }
  events.push(Object.assign({ id: 'bath', at: bathAt * 1000 }, bathAt ? {
    title: T(`Bath time!`, `Hora do banho!`, `¡Hora del baño!`, `L'heure du bain !`, `Badezeit!`, `Ora del bagnetto!`),
    body: T(`Time for the warm bath.`, `Está na hora do banho quentinho.`, `Es la hora del baño calentito.`, `C'est l'heure du bain chaud.`, `Zeit für das warme Bad.`, `È l'ora del bagnetto caldo.`),
    silent: quiet(bathAt),
  } : {}));

  const last = markGet('diaper_at', 0);
  let diaper = config.setup_done !== 0 && config.diaper_hours > 0 && last > 0 ? last + config.diaper_hours * 3600 : 0;

  if (diaper <= now) {
    diaper = 0;
  }
  events.push(Object.assign({ id: 'diaper', at: diaper * 1000 }, diaper ? {
    title: T(`Diaper check`, `Ver a fralda`, `Revisar el pañal`, `Vérifier la couche`, `Windel prüfen`, `Controlla il pannolino`),
    body: T(`It has been ${config.diaper_hours} h since the last change.`, `Já passaram ${config.diaper_hours} h desde a última muda.`, `Han pasado ${config.diaper_hours} h desde el último cambio.`, `${config.diaper_hours} h depuis le dernier change.`, `${config.diaper_hours} Std. seit dem letzten Wechsel.`, `Sono passate ${config.diaper_hours} ore dall'ultimo cambio.`),
    silent: quiet(diaper),
  } : {}));

  let stockAt = 0;
  let stockPick = null;

  if (config.setup_done !== 0) {
    for (const record of stockList()) {
      const info = stockItemStatus(record, today, now);

      if (info.thawed) {
        const warnAt = info.expAt - THAWED_WARN_HOURS * 3600;
        const ts = warnAt > now ? warnAt : (info.expAt > now ? info.expAt : 0);

        if (ts > 0 && (!stockAt || ts < stockAt)) {
          stockAt = ts;
          stockPick = stockItemStatus(record, clockDayNumber(ts), ts);
        }
        continue;
      }
      if (info.warnDays <= 0) {
        continue;
      }
      const warnDay = clockDayNumber(record.start) + info.limit - info.warnDays;
      const targetDay = Math.max(today, warnDay);
      let ts = at(targetDay, 9);

      if (ts <= now) {
        ts = at(today + 1, 9);
      }
      if (!stockAt || ts < stockAt || (ts === stockAt && info.left < stockPick.left)) {
        stockAt = ts;
        stockPick = stockItemStatus(record, clockDayNumber(ts), ts);
      }
    }
  }
  events.push(Object.assign({ id: 'stock', at: stockAt * 1000 }, stockPick ? {
    title: stockPick.thawed
      ? T(`Thawed milk · 24h max`, `Leite descongelado · máx. 24h`, `Leche descongelada · máx. 24h`, `Lait décongelé · 24h max`, `Aufgetaute Milch · max. 24 Std.`, `Latte scongelato · max 24h`)
      : T(`Milk expiry alert`, `Aviso de validade do leite`, `Aviso de caducidad`, `Alerte lait stocké`, `Milch-Haltbarkeit`, `Avviso scadenza latte`),
    body: `${placeName(stockPick.record.place)} · ${stockPick.record.ml} ml · ${stockItemLeftText(stockPick)}`,
    silent: quiet(stockAt),
  } : {}));

  let vaccineAt = 0;
  let next = null;

  if (config.setup_done !== 0 && config.vaccine_remind) {
    for (const vaccine of vaccines()) {
      const when = at(vaccineDay(vaccine), PARTY_HOUR);

      if (!vaccineDone(vaccine) && when > now) {
        next = vaccine;
        vaccineAt = when;
        break;
      }
    }
  }
  events.push(Object.assign({ id: 'vaccine', at: vaccineAt * 1000 }, next ? {
    title: vaccineName(next),
    body: next.list,
    silent: quiet(vaccineAt),
  } : {}));
  return events;
}

function remindersShow(root) {
  const today = todayNumber();
  const vit = card(root, 'page-card', 40);

  label(vit, 'body', T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`));

  const hourRow = add(vit, el('div', 'page-row'));

  label(hourRow, 'small muted grow', T(`Remind me every day at`, `Lembrar todos os dias às`, `Recordar cada día a las`, `Me le rappeler chaque jour à`, `Täglich erinnern um`, `Ricordamelo ogni giorno alle`));

  const hourValue = el('span', 'small primary-text stepper-value', config.vitd_hour > 0 ? formatHour(config.vitd_hour, true) : T(`Off`, `Desligado`, `Apagado`, `Désactivé`, `Aus`, `Spento`));
  const stepHour = function (direction) {
    return function () {
      const options = [0, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
      const index = Math.max(0, options.indexOf(config.vitd_hour));

      config.vitd_hour = options[clamp(index + direction, 0, options.length - 1)];
      storeSaveConfig();
      clickSound();
      refresh();
    };
  };

  button(hourRow, 'soft round', '−', stepHour(-1));
  hourRow.appendChild(hourValue);
  button(hourRow, 'soft round', '+', stepHour(1));
  if (config.vitd_hour > 0) {
    label(vit, 'small muted', T(`If logged early, today's alert is turned off; otherwise it reminds every 1h.`, `Se registada antes, o alerta de hoje é desativado; senão relembra a cada 1h.`, `Si se anota antes, se desactiva el aviso de hoy; si no, recuerda cada 1h.`, `Si notée avant, l'alerte du jour est coupée ; sinon rappel toutes les 1h.`, `Bei früherer Gabe entfällt der heutige Hinweis; sonst jede Std. erinnern.`, `Se segnata prima, l'avviso di oggi si spegne; altrimenti ricorda ogni 1h.`));
  }
  if (vitdGiven(today)) {
    const vitdRow = add(vit, el('div', 'vitd-given-row'));
    const vitdTs = vitdTimeForDay(today);

    label(vitdRow, 'small primary-text', vitdTs
      ? T(`Given today · ${timeOf(vitdTs)} ✓`, `Dada hoje · ${timeOf(vitdTs)} ✓`, `Dada hoy · ${timeOf(vitdTs)} ✓`, `Donnée aujourd'hui · ${timeOf(vitdTs)} ✓`, `Heute gegeben · ${timeOf(vitdTs)} ✓`, `Data oggi · ${timeOf(vitdTs)} ✓`)
      : T(`Given today ✓`, `Dada hoje ✓`, `Dada hoy ✓`, `Donnée aujourd'hui ✓`, `Heute gegeben ✓`, `Data oggi ✓`));
    button(vitdRow, 'soft', T(`Edit`, `Editar`, `Editar`, `Modifier`, `Bearbeiten`, `Modifica`), function () {
      clickSound();
      vitdEditor(vitdEntryForDay(today) || { id: null, start: vitdTs, day: today, legacy: true });
    });
  } else {
    button(vit, 'primary', T(`Given today`, `Dei hoje`, `Dada hoy`, `Donnée aujourd'hui`, `Heute gegeben`, `Data oggi`), vitdGiveCb);
  }

  const bath = card(root, 'page-card', 50);

  label(bath, 'body', T(`Bath`, `Banho`, `Baño`, `Bain`, `Bad`, `Bagnetto`));

  const bathFreqRow = add(bath, el('div', 'page-row'));

  label(bathFreqRow, 'small muted grow', T(`Remind me`, `Lembrar`, `Recordar`, `Rappeler`, `Erinnern`, `Ricorda`));

  const bathDayOpts = [0, 1, 2, 3];
  const stepBathDays = function (direction) {
    return function () {
      const idx = bathDayOpts.indexOf(config.bath_days);

      config.bath_days = bathDayOpts[clamp((idx < 0 ? 0 : idx) + direction, 0, bathDayOpts.length - 1)];
      storeSaveConfig();
      clickSound();
      if (typeof pushPlanUpdate === 'function') {
        pushPlanUpdate();
      }
      refresh();
    };
  };

  button(bathFreqRow, 'soft round', '−', stepBathDays(-1));
  bathFreqRow.appendChild(el('span', 'small primary-text stepper-value', bathDaysLabel(config.bath_days)));
  button(bathFreqRow, 'soft round', '+', stepBathDays(1));

  if (config.bath_days > 0) {
    const bathHourRow = add(bath, el('div', 'page-row'));

    label(bathHourRow, 'small muted grow', T(`At`, `Às`, `A las`, `À`, `Um`, `Alle`));

    const bathHourOpts = [9, 10, 11, 12, 16, 17, 18, 19, 20, 21];
    const stepBathHour = function (direction) {
      return function () {
        const idx = bathHourOpts.indexOf(config.bath_hour);

        config.bath_hour = bathHourOpts[clamp((idx < 0 ? 7 : idx) + direction, 0, bathHourOpts.length - 1)];
        storeSaveConfig();
        clickSound();
        if (typeof pushPlanUpdate === 'function') {
          pushPlanUpdate();
        }
        refresh();
      };
    };

    button(bathHourRow, 'soft round', '−', stepBathHour(-1));
    bathHourRow.appendChild(el('span', 'small primary-text stepper-value', formatHour(config.bath_hour, true)));
    button(bathHourRow, 'soft round', '+', stepBathHour(1));
  }

  const lastBath = bathLastAt();

  if (bathGivenToday(today)) {
    const bathDoneRow = add(bath, el('div', 'vitd-given-row'));

    label(bathDoneRow, 'small primary-text', T(`Given today · ${timeOf(lastBath)} ✓`, `Dado hoje · ${timeOf(lastBath)} ✓`, `Dado hoy · ${timeOf(lastBath)} ✓`, `Fait aujourd'hui · ${timeOf(lastBath)} ✓`, `Heute gebadet · ${timeOf(lastBath)} ✓`, `Fatto oggi · ${timeOf(lastBath)} ✓`));
    button(bathDoneRow, 'soft', T(`Undo`, `Desfazer`, `Deshacer`, `Annuler`, `Rückgängig`, `Annulla`), function () {
      markSet('bath_at', 0);
      clickSound();
      if (typeof pushPlanUpdate === 'function') {
        pushPlanUpdate();
      }
      refresh();
    });
  } else {
    if (lastBath > 0) {
      const ago = today - clockDayNumber(lastBath);

      label(bath, 'small muted', ago === 1
        ? T(`Last bath: yesterday`, `Último banho: ontem`, `Último baño: ayer`, `Dernier bain : hier`, `Letztes Bad: gestern`, `Ultimo bagnetto: ieri`)
        : T(`Last bath: ${ago} days ago`, `Último banho: há ${ago} dias`, `Último baño: hace ${ago} días`, `Dernier bain : il y a ${ago} jours`, `Letztes Bad: vor ${ago} Tagen`, `Ultimo bagnetto: ${ago} giorni fa`));
    }
    button(bath, 'primary', T(`Bath given today`, `Banho dado hoje`, `Baño dado hoy`, `Bain donné aujourd'hui`, `Heute gebadet`, `Bagnetto fatto oggi`), bathGiveCb);
  }

  const diaper = card(root, 'page-card', 60);
  const diaperRow = add(diaper, el('div', 'page-row'));

  label(diaperRow, 'small grow', T(`Diaper check`, `Ver a fralda após`, `Revisar el pañal tras`, `Vérifier la couche après`, `Windel prüfen nach`, `Controlla il pannolino dopo`));

  const diaperOpts = [0, -1, 1, 2, 3, 4, 5, 6];
  const stepDiaper = function (direction) {
    return function () {
      const idx = diaperOpts.indexOf(config.diaper_hours);
      const next = clamp((idx < 0 ? 0 : idx) + direction, 0, diaperOpts.length - 1);

      config.diaper_hours = diaperOpts[next];
      storeSaveConfig();
      clickSound();
      refresh();
    };
  };
  const diaperValueText = config.diaper_hours === -1
    ? T(`Before feeding`, `Antes da alimentação`, `Antes de la toma`, `Avant la tétée`, `Vor dem Stillen`, `Prima della poppata`)
    : (config.diaper_hours > 0 ? `${config.diaper_hours} h` : T(`Off`, `Desligado`, `Apagado`, `Désactivé`, `Aus`, `Spento`));

  button(diaperRow, 'soft round', '−', stepDiaper(-1));
  diaperRow.appendChild(el('span', 'small primary-text stepper-value', diaperValueText));
  button(diaperRow, 'soft round', '+', stepDiaper(1));

  const lastDiaper = markGet('diaper_at', 0);

  if (config.diaper_hours === -1) {
    label(diaper, 'small muted', T(`Reminds you to check the diaper before feeding, together with the Milk time alert.`, `Lembra de ver a fralda antes da alimentação, junto com o aviso da Hora do Leite.`, `Te recuerda revisar el pañal antes de la toma, junto con el aviso de Hora de la leche.`, `Rappelle de vérifier la couche avant la tétée, avec l'alerte Heure du lait.`, `Erinnert vor dem Füttern an die Windel, zusammen mit dem Milchzeit-Hinweis.`, `Ricorda di controllare il pannolino prima della poppata, insieme all'avviso Ora del latte.`));
  } else {
    label(diaper, 'small muted', lastDiaper > 0
      ? T(`Last change ${clockFormatDuration(clockNow() - lastDiaper)} ago`, `Última muda há ${clockFormatDuration(clockNow() - lastDiaper)}`, `Último cambio hace ${clockFormatDuration(clockNow() - lastDiaper)}`, `Dernier change il y a ${clockFormatDuration(clockNow() - lastDiaper)}`, `Letzter Wechsel vor ${clockFormatDuration(clockNow() - lastDiaper)}`, `Ultimo cambio ${clockFormatDuration(clockNow() - lastDiaper)} fa`)
      : T(`Counts from the next diaper logged in Home or Log.`, `Conta a partir da próxima fralda registada no Início ou Registo.`, `Cuenta desde el próximo pañal anotado en Inicio o Registro.`, `Compte à partir de la prochaine couche notée dans Accueil ou Journal.`, `Zählt ab der nächsten Windel in Start oder Protokoll.`, `Conta dal prossimo pannolino segnato in Home o Registro.`));
  }

  const stockCard = card(root, 'page-card', 70);

  label(stockCard, 'body', T(`Stored milk expiry`, `Validade do leite guardado`, `Caducidad de la leche`, `Péremption du lait`, `Haltbarkeit Muttermilch`, `Scadenza latte conservato`));

  const freezerRow = add(stockCard, el('div', 'page-row'));

  label(freezerRow, 'small muted grow', T(`Freezer (6 mo)`, `Congelador (6 meses)`, `Congelador (6 meses)`, `Congélateur (6 mois)`, `Gefrierfach (6 Mon.)`, `Freezer (6 mesi)`));

  const freezerOpts = [0, 1, 2, 3, 5, 7];
  const stepFreezer = function (direction) {
    return function () {
      const idx = freezerOpts.indexOf(Number(config.stock_freezer_warn || 0));

      config.stock_freezer_warn = freezerOpts[clamp((idx < 0 ? 5 : idx) + direction, 0, freezerOpts.length - 1)];
      storeSaveConfig();
      clickSound();
      if (typeof pushPlanUpdate === 'function') {
        pushPlanUpdate();
      }
      refresh();
    };
  };

  button(freezerRow, 'soft round', '−', stepFreezer(-1));
  freezerRow.appendChild(el('span', 'small primary-text stepper-value', stockWarnDaysLabel(Number(config.stock_freezer_warn || 0))));
  button(freezerRow, 'soft round', '+', stepFreezer(1));

  const fridgeRow = add(stockCard, el('div', 'page-row'));

  label(fridgeRow, 'small muted grow', T(`Fridge (${FRIDGE_DAYS} d)`, `Frigorífico (${FRIDGE_DAYS} dias)`, `Nevera (${FRIDGE_DAYS} días)`, `Frigo (${FRIDGE_DAYS} j)`, `Kühlschrank (${FRIDGE_DAYS} T.)`, `Frigo (${FRIDGE_DAYS} g)`));

  const fridgeOpts = [0, 1, 2];
  const stepFridge = function (direction) {
    return function () {
      const idx = fridgeOpts.indexOf(Number(config.stock_fridge_warn || 0));

      config.stock_fridge_warn = fridgeOpts[clamp((idx < 0 ? 1 : idx) + direction, 0, fridgeOpts.length - 1)];
      storeSaveConfig();
      clickSound();
      if (typeof pushPlanUpdate === 'function') {
        pushPlanUpdate();
      }
      refresh();
    };
  };

  button(fridgeRow, 'soft round', '−', stepFridge(-1));
  fridgeRow.appendChild(el('span', 'small primary-text stepper-value', stockWarnDaysLabel(Number(config.stock_fridge_warn || 0))));
  button(fridgeRow, 'soft round', '+', stepFridge(1));

  const expiringNow = stockExpiring(today);

  if (expiringNow.length > 0) {
    const expRow = add(stockCard, el('div', 'vitd-given-row'));

    label(expRow, 'small warn', T(`${expiringNow.length} stored ${expiringNow.length === 1 ? 'bottle' : 'bottles'} expiring or expired`, `${expiringNow.length} ${expiringNow.length === 1 ? 'frasco a expirar ou fora de prazo' : 'frascos a expirar ou fora de prazo'}`, `${expiringNow.length} ${expiringNow.length === 1 ? 'toma por caducar o caducada' : 'tomas por caducar o caducadas'}`, `${expiringNow.length} ${expiringNow.length === 1 ? 'réserve bientôt expirée ou expirée' : 'réserves bientôt expirées ou expirées'}`, `${expiringNow.length} ${expiringNow.length === 1 ? 'Portion läuft ab / abgelaufen' : 'Portionen laufen ab / abgelaufen'}`, `${expiringNow.length} ${expiringNow.length === 1 ? 'porzione in scadenza o scaduta' : 'porzioni in scadenza o scadute'}`));
    button(expRow, 'soft', T(`See stock`, `Ver stock`, `Ver reserva`, `Voir réserve`, `Vorrat öffnen`, `Vedi scorta`), function () {
      milkTab = 'stock';
      openPage('milk');
    });
  } else if (stockList().length > 0) {
    label(stockCard, 'small muted', T(`All stored milk is within date.`, `Todo o leite guardado está dentro da validade.`, `Toda la leche guardada está en fecha.`, `Tout le lait stocké est encore bon.`, `Die gesamte Milch ist noch haltbar.`, `Tutto il latte conservato è valido.`));
  } else {
    label(stockCard, 'small muted', T(`Warns between 1 week and 1 day before stored milk expires.`, `Avisa entre 1 semana e 1 dia antes de terminar a validade do leite guardado.`, `Avisa entre 1 semana y 1 día antes de que caduque la leche guardada.`, `Alerte entre 1 semaine et 1 jour avant la péremption du lait stocké.`, `Warnt 1 Woche bis 1 Tag vor Ablauf der gelagerten Milch.`, `Avvisa da 1 settimana a 1 giorno prima della scadenza del latte.`));
  }

  const vac = card(root, 'page-card', 80);
  const vacHead = add(vac, el('div', 'page-row'));

  label(vacHead, 'body grow', vaccineTitle());

  const remind = add(vacHead, el('label', 'switch'));
  const input = add(remind, el('input'));

  input.type = 'checkbox';
  input.checked = config.vaccine_remind !== 0;
  add(remind, el('span', 'knob'));
  input.addEventListener('change', function () {
    config.vaccine_remind = input.checked ? 1 : 0;
    storeSaveConfig();
  });
  label(vac, 'small muted', T(`Tap a visit to mark it done. Always check the vaccine booklet with your health centre.`, `Toca numa consulta para a marcar como feita. Confirma sempre no boletim de vacinas com o centro de saúde.`, `Toca una visita para marcarla como hecha. Confírmalo siempre con tu centro de salud.`, `Touchez une visite pour la marquer faite. Vérifiez toujours avec votre centre de santé.`, `Tippe auf einen Termin, um ihn abzuhaken. Prüfe immer den Impfpass mit der Praxis.`, `Tocca una visita per segnarla come fatta. Controlla sempre con il tuo centro vaccinale.`));

  const list = add(vac, el('div', 'log-list'));

  for (const vaccine of vaccines()) {
    const day = vaccineDay(vaccine);
    const done = vaccineDone(vaccine);
    const row = logRow(list, 'vac-row' + (done ? ' done' : '') + (!done && day - today <= 7 && today - day <= 60 ? ' due' : ''), function () {
      clickSound();
      markSet('vac:' + vaccine.id, done ? 0 : today);
      if (!done) {
        heartShower(row, 8);
      }
      setTimeout(refresh, done ? 0 : 500);
    });

    add(row, el('span', 'vac-check', done ? '✓' : ''));

    const text = add(row, el('span', ''));

    add(text, el('div', '', ageWords(vaccine.months)));

    const itemsBox = add(text, el('div', 'vac-items'));

    for (const part of vaccine.list.split(' · ')) {
      const isOpt = /opcional\)/i.test(part);
      const itemEl = add(itemsBox, el('div', 'vac-item' + (isOpt ? ' opt' : '')));

      if (isOpt) {
        const match = /^(.*?)(\([^)]*opcional\))$/i.exec(part);

        if (match) {
          itemEl.appendChild(document.createTextNode('• ' + match[1].trim()));
          add(itemEl, el('span', 'vac-opt-tag', match[2]));
        } else {
          itemEl.textContent = '• ' + part;
        }
      } else {
        itemEl.textContent = '• ' + part;
      }
    }
    add(row, el('span', 'small vac-when', done ? dayName(done) : dayName(day)));
  }
  label(vac, 'small muted', vaccineNames());
}

pageRegister('reminders', {
  icon: 'art_heart',
  title: function () {
    return T(`Reminders`, `Lembretes`, `Recordatorios`, `Rappels`, `Erinnerungen`, `Promemoria`);
  },
  note: function () {
    return T(`Vitamin D, bath, diaper, stock, vaccines`, `Vitamina D, banho, fralda, stock, vacinas`, `Vitamina D, baño, pañal, reserva, vacunas`, `Vitamine D, bain, couche, réserve, vaccins`, `Vitamin D, Bad, Windel, Vorrat, Impfungen`, `Vitamina D, bagnetto, pannolino, scorta, vaccini`);
  },
  show: remindersShow,
});

// ---------------------------------------------------------------- Small form helpers for the pages

function isoToDmy(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));

  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

// Custom Monday-first calendar popup returning YYYY-MM-DD while displaying DD/MM/AAAA everywhere
function openDatePicker(currentIso, maxIso, onPick) {
  const nowParts = clockSplit(clockNow());
  const parsed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(currentIso || '');
  let viewYear = parsed ? Number(parsed[1]) : nowParts.year;
  let viewMonth = parsed ? Number(parsed[2]) : nowParts.month;
  const selectedIso = parsed ? currentIso : `${nowParts.year}-${pad2(nowParts.month)}-${pad2(nowParts.day)}`;
  const todayIso = `${nowParts.year}-${pad2(nowParts.month)}-${pad2(nowParts.day)}`;
  const maxVal = maxIso || '';
  const backdrop = add(document.body, el('div', 'cal-backdrop'));
  const pop = add(backdrop, el('div', 'cal-pop'));
  const head = add(pop, el('div', 'cal-head'));
  const prevBtn = button(head, 'soft round', '‹', function () {
    clickSound();
    viewMonth--;
    if (viewMonth < 1) {
      viewMonth = 12;
      viewYear--;
    }
    render();
  });
  const titleEl = add(head, el('div', 'cal-title', ''));
  const nextBtn = button(head, 'soft round', '›', function () {
    clickSound();
    viewMonth++;
    if (viewMonth > 12) {
      viewMonth = 1;
      viewYear++;
    }
    render();
  });

  prevBtn.setAttribute('aria-label', T('Previous month', 'Mês anterior', 'Mes anterior', 'Mois précédent', 'Vorheriger Monat', 'Mese precedente'));
  nextBtn.setAttribute('aria-label', T('Next month', 'Mês seguinte', 'Mes siguiente', 'Mois suivant', 'Nächster Monat', 'Mese successivo'));

  const weekRow = add(pop, el('div', 'cal-weekdays'));

  // Always starts on Monday (WEEKDAYS[lang][0] = Mon / seg / ...)
  for (let w = 0; w < 7; w++) {
    add(weekRow, el('span', '', WEEKDAYS[langCurrent()][w]));
  }

  const grid = add(pop, el('div', 'cal-days'));
  const foot = add(pop, el('div', 'cal-foot'));

  function close() {
    backdrop.remove();
  }

  backdrop.addEventListener('click', function (event) {
    if (event.target === backdrop) {
      close();
    }
  });

  button(foot, 'soft', wordToday(), function () {
    clickSound();
    const pick = maxVal && todayIso > maxVal ? maxVal : todayIso;

    onPick(pick);
    close();
  });
  button(foot, 'soft', T('Close', 'Fechar', 'Cerrar', 'Fermer', 'Schließen', 'Chiudi'), function () {
    clickSound();
    close();
  });

  function render() {
    titleEl.textContent = `${clockMonthName(viewMonth)} ${viewYear}`;
    grid.textContent = '';

    const firstWeekday = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7;
    const totalDays = clockDaysInMonth(viewYear, viewMonth);

    for (let i = 0; i < firstWeekday; i++) {
      add(grid, el('span', ''));
    }
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${viewYear}-${pad2(viewMonth)}-${pad2(d)}`;
      const btn = add(grid, el('button', 'cal-day' + (iso === selectedIso ? ' selected' : '') + (iso === todayIso ? ' today' : ''), String(d)));

      btn.type = 'button';
      if (maxVal && iso > maxVal) {
        btn.disabled = true;
      } else {
        btn.addEventListener('click', function () {
          clickSound();
          onPick(iso);
          close();
        });
      }
    }
  }
  render();
}

// Custom time picker respecting config.clock_12h (24H vs 12H AM/PM) everywhere:
// up/down chevron arrows + smooth scroll-snap hour and minute drum wheels only
function openTimePicker(currentHHMM, onPick) {
  const ITEM_H = 42;
  const nowParts = clockSplit(clockNow());
  const parsed = /^(\d{1,2}):(\d{2})/.exec(String(currentHHMM || ''));
  let hour = parsed ? clamp(Number(parsed[1]), 0, 23) : nowParts.hour;
  let minute = parsed ? clamp(Number(parsed[2]), 0, 59) : nowParts.minute;
  const is12 = Boolean(config && config.clock_12h);
  const backdrop = add(document.body, el('div', 'cal-backdrop'));
  const pop = add(backdrop, el('div', 'cal-pop time-pop'));

  const upSvg = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const downSvg = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // ---- Dual scroll-snap drum wheels with independent sync state
  const wheelsRow = add(pop, el('div', 'time-wheels'));
  const hourValues = is12 ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : Array.from({ length: 24 }, function (_, i) { return i; });
  const minValues = Array.from({ length: 60 }, function (_, i) { return i; });

  function buildWheel(colTitle, values, formatFn, onSelect, upLabel, downLabel) {
    const col = add(wheelsRow, el('div', 'time-wheel-col'));

    add(col, el('div', 'time-wheel-label', colTitle));

    const upBtn = button(col, 'soft time-nudge', undefined, null);

    upBtn.innerHTML = upSvg;
    upBtn.setAttribute('aria-label', upLabel);

    const wrap = add(col, el('div', 'time-wheel-wrap'));

    add(wrap, el('div', 'time-wheel-band'));
    const scroller = add(wrap, el('div', 'time-wheel'));
    const items = [];
    let syncing = false;
    let syncTargetTop = 0;
    let syncReleaseTimer = 0;
    let scrollTimer = 0;

    function highlight(idx) {
      items.forEach(function (node, i) {
        node.classList.toggle('active', i === idx);
      });
    }

    function currentIdx() {
      return clamp(Math.round(scroller.scrollTop / ITEM_H), 0, values.length - 1);
    }

    values.forEach(function (val) {
      const btn = add(scroller, el('button', 'time-wheel-item', formatFn(val)));

      btn.type = 'button';
      btn.dataset.val = String(val);
      btn.addEventListener('click', function () {
        clickSound();
        onSelect(val, true);
      });
      items.push(btn);
    });

    scroller.addEventListener('scroll', function () {
      const idx = currentIdx();

      highlight(idx);
      if (syncing) {
        if (Math.abs(scroller.scrollTop - syncTargetTop) <= 1) {
          return;
        }
        syncing = false;
        clearTimeout(syncReleaseTimer);
      }
      onSelect(values[idx], false);
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(function () {
        const settled = currentIdx();

        highlight(settled);
        onSelect(values[settled], false);
      }, 80);
    }, { passive: true });

    const downBtn = button(col, 'soft time-nudge', undefined, null);

    downBtn.innerHTML = downSvg;
    downBtn.setAttribute('aria-label', downLabel);

    return {
      scroller: scroller,
      items: items,
      upBtn: upBtn,
      downBtn: downBtn,
      values: values,
      getValue: function () {
        return values[currentIdx()];
      },
      setValue: function (val, smooth, forceScroll) {
        const idx = values.indexOf(val);

        if (idx < 0) {
          return;
        }
        highlight(idx);
        const targetTop = idx * ITEM_H;

        if (forceScroll !== false && Math.abs(scroller.scrollTop - targetTop) > 1) {
          syncing = true;
          syncTargetTop = targetTop;
          clearTimeout(syncReleaseTimer);
          if (smooth && scroller.scrollTo) {
            scroller.scrollTo({ top: targetTop, behavior: 'smooth' });
          } else {
            scroller.scrollTop = targetTop;
          }
          syncReleaseTimer = setTimeout(function () {
            syncing = false;
          }, smooth ? 260 : 80);
        }
      },
      destroy: function () {
        clearTimeout(syncReleaseTimer);
        clearTimeout(scrollTimer);
      },
    };
  }

  function applyHourValue(val) {
    if (is12) {
      const pm = hour >= 12;
      const h12 = val % 12;

      hour = pm ? h12 + 12 : h12;
    } else {
      hour = clamp(val, 0, 23);
    }
  }

  const hourWheel = buildWheel(
    T('Hour', 'Hora', 'Hora', 'Heure', 'Std.', 'Ora'),
    hourValues,
    function (v) { return is12 ? String(v) : pad2(v); },
    function (v, fromTap) {
      applyHourValue(v);
      if (fromTap) {
        paint(true);
      } else {
        paintAmPm();
      }
    },
    T('Previous hour', 'Hora anterior', 'Hora anterior', 'Heure précédente', 'Vorherige Stunde', 'Ora precedente'),
    T('Next hour', 'Hora seguinte', 'Hora siguiente', 'Heure suivante', 'Nächste Stunde', 'Ora successiva')
  );

  add(wheelsRow, el('div', 'time-wheels-sep', ':'));

  const minWheel = buildWheel(
    T('Min', 'Min', 'Min', 'Min', 'Min', 'Min'),
    minValues,
    pad2,
    function (v, fromTap) {
      minute = clamp(v, 0, 59);
      if (fromTap) {
        paint(true);
      }
    },
    T('Previous minute', 'Minuto anterior', 'Minuto anterior', 'Minute précédente', 'Vorherige Minute', 'Minuto precedente'),
    T('Next minute', 'Minuto seguinte', 'Minuto siguiente', 'Minute suivante', 'Nächste Minute', 'Minuto successivo')
  );

  let amBtn = null;
  let pmBtn = null;

  if (is12) {
    const ampm = add(wheelsRow, el('div', 'segment time-ampm'));

    amBtn = button(ampm, '', 'AM', function () {
      clickSound();
      if (hour >= 12) {
        hour -= 12;
        paintAmPm();
      }
    });
    pmBtn = button(ampm, '', 'PM', function () {
      clickSound();
      if (hour < 12) {
        hour += 12;
        paintAmPm();
      }
    });
  }

  const foot = add(pop, el('div', 'cal-foot'));

  function close() {
    hourWheel.destroy();
    minWheel.destroy();
    backdrop.remove();
  }

  function paintAmPm() {
    if (amBtn && pmBtn) {
      amBtn.classList.toggle('on', hour < 12);
      pmBtn.classList.toggle('on', hour >= 12);
    }
  }

  function paint(smooth) {
    const dispHour = is12 ? (hour % 12 || 12) : hour;

    paintAmPm();
    hourWheel.setValue(dispHour, Boolean(smooth), true);
    minWheel.setValue(minute, Boolean(smooth), true);
  }

  let lastStepAt = 0;

  function stepHour(delta) {
    const nowMs = Date.now();
    const smooth = (nowMs - lastStepAt) >= 180;

    lastStepAt = nowMs;
    clickSound();
    if (is12) {
      const pm = hour >= 12;
      const h12 = ((hour % 12) + 12 + delta) % 12;

      hour = pm ? h12 + 12 : h12;
    } else {
      hour = (hour + 24 + delta) % 24;
    }
    paint(smooth);
  }

  function stepMin(delta) {
    const nowMs = Date.now();
    const smooth = (nowMs - lastStepAt) >= 180;

    lastStepAt = nowMs;
    clickSound();
    minute = (minute + 60 + delta) % 60;
    paint(smooth);
  }

  holdRepeat(hourWheel.upBtn, function () { stepHour(-1); });
  holdRepeat(hourWheel.downBtn, function () { stepHour(1); });
  holdRepeat(minWheel.upBtn, function () { stepMin(-1); });
  holdRepeat(minWheel.downBtn, function () { stepMin(1); });

  backdrop.addEventListener('click', function (event) {
    if (event.target === backdrop) {
      close();
    }
  });
  button(foot, 'soft', T(`Now`, `Agora`, `Ahora`, `Maintenant`, `Jetzt`, `Ora`), function () {
    clickSound();
    const cur = clockSplit(clockNow());

    hour = cur.hour;
    minute = cur.minute;
    paint(true);
  });
  button(foot, 'soft', wordCancel(), function () {
    clickSound();
    close();
  });
  button(foot, 'primary', T(`OK`, `OK`, `OK`, `OK`, `OK`, `OK`), function () {
    clickSound();
    onPick(`${pad2(hour)}:${pad2(minute)}`);
    close();
  });

  // Initial snap without animation
  paint(false);
  requestAnimationFrame(function () {
    paint(false);
  });
}

function inputField(parent, title, type, value, attributes) {
  const box = add(parent, el('label', 'field'));

  label(box, 'small muted', title);

  if (type === 'date') {
    const hidden = add(box, el('input'));
    const btn = add(box, el('button', 'text-input date-input date-pick-btn'));
    const textEl = add(btn, el('span', '', ''));

    add(btn, el('span', 'date-pick-ico', '📅'));
    hidden.type = 'hidden';
    btn.type = 'button';
    for (const [key, val] of Object.entries(attributes || {})) {
      if (key === 'class') {
        btn.className = `${val} date-pick-btn`;
      } else {
        hidden.setAttribute(key, val);
      }
    }

    const syncLabel = function () {
      textEl.textContent = isoToDmy(hidden.value) || 'DD/MM/AAAA';
    };

    hidden.value = value === undefined || value === null ? '' : String(value);
    syncLabel();
    btn.addEventListener('click', function () {
      clickSound();
      openDatePicker(hidden.value, hidden.getAttribute('max') || '', function (picked) {
        hidden.value = picked;
        syncLabel();
        hidden.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
    return hidden;
  }

  if (type === 'time') {
    const hidden = add(box, el('input'));
    const btn = add(box, el('button', 'text-input date-input date-pick-btn time-pick-btn'));
    const textEl = add(btn, el('span', '', ''));
    const icoWrap = add(btn, el('span', 'date-pick-ico'));

    icoWrap.appendChild(icon('clock'));
    hidden.type = 'hidden';
    btn.type = 'button';
    for (const [key, val] of Object.entries(attributes || {})) {
      if (key === 'class') {
        btn.className = `${val} date-pick-btn time-pick-btn`;
      } else {
        hidden.setAttribute(key, val);
      }
    }

    const syncLabel = function () {
      const m = /^(\d{1,2}):(\d{2})/.exec(String(hidden.value || ''));

      textEl.textContent = m ? formatClock(Number(m[1]), Number(m[2])) : '--:--';
    };

    hidden.value = value === undefined || value === null ? '' : String(value);
    syncLabel();
    btn.addEventListener('click', function () {
      clickSound();
      openTimePicker(hidden.value, function (picked) {
        hidden.value = picked;
        syncLabel();
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
        hidden.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
    return hidden;
  }

  const input = add(box, el(type === 'textarea' ? 'textarea' : 'input', 'text-input'));

  if (type !== 'textarea') {
    input.type = type;
  }
  input.value = value === undefined || value === null ? '' : String(value);
  for (const [key, val] of Object.entries(attributes || {})) {
    input.setAttribute(key, val);
  }
  return input;
}

function isoDay(dayNumber) {
  return new Date(dayNumber * 86400000).toISOString().slice(0, 10);
}

// "2026-11-18" -> epoch seconds at local noon of that day (0 when empty or wrong)
function noonOf(text) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || '');

  if (!parts) {
    return 0;
  }
  return Math.floor(new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12, 0, 0).getTime() / 1000);
}

function decimal(text) {
  const value = parseFloat(String(text || '').replace(',', '.'));

  return Number.isFinite(value) && value > 0 ? value : 0;
}

function ageMonthsAt(epoch) {
  return (clockDayNumber(epoch) - babyBornDay()) / 30.4375;
}

function shortDate(epoch) {
  return dmyOf(epoch);
}

function confirmDelete(text, onDelete) {
  alertShow(MOOD_HUNGRY, T(`Delete?`, `Apagar?`, `¿Borrar?`, `Supprimer ?`, `Löschen?`, `Eliminare?`), text, wordDelete(), function () {
    onDelete();
    alertDismiss();
    refresh();
  }, wordCancel(), null);
}

// ---------------------------------------------------------------- Growth (WHO child growth standards, 0-12 months)

// LMS by month 0..12: { L, M, S } for weight (kg), length (cm) and head circumference (cm)
const WHO = {
  weight: {
    boy: { L: [0.3487, 0.2297, 0.1970, 0.1738, 0.1553, 0.1395, 0.1257, 0.1134, 0.1021, 0.0917, 0.0820, 0.0730, 0.0644], M: [3.3464, 4.4709, 5.5675, 6.3762, 7.0023, 7.5105, 7.9340, 8.2970, 8.6151, 8.9014, 9.1649, 9.4122, 9.6479], S: [0.14602, 0.13395, 0.12385, 0.11727, 0.11316, 0.11080, 0.10958, 0.10902, 0.10882, 0.10881, 0.10891, 0.10906, 0.10925] },
    girl: { L: [0.3809, 0.1714, 0.0962, 0.0402, -0.0050, -0.0430, -0.0756, -0.1039, -0.1288, -0.1507, -0.1700, -0.1872, -0.2024], M: [3.2322, 4.1873, 5.1282, 5.8458, 6.4237, 6.8985, 7.2970, 7.6422, 7.9487, 8.2254, 8.4800, 8.7192, 8.9481], S: [0.14171, 0.13724, 0.13000, 0.12619, 0.12402, 0.12274, 0.12204, 0.12178, 0.12181, 0.12199, 0.12223, 0.12247, 0.12268] },
  },
  length: {
    boy: { L: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], M: [49.8842, 54.7244, 58.4249, 61.4292, 63.8860, 65.9026, 67.6236, 69.1645, 70.5994, 71.9687, 73.2812, 74.5388, 75.7488], S: [0.03795, 0.03557, 0.03424, 0.03328, 0.03257, 0.03204, 0.03165, 0.03139, 0.03124, 0.03117, 0.03118, 0.03125, 0.03137] },
    girl: { L: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], M: [49.1477, 53.6872, 57.0673, 59.8029, 62.0899, 64.0301, 65.7311, 67.2873, 68.7498, 70.1435, 71.4818, 72.7710, 74.0150], S: [0.03790, 0.03640, 0.03568, 0.03520, 0.03486, 0.03463, 0.03448, 0.03441, 0.03440, 0.03444, 0.03452, 0.03464, 0.03479] },
  },
  head: {
    boy: { L: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], M: [34.4618, 37.2759, 39.1285, 40.5135, 41.6317, 42.5576, 43.3306, 43.9803, 44.5300, 44.9998, 45.4051, 45.7573, 46.0661], S: [0.03686, 0.03133, 0.02997, 0.02918, 0.02868, 0.02837, 0.02817, 0.02804, 0.02796, 0.02792, 0.02790, 0.02789, 0.02789] },
    girl: { L: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], M: [33.8787, 36.5463, 38.2521, 39.5328, 40.5817, 41.4590, 42.1995, 42.8290, 43.3671, 43.8300, 44.2319, 44.5844, 44.8965], S: [0.03496, 0.03210, 0.03168, 0.03140, 0.03119, 0.03102, 0.03087, 0.03075, 0.03063, 0.03053, 0.03044, 0.03035, 0.03027] },
  },
};
const GROWTH_KINDS = ['weight', 'length', 'head'];
const PERCENTILE_Z = { 3: -1.881, 15: -1.036, 50: 0, 85: 1.036, 97: 1.881 };
let growthKind = 'weight';

function whoLms(kind, months) {
  const table = WHO[kind][config.gender === GENDER_GIRL ? 'girl' : 'boy'];
  const at = clamp(months, 0, 12);
  const low = Math.floor(at);
  const high = Math.min(12, low + 1);
  const part = at - low;
  const mix = function (list) {
    return list[low] + (list[high] - list[low]) * part;
  };

  return { L: mix(table.L), M: mix(table.M), S: mix(table.S) };
}

function whoValue(kind, months, z) {
  const lms = whoLms(kind, months);

  return Math.abs(lms.L) < 1e-6 ? lms.M * Math.exp(lms.S * z) : lms.M * Math.pow(1 + lms.L * lms.S * z, 1 / lms.L);
}

function whoZ(kind, months, value) {
  const lms = whoLms(kind, months);

  return Math.abs(lms.L) < 1e-6 ? Math.log(value / lms.M) / lms.S : (Math.pow(value / lms.M, lms.L) - 1) / (lms.L * lms.S);
}

// Normal distribution: z -> percentile (Abramowitz-Stegun)
function percentileOf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));

  return Math.round((z > 0 ? 1 - p : p) * 100);
}

function growthValue(record, kind) {
  if (kind === 'weight') {
    return record.weight ? record.weight / 1000 : 0;
  }
  return record[kind] ? record[kind] / 10 : 0;
}

function growthUnit(kind) {
  return kind === 'weight' ? 'kg' : 'cm';
}

function growthName(kind) {
  if (kind === 'weight') {
    return T(`Weight`, `Peso`, `Peso`, `Poids`, `Gewicht`, `Peso`);
  }
  if (kind === 'length') {
    return T(`Length`, `Comprimento`, `Longitud`, `Taille`, `Länge`, `Lunghezza`);
  }
  return T(`Head`, `Perímetro cefálico`, `Perímetro cefálico`, `Périmètre crânien`, `Kopfumfang`, `Circonferenza cranica`);
}

function growthPercentileText(record, kind) {
  const value = growthValue(record, kind);
  const months = ageMonthsAt(record.start);

  if (!value || months < 0 || months > 12.5) {
    return '';
  }
  return `P${clamp(percentileOf(whoZ(kind, months, value)), 1, 99)}`;
}

function growthChart(parent, kind) {
  const width = 320;
  const height = 200;
  const left = 30;
  const bottom = 20;
  const points = moreList('growth').filter(function (record) {
    return growthValue(record, kind) > 0;
  }).map(function (record) {
    return { x: ageMonthsAt(record.start), y: growthValue(record, kind), record: record };
  }).filter(function (point) {
    return point.x >= 0 && point.x <= 12.5;
  }).sort(function (a, b) {
    return a.x - b.x;
  });
  const low = Math.min(whoValue(kind, 0, -2.4), ...points.map(function (point) {
    return point.y;
  }));
  const high = Math.max(whoValue(kind, 12, 2.4), ...points.map(function (point) {
    return point.y;
  }));
  const x = function (months) {
    return left + (months / 12) * (width - left - 6);
  };
  const y = function (value) {
    return height - bottom - ((value - low) / (high - low)) * (height - bottom - 8);
  };
  const curve = function (z) {
    const list = [];

    for (let m = 0; m <= 12; m += 0.5) {
      list.push(`${x(m).toFixed(1)},${y(whoValue(kind, m, z)).toFixed(1)}`);
    }
    return list;
  };
  let svg = `<svg class="stat-chart growth-chart" viewBox="0 0 ${width} ${height}" style="aspect-ratio:${width}/${height}" aria-hidden="true">`;

  for (let i = 0; i <= 4; i++) {
    const value = low + ((high - low) * i) / 4;

    svg += `<line class="grid" x1="${left}" x2="${width}" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}"/>`;
    svg += `<text x="${left - 4}" y="${(y(value) + 3).toFixed(1)}" text-anchor="end">${value.toFixed(kind === 'weight' ? 1 : 0)}</text>`;
  }
  for (let m = 0; m <= 12; m += 2) {
    svg += `<text x="${x(m).toFixed(1)}" y="${height - 5}" text-anchor="middle">${m}</text>`;
  }
  // Bands: P3-P97 and P15-P85, the median dashed
  svg += `<polygon class="band" points="${curve(PERCENTILE_Z[3]).concat(curve(PERCENTILE_Z[97]).reverse()).join(' ')}"/>`;
  svg += `<polygon class="band" points="${curve(PERCENTILE_Z[15]).concat(curve(PERCENTILE_Z[85]).reverse()).join(' ')}"/>`;
  for (const p of [3, 97]) {
    svg += `<polyline class="edge" points="${curve(PERCENTILE_Z[p]).join(' ')}"/>`;
  }
  svg += `<polyline class="p50" points="${curve(0).join(' ')}"/>`;
  for (const p of [3, 50, 97]) {
    svg += `<text x="${width - 2}" y="${(y(whoValue(kind, 12, PERCENTILE_Z[p])) - 3).toFixed(1)}" text-anchor="end">P${p}</text>`;
  }
  if (points.length > 1) {
    svg += `<polyline class="baby-line" points="${points.map(function (point) {
      return `${x(point.x).toFixed(1)},${y(point.y).toFixed(1)}`;
    }).join(' ')}"/>`;
  }
  points.forEach(function (point, i) {
    svg += `<circle class="baby-dot" data-dot="${i}" cx="${x(point.x).toFixed(1)}" cy="${y(point.y).toFixed(1)}" r="4"/>`;
    svg += `<circle class="chart-hit" data-idx="${i}" cx="${x(point.x).toFixed(1)}" cy="${y(point.y).toFixed(1)}" r="14" fill="transparent"/>`;
  });
  svg += '</svg>';

  const wrap = add(parent, el('div', 'chart-wrap'));

  wrap.insertAdjacentHTML('beforeend', svg);
  wrap.querySelectorAll('.chart-hit').forEach(function (hit) {
    hit.addEventListener('click', function (event) {
      event.stopPropagation();
      const i = Number(hit.getAttribute('data-idx'));
      const point = points[i];
      const dot = wrap.querySelector(`.baby-dot[data-dot="${i}"]`);
      const valStr = kind === 'weight' ? point.y.toFixed(2).replace(/\.?0+$/, '') : String(Math.round(point.y * 10) / 10);
      const pct = growthPercentileText(point.record, kind);
      const labelText = `${dmy(clockDayNumber(point.record.start))} · ${valStr} ${growthUnit(kind)}${pct ? ` · ${pct}` : ''}`;
      const shown = chartTipShow(wrap, i, (x(point.x) / width) * 100, Math.max(14, ((y(point.y) - 10) / height) * 100), labelText, function () {
        if (dot) {
          dot.classList.remove('active');
        }
      });

      if (shown && dot) {
        dot.classList.add('active');
      }
    });
  });
  label(parent, 'small muted', T(`Months · WHO child growth standards (0-12 months). Always talk to your paediatrician.`, `Meses · Curvas de crescimento da OMS (0-12 meses). Fala sempre com o teu pediatra.`, `Meses · Patrones de crecimiento de la OMS (0-12 meses). Consulta siempre a tu pediatra.`, `Mois · Courbes de croissance de l'OMS (0-12 mois). Parlez-en toujours à votre pédiatre.`, `Monate · WHO-Wachstumskurven (0-12 Monate). Sprich immer mit deinem Kinderarzt.`, `Mesi · Curve di crescita OMS (0-12 mesi). Parlane sempre con il pediatra.`));
}

function growthEditor(record) {
  const panel = modal('edit');
  const today = todayNumber();
  const editing = record !== null;

  label(panel, 'title center', editing ? T(`Measurement`, `Medição`, `Medición`, `Mesure`, `Messung`, `Misurazione`) : T(`New measurement`, `Nova medição`, `Nueva medición`, `Nouvelle mesure`, `Neue Messung`, `Nuova misurazione`));

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', editing ? isoDay(clockDayNumber(record.start)) : isoDay(today), { max: isoDay(today), class: 'text-input date-input' });
  const weight = inputField(grid, `${growthName('weight')} (kg)`, 'text', editing && record.weight ? (record.weight / 1000).toFixed(3).replace(/0+$/, '') : '', { inputmode: 'decimal', placeholder: '4,2' });
  const length = inputField(grid, `${growthName('length')} (cm)`, 'text', editing && record.length ? record.length / 10 : '', { inputmode: 'decimal', placeholder: '55' });
  const head = inputField(grid, `${growthName('head')} (cm)`, 'text', editing && record.head ? record.head / 10 : '', { inputmode: 'decimal', placeholder: '37' });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('growth', record.id);
      alertDismiss();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = noonOf(date.value);
    const values = { weight: Math.round(decimal(weight.value) * 1000), length: Math.round(decimal(length.value) * 10), head: Math.round(decimal(head.value) * 10) };

    if (!start || (!values.weight && !values.length && !values.head)) {
      error.textContent = T(`Write at least one value.`, `Escreve pelo menos um valor.`, `Escribe al menos un valor.`, `Indiquez au moins une valeur.`, `Mindestens einen Wert eintragen.`, `Scrivi almeno un valore.`);
      return;
    }
    if (values.weight > 30000 || values.length > 1300 || values.head > 700) {
      error.textContent = T(`Check the values (kg and cm).`, `Confirma os valores (kg e cm).`, `Revisa los valores (kg y cm).`, `Vérifiez les valeurs (kg et cm).`, `Werte prüfen (kg und cm).`, `Controlla i valori (kg e cm).`);
      return;
    }
    moreSave('growth', Object.assign(editing ? { id: record.id } : {}, { start: start }, values));
    alertDismiss();
    happySound();
    refresh();
    confettiPop(screenEl.querySelector('.growth-chart') || screenEl, 24);
  });
}

function growthShow(root) {
  const list = moreList('growth');
  const latest = card(root, 'page-card', 40);
  const grid = add(latest, el('div', 'stat-grid'));

  for (const kind of GROWTH_KINDS) {
    const record = list.find(function (item) {
      return growthValue(item, kind) > 0;
    });

    statBox(grid, growthName(kind), record ? `${growthValue(record, kind).toFixed(kind === 'weight' ? 2 : 1)} ${growthUnit(kind)} ${growthPercentileText(record, kind)}` : '--');
  }
  button(latest, 'primary', T(`+ Add measurement`, `+ Nova medição`, `+ Nueva medición`, `+ Nouvelle mesure`, `+ Neue Messung`, `+ Nuova misurazione`), function () {
    clickSound();
    growthEditor(null);
  });

  const tabs = add(root, el('div', 'segment'));

  for (const kind of GROWTH_KINDS) {
    button(tabs, kind === growthKind ? 'on' : '', kind === 'head' ? T(`Head`, `Cabeça`, `Cabeza`, `Tête`, `Kopf`, `Testa`) : growthName(kind), function () {
      growthKind = kind;
      clickSound();
      refresh();
    });
  }
  growthChart(card(root, 'page-card', 60), growthKind);

  const rows = pop(add(root, el('div', 'log-list')), 80);

  for (const record of list) {
    const row = logRow(rows, 'growth-row', function () {
      clickSound();
      growthEditor(record);
    });

    add(row, el('span', '', shortDate(record.start)));
    add(row, el('span', 'small muted', [record.weight ? `${(record.weight / 1000).toFixed(2)} kg` : '', record.length ? `${record.length / 10} cm` : '', record.head ? `⌀ ${record.head / 10} cm` : ''].filter(Boolean).join(' · ')));
    add(row, el('span', 'small total', growthPercentileText(record, 'weight')));
  }
}

pageRegister('growth', {
  icon: function () {
    return config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy';
  },
  title: function () {
    return T(`Growth`, `Crescimento`, `Crecimiento`, `Croissance`, `Wachstum`, `Crescita`);
  },
  note: function () {
    const record = moreList('growth')[0];

    return record && record.weight ? `${(record.weight / 1000).toFixed(2)} kg` : T(`Weight, length, head`, `Peso, comprimento, cabeça`, `Peso, longitud, cabeza`, `Poids, taille, tête`, `Gewicht, Länge, Kopf`, `Peso, lunghezza, testa`);
  },
  show: growthShow,
});

// ---------------------------------------------------------------- Bottles, pumping and the milk stock

const FRIDGE_DAYS = 4;
const FREEZER_DAYS = 180;
const THAWED_HOURS = 24;
const THAWED_WARN_HOURS = 3;
let milkTab = 'pump';
let bottleMl = 60;
let bottleKind = 'breast';
let pumpMl = 80;
let pumpPlace = 'fridge';

// A bottle counts as a feed for the "next feed" countdown
function bottleChanged() {
  if (!feedActive()) {
    feedApplyLastEnd(computeLastFeedEnd());
  } else {
    feedDismissStaleAlert();
  }
  persist();
  if (typeof pushPlanUpdate === 'function') {
    pushPlanUpdate();
  }
}

function mlStepper(parent, value, onChange) {
  const row = add(parent, el('div', 'page-row'));
  const shown = el('span', 'large primary-text grow center', `${value} ml`);
  const step = function (direction) {
    return function () {
      value = clamp(value + direction * 10, 10, 400);
      shown.textContent = `${value} ml`;
      onChange(value);
    };
  };

  holdRepeat(button(row, 'soft round', undefined, null), step(-1)).appendChild(icon('minus'));
  row.appendChild(shown);
  holdRepeat(button(row, 'soft round', undefined, null), step(1)).appendChild(icon('plus'));
}

function choiceRow(parent, options, current, onPick) {
  const row = add(parent, el('div', 'segment'));

  for (const [value, text] of options) {
    button(row, value === current ? 'on' : '', text, function () {
      clickSound();
      onPick(value);
      refresh();
    });
  }
}

function formatClock(hour, minute) {
  if (config && config.clock_12h) {
    return `${hour % 12 || 12}:${pad2(minute)} ${hour >= 12 ? 'PM' : 'AM'}`;
  }
  return `${pad2(hour)}:${pad2(minute)}`;
}

function formatHour(hour, withMinutes) {
  if (config && config.clock_12h) {
    return `${hour % 12 || 12}${withMinutes ? ':00' : ''} ${hour >= 12 ? 'PM' : 'AM'}`;
  }
  return withMinutes ? `${pad2(hour)}:00` : `${hour} h`;
}

function timeOf(epoch) {
  const parts = clockSplit(epoch);

  return formatClock(parts.hour, parts.minute);
}

// ---- Quick-add sub-window on Home: bottle, pumping, diaper, mood and sleep

function homePumpCb() {
  clickSound();
  pumpHomeEditor(null);
}

function homeMoodCb() {
  clickSound();
  moodEditor(null);
}

function homeVitdCb() {
  clickSound();
  vitdEditor(null);
}

function homeFeedLogCb() {
  clickSound();
  historyAdd();
}

function homeAddLogCb() {
  clickSound();
  homeAddLogMenu();
}

function homeAddLogMenu() {
  const panel = modal('edit');

  label(panel, 'title center', T(`Add entry`, `Adicionar registo`, `Añadir registro`, `Ajouter un suivi`, `Eintrag hinzufügen`, `Aggiungi registro`));

  const menu = add(panel, el('div', 'home-add-menu'));

  if (!isDadOnly()) {
    buttonIcon(menu, 'soft body home-menu-btn', 'breast_left', T(`Breastfeed`, `Mamada`, `Toma pecho`, `Tétée`, 'Stillen', `Poppata`), homeFeedLogCb);
  }
  buttonIcon(menu, 'soft body home-menu-btn', 'bottle', T(`Bottle`, `Biberão`, `Biberón`, `Biberon`, `Fläschchen`, `Biberon`), homeBottleCb);
  if (!isDadOnly()) {
    buttonIcon(menu, 'soft body home-menu-btn', 'pump', T(`Pumping`, `Extração`, `Extracción`, `Tirage`, `Abpumpen`, `Estrazione`), homePumpCb);
  }
  buttonIcon(menu, 'soft body home-menu-btn', 'diaper', T(`Diaper`, `Fralda`, `Pañal`, `Couche`, `Windel`, `Pannolino`), homeDiaperCb);
  buttonIcon(menu, 'soft body home-menu-btn', 'mood', T(`Mood`, `Disposição`, `Ánimo`, `Humeur`, `Befinden`, `Umore`), homeMoodCb);
  buttonIcon(menu, 'soft body home-menu-btn', 'moon', T(`Sleep`, `Sono`, `Sueño`, `Sommeil`, `Schlaf`, `Sonno`), homeSleepLogCb);
  buttonIcon(menu, 'soft body home-menu-btn', 'vitd', T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`), homeVitdCb);
  buttonIcon(menu, 'soft body home-menu-btn', 'thermometer', T(`Temperature`, `Temperatura`, `Temperatura`, `Température`, `Temperatur`, `Temperatura`), function () {
    clickSound();
    if (typeof tempEditor === 'function') {
      tempEditor(null);
    }
  });
  buttonIcon(menu, 'soft body home-menu-btn', 'pill', T(`Medication`, `Medicamento`, `Medicamento`, `Médicament`, `Medikament`, `Farmaco`), function () {
    clickSound();
    if (typeof medsEditor === 'function') {
      medsEditor(null, null);
    }
  });
  buttonIcon(menu, 'soft body home-menu-btn', 'spoon', T(`Solids`, `Sólidos`, `Sólidos`, `Solides`, `Beikost`, `Solidi`), function () {
    clickSound();
    if (typeof solidsEditor === 'function') {
      solidsEditor(null);
    }
  });

  const buttons = add(panel, el('div', 'modal-buttons'));

  button(buttons, 'soft', wordCancel(), alertClose);
}

function vitdEditor(existing) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing
    ? (existing.start || Math.floor(new Date(new Date(existing.day * 86400000 + 12 * 3600000).getUTCFullYear(), new Date(existing.day * 86400000 + 12 * 3600000).getUTCMonth(), new Date(existing.day * 86400000 + 12 * 3600000).getUTCDate(), 12, 0, 0).getTime() / 1000))
    : now;
  const today = localDateInputValue(now);

  label(panel, 'title center', editing
    ? T(`Edit Vitamin D`, `Editar Vitamina D`, `Editar Vitamina D`, `Modifier Vitamine D`, `Vitamin D bearbeiten`, `Modifica Vitamina D`)
    : T(`Add Vitamin D`, `Adicionar Vitamina D`, `Añadir Vitamina D`, `Ajouter Vitamine D`, `Vitamin D eintragen`, `Aggiungi Vitamina D`));

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });

  if (config.vitd_hour > 0) {
    label(panel, 'small muted', T(
      `Daily reminder at ${formatHour(config.vitd_hour, true)} — logging today turns it off (otherwise reminds every 1h).`,
      `Alerta diário às ${formatHour(config.vitd_hour, true)} — registar hoje desativa-o (senão relembra a cada 1h).`,
      `Aviso diario a las ${formatHour(config.vitd_hour, true)} — anotarlo hoy lo desactiva (si no, recuerda cada 1h).`,
      `Rappel quotidien à ${formatHour(config.vitd_hour, true)} — noter aujourd'hui le désactive (sinon rappel toutes les 1h).`,
      `Tägliche Erinnerung um ${formatHour(config.vitd_hour, true)} — Eintrag heute schaltet sie ab (sonst jede Std.).`,
      `Avviso giornaliero alle ${formatHour(config.vitd_hour, true)} — segnarlo oggi lo spegne (altrimenti ricorda ogni 1h).`
    ));
  }

  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      vitdDelete(existing);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = parseLocalDateTime(date.value, time.value);

    if (start === null) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }
    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }
    vitdSave(start, existing);
    alertClose();
    happySound();
    refresh();
    if (!editing && homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }
    toast(T(`Vitamin D saved · ${timeOf(start)}`, `Vitamina D guardada · ${timeOf(start)}`, `Vitamina D guardada · ${timeOf(start)}`, `Vitamine D enregistrée · ${timeOf(start)}`, `Vitamin D gespeichert · ${timeOf(start)}`, `Vitamina D salvata · ${timeOf(start)}`));
  });
}

function showVitd(summary, list) {
  const today = todayNumber();
  const givenToday = vitdGiven(today);
  const todayTs = vitdTimeForDay(today);
  const weekDays = [];
  let weekCount = 0;

  for (let i = 6; i >= 0; i--) {
    const day = today - i;
    const ok = vitdGiven(day);

    if (ok) {
      weekCount++;
    }
    weekDays.push({ day: day, ok: ok });
  }

  const wrap = add(summary, el('div', 'vitd-summary'));
  const main = add(wrap, el('div', 'vitd-summary-main'));
  const title = add(main, el('div', 'vitd-summary-title'));

  title.appendChild(icon('vitd'));
  add(title, el('span', 'body', T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`)));
  label(main, givenToday ? 'small primary-text' : 'small muted', givenToday
    ? (todayTs
      ? T(`Given today · ${timeOf(todayTs)} ✓`, `Dada hoje · ${timeOf(todayTs)} ✓`, `Dada hoy · ${timeOf(todayTs)} ✓`, `Donnée aujourd'hui · ${timeOf(todayTs)} ✓`, `Heute gegeben · ${timeOf(todayTs)} ✓`, `Data oggi · ${timeOf(todayTs)} ✓`)
      : T(`Given today ✓`, `Dada hoje ✓`, `Dada hoy ✓`, `Donnée aujourd'hui ✓`, `Heute gegeben ✓`, `Data oggi ✓`))
    : T(`Not given today`, `Ainda não dada hoje`, `Aún no dada hoy`, `Pas encore donnée`, `Heute noch nicht gegeben`, `Non ancora data oggi`));
  label(main, 'small muted', T(`Last 7 days: ${weekCount} / 7`, `Últimos 7 dias: ${weekCount} / 7`, `Últimos 7 días: ${weekCount} / 7`, `7 derniers jours : ${weekCount} / 7`, `Letzte 7 Tage: ${weekCount} / 7`, `Ultimi 7 giorni: ${weekCount} / 7`));

  const week = add(wrap, el('div', 'vitd-week'));

  for (const item of weekDays) {
    const col = add(week, el('div', 'vitd-week-day'));
    const dt = new Date(item.day * 86400000 + 12 * 3600000);
    const letter = clockWeekdayName((dt.getUTCDay() + 6) % 7).slice(0, 1);

    add(col, el('span', 'vitd-week-dot' + (item.ok ? ' done' : '')));
    add(col, el('span', '', letter));
  }

  add(logRow(list, 'add', homeVitdCb), el('span', 'small', T(`+  Add Vitamin D`, `+  Adicionar Vitamina D`, `+  Añadir Vitamina D`, `+  Ajouter Vitamine D`, `+  Vitamin D eintragen`, `+  Aggiungi Vitamina D`)));

  const entries = vitdAllEntries().filter(function (record) {
    return typeof logFilterMatch !== 'function' || logFilterMatch(record.day, `vitamin d vitamina ${dmy(record.day)}`);
  });
  let prevDay = null;

  for (const record of entries) {
    const rowClass = prevDay !== null && record.day !== prevDay ? 'vitd-row day-gap' : 'vitd-row';

    prevDay = record.day;
    const row = logRow(list, rowClass, function () {
      clickSound();
      vitdEditor(record);
    });

    row.appendChild(icon('vitd'));
    add(row, el('span', '', record.start ? formatWhen(record.start) : dmy(record.day)));
    add(row, el('span', 'total primary-text', '✓'));
  }
  if (entries.length === 0) {
    emptyState(list, T(`No Vitamin D logged yet`, `Ainda sem Vitamina D registada`, `Aún no hay Vitamina D registrada`, `Aucune vitamine D enregistrée`, `Noch kein Vitamin D erfasst`, `Nessuna Vitamina D registrata`));
  }
}

function pumpHomeEditor(existing) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing ? existing.start : now;
  const today = localDateInputValue(now);
  let ml = editing ? existing.ml : pumpMl;
  let place = editing ? (existing.place || 'fridge') : pumpPlace;

  label(panel, 'title center', editing
    ? T(`Edit pumping`, `Editar extração`, `Editar extracción`, `Modifier le tirage`, `Abpumpen bearbeiten`, `Modifica estrazione`)
    : T(`Add pumping`, `Adicionar extração`, `Añadir extracción`, `Ajouter un tirage`, `Abpumpen eintragen`, `Aggiungi estrazione`));

  const places = add(panel, el('div', 'segment'));
  const placeButtons = {};
  const placeOptions = [
    ['fridge', T(`Fridge`, `Frigorífico`, `Nevera`, `Frigo`, `Kühlschrank`, `Frigo`)],
    ['freezer', T(`Freezer`, `Congelador`, `Congelador`, `Congélateur`, `Gefrierfach`, `Freezer`)],
    ['none', T(`Use now`, `Usar já`, `Usar ya`, `Tout de suite`, `Sofort`, `Subito`)],
  ];

  for (const [value, text] of placeOptions) {
    placeButtons[value] = button(places, value === place ? 'on' : '', text, function () {
      clickSound();
      place = value;
      for (const key of Object.keys(placeButtons)) {
        placeButtons[key].classList.toggle('on', key === place);
      }
    });
  }
  label(panel, 'small muted', T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`));
  mlStepper(panel, ml, function (value) {
    ml = value;
  });

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('pump', existing.id);
      if (typeof pushPlanUpdate === 'function') {
        pushPlanUpdate();
      }
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = parseLocalDateTime(date.value, time.value);

    if (start === null) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }
    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }
    pumpMl = ml;
    pumpPlace = place;
    const record = {
      start: start,
      ml: ml,
      place: place,
      used: place === 'none' ? 1 : (editing ? (existing.used || 0) : 0),
    };

    if (editing) {
      record.id = existing.id;
    }
    moreSave('pump', record);
    if (typeof pushPlanUpdate === 'function') {
      pushPlanUpdate();
    }
    alertClose();
    happySound();
    refresh();
    if (!editing && homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }
    toast(T(`Pumping saved: ${ml} ml`, `Extração guardada: ${ml} ml`, `Extracción guardada: ${ml} ml`, `Tirage enregistré : ${ml} ml`, `Abpumpen gespeichert: ${ml} ml`, `Estrazione salvata: ${ml} ml`));
  });
}

// ---- The Bottle button on Home: amount, kind, date and time in one window

function homeBottleCb() {
  clickSound();
  bottleHomeEditor();
}

function bottleVitdRelease(bottle) {
  if (!bottle || !bottle.vitd) {
    return false;
  }
  const oldDay = clockDayNumber(bottle.start);
  const oldEntry = vitdEntryForDay(oldDay);

  if (!oldEntry || oldEntry.start !== bottle.start) {
    return false;
  }
  const fallback = moreList('bottles').find(function (other) {
    return other.id !== bottle.id && other.vitd && clockDayNumber(other.start) === oldDay;
  });

  if (fallback) {
    vitdSave(fallback.start, oldEntry);
  } else {
    vitdDelete(oldEntry);
  }
  return true;
}

function bottleHomeEditor(existing) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing ? existing.start : now;
  const here = clockSplit(baseEpoch);
  const today = localDateInputValue(now);
  let ml = editing ? existing.ml : bottleMl;
  let kind = editing ? (existing.kind || 'breast') : (isDadOnly() ? 'formula' : bottleKind);
  let hasVitd = editing ? Boolean(existing.vitd) : false;

  label(panel, 'title center', editing
    ? T(`Edit bottle`, `Editar biberão`, `Editar biberón`, `Modifier le biberon`, `Fläschchen bearbeiten`, `Modifica biberon`)
    : T(`Add a bottle`, `Adicionar biberão`, `Añadir biberón`, `Ajouter un biberon`, `Fläschchen eintragen`, `Aggiungi biberon`));

  const kinds = add(panel, el('div', 'segment'));
  const kindButtons = {};

  for (const [value, text] of [['breast', T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`)], ['formula', T(`Formula`, `Fórmula`, `Fórmula`, `Lait infantile`, `Pre-Nahrung`, `Latte artificiale`)]]) {
    kindButtons[value] = button(kinds, value === kind ? 'on' : '', text, function () {
      clickSound();
      kind = value;
      for (const key of Object.keys(kindButtons)) {
        kindButtons[key].classList.toggle('on', key === kind);
      }
    });
  }
  label(panel, 'small muted', T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`));
  mlStepper(panel, ml, function (value) {
    ml = value;
  });

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', `${pad2(here.hour)}:${pad2(here.minute)}`, { class: 'text-input date-input' });

  const vitdWrap = add(panel, el('label', 'bottle-vitd-check' + (hasVitd ? ' checked' : '')));
  const vitdBox = add(vitdWrap, el('input'));

  vitdBox.type = 'checkbox';
  vitdBox.checked = hasVitd;

  const vitdIco = add(vitdWrap, el('span', 'bottle-vitd-ico'));

  vitdIco.appendChild(icon('vitd'));

  const vitdText = add(vitdWrap, el('span', 'bottle-vitd-text'));

  add(vitdText, el('span', 'body', T(`Contains Vitamin D`, `Contém Vitamina D`, `Contiene Vitamina D`, `Contient de la Vitamine D`, `Enthält Vitamin D`, `Contiene Vitamina D`)));

  const vitdHint = add(vitdText, el('span', 'small muted', T(`Already logged for this day`, `Já registada neste dia`, `Ya anotada este día`, `Déjà notée ce jour`, `Für diesen Tag bereits erfasst`, `Già segnata per questo giorno`)));

  const updateVitdHint = function () {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.value);
    const selDay = m ? dayNumberOf(Number(m[1]), Number(m[2]), Number(m[3])) : clockDayNumber(baseEpoch);
    const isSameEditingVitd = editing && Boolean(existing.vitd) && selDay === clockDayNumber(existing.start);

    vitdWrap.classList.toggle('checked', hasVitd);
    vitdHint.hidden = !vitdGiven(selDay) || isSameEditingVitd;
  };

  vitdBox.addEventListener('change', function () {
    clickSound();
    hasVitd = vitdBox.checked;
    updateVitdHint();
  });
  date.addEventListener('change', updateVitdHint);
  updateVitdHint();

  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      const vitdChanged = bottleVitdRelease(existing);

      moreDelete('bottles', existing.id);
      bottleChanged();
      if (vitdChanged && typeof pushPlanUpdate === 'function') {
        pushPlanUpdate();
      }
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.value);
    const clock = /^(\d{2}):(\d{2})/.exec(time.value);

    if (!day || !clock) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }

    const start = Math.floor(new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]), Number(clock[1]), Number(clock[2]), 0).getTime() / 1000);

    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }
    bottleMl = ml;
    bottleKind = kind;
    const record = { start: start, ml: ml, kind: kind, vitd: hasVitd ? 1 : 0 };
    let vitdChanged = false;

    if (editing) {
      record.id = existing.id;
      if (existing.vitd && (!hasVitd || clockDayNumber(existing.start) !== clockDayNumber(start) || existing.start !== start)) {
        vitdChanged = bottleVitdRelease(existing) || vitdChanged;
      }
    }
    moreSave('bottles', record);
    if (hasVitd) {
      vitdSave(start, null);
      vitdChanged = true;
    }
    if (vitdChanged && typeof pushPlanUpdate === 'function') {
      pushPlanUpdate();
    }
    bottleChanged();
    alertClose();
    happySound();
    refresh();
    if (!editing && homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }
    toast(hasVitd && !editing
      ? T(`Bottle + Vitamin D saved ✓`, `Biberão + Vitamina D guardados ✓`, `Biberón + Vitamina D guardados ✓`, `Biberon + Vitamine D enregistrés ✓`, `Fläschchen + Vitamin D gespeichert ✓`, `Biberon + Vitamina D salvati ✓`)
      : T(`Bottle saved: ${ml} ml`, `Biberão guardado: ${ml} ml`, `Biberón guardado: ${ml} ml`, `Biberon enregistré : ${ml} ml`, `Fläschchen gespeichert: ${ml} ml`, `Biberon salvato: ${ml} ml`));
  });
}

// ---- Mood & symptoms (Disposição): colic, reflux, crying, gas, fussy, fever, calm

const MOOD_TAGS = [
  { id: 'colic', kind: 'symptom', hex: '#e67e22', name: [`Colic`, `Cólicas`, `Cólicos`, `Coliques`, `Koliken`, `Coliche`] },
  { id: 'reflux', kind: 'symptom', hex: '#8e6bd6', name: [`Reflux / spit-up`, `Refluxo / bolçar`, `Reflujo / regurgitación`, `Reflux / régurgitation`, `Reflux / Spucken`, `Reflusso / rigurgito`] },
  { id: 'crying', kind: 'symptom', hex: '#e0507f', name: [`Crying`, `Choro`, `Llanto`, `Pleurs`, `Weinen`, `Pianto`] },
  { id: 'gas', kind: 'symptom', hex: '#d4a017', name: [`Gas`, `Gases`, `Gases`, `Gaz`, `Blähungen`, `Aria / gas`] },
  { id: 'irritable', kind: 'symptom', hex: '#d96b43', name: [`Fussy / restless`, `Irritado / agitado`, `Irritado / inquieto`, `Agité / grognon`, `Unruhig / quengelig`, `Irritabile / agitato`] },
  { id: 'fever', kind: 'symptom', hex: '#c0392b', warn: true, name: [`Fever`, `Febre`, `Fiebre`, `Fièvre`, `Fieber`, `Febbre`] },
  { id: 'calm', kind: 'calm', hex: '#46c39a', name: [`Calm / happy`, `Calmo / bem`, `Tranquilo / bien`, `Calme / bien`, `Ruhig / zufrieden`, `Calmo / sereno`] },
];

const MOOD_INTENSITIES = [
  { id: 'mild', hex: '#e6a817', name: [`Mild`, `Ligeiro`, `Leve`, `Léger`, `Leicht`, `Lieve`] },
  { id: 'moderate', hex: '#e67e22', name: [`Moderate`, `Moderado`, `Moderado`, `Modéré`, `Mittel`, `Moderato`] },
  { id: 'intense', hex: '#c0392b', warn: true, name: [`Intense`, `Intenso`, `Intenso`, `Intense`, `Stark`, `Intenso`] },
];

function moodTag(id) {
  return MOOD_TAGS.find(function (tag) {
    return tag.id === id;
  }) || null;
}

function moodTagName(id) {
  const tag = moodTag(id);

  return tag ? tag.name[langCurrent()] : String(id || '');
}

function moodIntensity(id) {
  return MOOD_INTENSITIES.find(function (item) {
    return item.id === id;
  }) || null;
}

function moodIntensityName(id) {
  const item = moodIntensity(id);

  return item ? item.name[langCurrent()] : '';
}

function moodTagsList(record) {
  return Array.isArray(record && record.tags) ? record.tags.filter(function (id) {
    return moodTag(id) !== null;
  }) : [];
}

function moodHasSymptom(tags) {
  return tags.some(function (id) {
    const tag = moodTag(id);

    return tag !== null && tag.kind === 'symptom';
  });
}

function moodIsWarn(record) {
  const tags = moodTagsList(record);

  return record.intensity === 'intense' || tags.indexOf('fever') >= 0;
}

function moodRecordText(record) {
  const tags = moodTagsList(record).map(moodTagName).join(', ');
  const intensity = record.intensity ? moodIntensityName(record.intensity) : '';

  return [tags, intensity].filter(Boolean).join(' · ');
}

function showMood(summary, list) {
  const today = todayNumber();
  const entries = moreList('mood').slice(0, 60);
  const todayEntries = entries.filter(function (record) {
    return clockDayNumber(record.start) === today;
  });

  summaryToday(summary, String(todayEntries.length), todayEntries.length === 1
    ? T(`entry`, `registo`, `registro`, `entrée`, `Eintrag`, `voce`)
    : T(`entries`, `registos`, `registros`, `entrées`, `Einträge`, `voci`));

  const mid = add(summary, el('div', 'summary-mid'));

  if (todayEntries.length === 0) {
    label(mid, 'small muted', T(`No entries today`, `Sem registos hoje`, `Sin registros hoy`, `Aucune entrée aujourd'hui`, `Heute keine Einträge`, `Nessuna voce oggi`));
  } else {
    const counts = {};
    let intenseCount = 0;

    for (const record of todayEntries) {
      if (record.intensity === 'intense') {
        intenseCount++;
      }
      for (const id of moodTagsList(record)) {
        counts[id] = (counts[id] || 0) + 1;
      }
    }

    const parts = MOOD_TAGS.filter(function (tag) {
      return counts[tag.id];
    }).map(function (tag) {
      return `${tag.name[langCurrent()]} ${counts[tag.id]}`;
    });

    label(mid, 'small muted', parts.slice(0, 3).join(' · '));
    if (intenseCount > 0) {
      label(mid, 'small primary-text', `${intenseCount} ${intenseCount === 1 ? T(`intense`, `intenso`, `intenso`, `intense`, `stark`, `intenso`) : T(`intense`, `intensos`, `intensos`, `intenses`, `stark`, `intensi`)}`);
    } else if (parts.length > 3) {
      label(mid, 'small muted', parts.slice(3).join(' · '));
    }
  }
  chart(summary, SERIES_MOOD);

  add(logRow(list, 'add', function () {
    clickSound();
    moodEditor(null);
  }), el('span', 'small', T(`+  Add mood / symptoms`, `+  Adicionar disposição`, `+  Añadir ánimo`, `+  Ajouter humeur`, `+  Befinden eintragen`, `+  Aggiungi umore`)));

  let prevDay = null;
  let shownMood = 0;

  for (const record of entries) {
    const entryDay = clockDayNumber(record.start);
    const searchBlob = `${moodTagsList(record).map(moodTagName).join(' ')} ${record.intensity ? moodIntensityName(record.intensity) : ''} ${record.note || ''}`;

    if (typeof logFilterMatch === 'function' && !logFilterMatch(entryDay, searchBlob)) {
      continue;
    }
    const rowClass = prevDay !== null && entryDay !== prevDay ? 'mood-entry day-gap' : 'mood-entry';

    prevDay = entryDay;
    shownMood++;
    const row = logRow(list, rowClass, function () {
      clickSound();
      moodEditor(record);
    });
    const top = add(row, el('div', 'mood-entry-top'));

    add(top, el('span', '', formatWhen(record.start)));

    const tags = moodTagsList(record);

    if (record.intensity && moodHasSymptom(tags)) {
      const intensityObj = moodIntensity(record.intensity);

      if (intensityObj) {
        add(top, el('span', `mood-badge ${intensityObj.id}`, intensityObj.name[langCurrent()]));
      }
    } else if (tags.indexOf('calm') >= 0) {
      add(top, el('span', 'mood-badge calm', moodTagName('calm')));
    }

    const tagsBox = add(row, el('div', 'small mood-entry-tags'));

    for (const id of tags) {
      const tag = moodTag(id);

      if (!tag) {
        continue;
      }

      const item = add(tagsBox, el('span', 'mood-entry-tag'));
      const dot = add(item, el('span', 'poop-dot' + (tag.warn ? ' warn' : '')));

      dot.style.background = tag.hex;
      add(item, el('span', tag.warn ? 'primary-text' : '', tag.name[langCurrent()]));
    }
    if (record.note) {
      label(row, 'small muted', record.note);
    }
  }
  if (entries.length === 0) {
    emptyState(list, T(`No mood entries yet`, `Ainda sem registos de disposição`, `Aún sin registros de ánimo`, `Aucune entrée d'humeur`, `Noch keine Einträge`, `Ancora nessun registro`));
  }
}

function moodEditor(existing) {
  const editing = existing !== null && existing !== undefined;
  const panel = modal('edit');
  const now = clockNow();
  const today = localDateInputValue(now);
  const baseEpoch = editing ? existing.start : now;
  let selected = editing ? moodTagsList(existing) : [];
  let intensity = editing && existing.intensity ? existing.intensity : 'mild';

  label(panel, 'title center', editing
    ? T(`Edit mood / symptoms`, `Editar disposição`, `Editar ánimo`, `Modifier l'humeur`, `Befinden bearbeiten`, `Modifica umore`)
    : T(`Add mood / symptoms`, `Adicionar disposição`, `Añadir ánimo`, `Ajouter humeur`, `Befinden eintragen`, `Aggiungi umore`));

  label(panel, 'small muted', T(`What did you notice?`, `O que notou?`, `¿Qué notaste?`, `Qu'avez-vous remarqué ?`, `Was wurde bemerkt?`, `Cosa hai notato?`));

  const picker = add(panel, el('div', 'mood-picker'));
  const chipButtons = {};
  let intensityBox = null;

  function syncMoodUi() {
    for (const tag of MOOD_TAGS) {
      chipButtons[tag.id].classList.toggle('on', selected.indexOf(tag.id) >= 0);
    }
    if (intensityBox !== null) {
      intensityBox.hidden = !moodHasSymptom(selected);
    }
  }

  for (const tag of MOOD_TAGS) {
    const chip = button(picker, 'soft mood-chip', undefined, function () {
      clickSound();
      if (tag.id === 'calm') {
        selected = selected.indexOf('calm') >= 0 ? [] : ['calm'];
      } else {
        selected = selected.filter(function (id) {
          return id !== 'calm';
        });
        const at = selected.indexOf(tag.id);

        if (at >= 0) {
          selected.splice(at, 1);
        } else {
          selected.push(tag.id);
        }
      }
      syncMoodUi();
    });
    const dot = add(chip, el('span', 'poop-dot' + (tag.warn ? ' warn' : '')));

    dot.style.background = tag.hex;
    add(chip, el('span', '', tag.name[langCurrent()]));
    chipButtons[tag.id] = chip;
  }

  intensityBox = add(panel, el('div', 'diaper-section'));
  label(intensityBox, 'small muted', T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`));

  const intensityRow = add(intensityBox, el('div', 'segment compact'));
  const intensityButtons = {};

  for (const item of MOOD_INTENSITIES) {
    intensityButtons[item.id] = button(intensityRow, item.id === intensity ? 'on' : '', item.name[langCurrent()], function () {
      clickSound();
      intensity = item.id;
      for (const key of Object.keys(intensityButtons)) {
        intensityButtons[key].classList.toggle('on', key === intensity);
      }
    });
  }
  syncMoodUi();

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });
  const note = inputField(panel, T(`Notes (optional)`, `Notas (opcional)`, `Notas (opcional)`, `Notes (facultatif)`, `Notizen (optional)`, `Note (opzionale)`), 'text', editing && existing.note ? existing.note : '', {
    maxlength: '160',
    placeholder: T(`e.g. after feeding, massage helped...`, `ex.: após a mamada, massagem ajudou...`, `ej.: tras la toma, masaje ayudó...`, `ex. : après la tétée, massage utile...`, `z. B. nach dem Stillen, Massage half...`, `es.: dopo la poppata, massaggio utile...`),
  });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('mood', existing.id);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    if (selected.length === 0) {
      error.textContent = T(`Choose at least one option.`, `Escolhe pelo menos uma opção.`, `Elige al menos una opción.`, `Choisissez au moins une option.`, `Wähle mindestens eine Option.`, `Scegli almeno un'opzione.`);
      return;
    }

    const start = parseLocalDateTime(date.value, time.value);

    if (start === null) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }
    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }

    const record = { start: start, tags: selected.slice() };
    const trimmed = note.value.trim();

    if (editing) {
      record.id = existing.id;
    }
    if (moodHasSymptom(selected)) {
      record.intensity = intensity;
    }
    if (trimmed) {
      record.note = trimmed;
    }
    moreSave('mood', record);
    alertClose();
    happySound();
    refresh();
    toast(T(`Entry saved`, `Registo guardado`, `Registro guardado`, `Entrée enregistrée`, `Eintrag gespeichert`, `Voce salvata`));
  });
}

// ---- The Diaper and Sleep buttons on Home: full characteristics for pee/poop, and start/end for sleep

const PEE_COLORS = [
  { id: '', hex: '#f4e79c', name: [`Pale / normal`, `Claro / normal`, `Claro / normal`, `Clair / normal`, `Hell / normal`, `Chiaro / normale`] },
  { id: 'dark', hex: '#d9a426', name: [`Dark yellow`, `Amarelo escuro`, `Amarillo oscuro`, `Jaune foncé`, `Dunkelgelb`, `Giallo scuro`] },
  { id: 'pink', hex: '#e8938b', warn: 'always', name: [`Pink / orange`, `Rosado / alaranjado`, `Rosado / naranja`, `Rosé / orange`, `Rosa / orange`, `Rosa / arancione`] },
  { id: 'red', hex: '#c0392b', warn: 'always', name: [`Red`, `Vermelho`, `Rojo`, `Rouge`, `Rot`, `Rosso`] },
];

function peeColor(id) {
  return PEE_COLORS.find(function (color) {
    return color.id === (id || '');
  }) || PEE_COLORS[0];
}

function peeColorName(id) {
  return peeColor(id).name[langCurrent()];
}

function peeAmountOptions() {
  return [
    ['light', T(`Light`, `Pouco`, `Poco`, `Peu`, `Wenig`, `Poco`)],
    ['normal', T(`Normal`, `Normal`, `Normal`, `Normal`, `Normal`, `Normale`)],
    ['heavy', T(`Heavy`, `Muito`, `Mucho`, `Beaucoup`, `Viel`, `Tanto`)],
  ];
}

function poopTextureOptions() {
  return [
    ['liquid', T(`Liquid`, `Líquido`, `Líquido`, `Liquide`, `Flüssig`, `Liquido`)],
    ['soft', T(`Soft`, `Pastoso`, `Pastoso`, `Mou`, `Weich`, `Morbido`)],
    ['firm', T(`Firm`, `Firme`, `Firme`, `Ferme`, `Fest`, `Solido`)],
    ['hard', T(`Hard`, `Duro`, `Duro`, `Dur`, `Hart`, `Duro`)],
  ];
}

function poopAmountOptions() {
  return [
    ['small', T(`Small`, `Pouco`, `Poco`, `Peu`, `Wenig`, `Poco`)],
    ['normal', T(`Normal`, `Normal`, `Normal`, `Normal`, `Normal`, `Normale`)],
    ['large', T(`Large`, `Muito`, `Mucho`, `Beaucoup`, `Viel`, `Tanto`)],
  ];
}

function optionLabel(options, value) {
  const found = options.find(function (item) {
    return item[0] === value;
  });

  return found ? found[1] : '';
}

function localDateInputValue(epoch) {
  const parts = clockSplit(epoch);

  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

function localTimeInputValue(epoch) {
  const parts = clockSplit(epoch);

  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

function parseLocalDateTime(dateValue, timeValue) {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue || '');
  const clock = /^(\d{2}):(\d{2})/.exec(timeValue || '');

  if (!day || !clock) {
    return null;
  }
  return Math.floor(new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]), Number(clock[1]), Number(clock[2]), 0).getTime() / 1000);
}

// Keeps the calendar-day counters (and poop colour) in sync via diaperSyncDay() in core.js

function homeDiaperCb() {
  clickSound();
  diaperHomeEditor(null);
}

function diaperHomeEditor(existing) {
  const editing = existing !== null && existing !== undefined;
  const panel = modal('edit');
  const now = clockNow();
  const today = localDateInputValue(now);
  const baseEpoch = editing ? existing.start : now;

  let kind = editing ? (existing.wet && existing.dirty ? 'both' : (existing.dirty ? 'dirty' : 'wet')) : 'both';
  let peeAmount = editing && existing.peeAmount ? existing.peeAmount : 'normal';
  let peeColorId = editing && existing.peeColor !== undefined ? existing.peeColor : '';
  let poopColorId = editing && existing.poopColor !== undefined ? existing.poopColor : '';
  let poopTexture = editing && existing.poopTexture ? existing.poopTexture : 'soft';
  let poopAmount = editing && existing.poopAmount ? existing.poopAmount : 'normal';

  label(panel, 'title center', editing
    ? T(`Edit diaper`, `Editar fralda`, `Editar pañal`, `Modifier la couche`, `Windel bearbeiten`, `Modifica pannolino`)
    : T(`Add a diaper`, `Adicionar fralda`, `Añadir pañal`, `Ajouter une couche`, `Windel eintragen`, `Aggiungi pannolino`));

  // Helper for a local segment group inside the modal
  function segmentPicker(parent, options, initial, compact, onChange) {
    const row = add(parent, el('div', 'segment' + (compact ? ' compact' : '')));
    const buttons = {};
    let current = initial;

    for (const [value, text] of options) {
      buttons[value] = button(row, value === current ? 'on' : '', text, function () {
        clickSound();
        current = value;
        for (const key of Object.keys(buttons)) {
          buttons[key].classList.toggle('on', key === current);
        }
        onChange(current);
      });
    }
    return row;
  }

  let peeBox = null;
  let poopBox = null;

  function syncSections() {
    if (peeBox !== null) {
      peeBox.hidden = kind === 'dirty';
    }
    if (poopBox !== null) {
      poopBox.hidden = kind === 'wet';
    }
  }

  segmentPicker(panel, [
    ['wet', T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)],
    ['dirty', T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)],
    ['both', T(`Both`, `Ambos`, `Ambos`, `Les deux`, `Beides`, `Entrambi`)],
  ], kind, false, function (value) {
    kind = value;
    syncSections();
  });

  // ---- Pee (Xixi) characteristics
  peeBox = add(panel, el('div', 'diaper-section'));

  const peeHead = add(peeBox, el('div', 'diaper-section-head'));

  image(peeHead, 'art_drop');
  add(peeHead, el('span', 'body', T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)));
  label(peeBox, 'small muted', T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`));
  segmentPicker(peeBox, peeAmountOptions(), peeAmount, true, function (value) {
    peeAmount = value;
  });
  label(peeBox, 'small muted', T(`Colour`, `Cor`, `Color`, `Couleur`, `Farbe`, `Colore`));

  const peeSwatches = add(peeBox, el('div', 'diaper-swatches'));
  const peeColorText = label(peeBox, 'small muted diaper-color-note', '');

  function paintPeeColor() {
    for (const node of peeSwatches.children) {
      node.classList.toggle('on', node.dataset.id === (peeColorId || ''));
    }
    peeColorText.textContent = peeColorName(peeColorId);
    peeColorText.classList.toggle('primary-text', Boolean(peeColor(peeColorId).warn));
  }

  for (const color of PEE_COLORS) {
    const swatch = add(peeSwatches, el('button', 'poop-swatch'));

    swatch.type = 'button';
    swatch.dataset.id = color.id;
    swatch.style.background = color.hex;
    swatch.setAttribute('aria-label', color.name[langCurrent()]);
    swatch.addEventListener('click', function () {
      clickSound();
      peeColorId = color.id;
      paintPeeColor();
    });
  }
  paintPeeColor();

  // ---- Poop (Cocó) characteristics
  poopBox = add(panel, el('div', 'diaper-section'));

  const poopHead = add(poopBox, el('div', 'diaper-section-head'));

  image(poopHead, 'art_poop');
  add(poopHead, el('span', 'body', T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)));
  label(poopBox, 'small muted', T(`Colour`, `Cor`, `Color`, `Couleur`, `Farbe`, `Colore`));

  const poopSwatches = add(poopBox, el('div', 'diaper-swatches'));
  const poopColorText = label(poopBox, 'small muted diaper-color-note', '');

  function paintPoopColor() {
    for (const node of poopSwatches.children) {
      node.classList.toggle('on', node.dataset.id === (poopColorId || ''));
    }
    poopColorText.textContent = poopColorName(poopColorId);
    poopColorText.classList.toggle('primary-text', poopWarn(poopColorId, clockDayNumber(baseEpoch)));
  }

  for (const color of POOP_COLORS) {
    const swatch = add(poopSwatches, el('button', 'poop-swatch'));

    swatch.type = 'button';
    swatch.dataset.id = color.id;
    swatch.style.background = color.hex;
    swatch.setAttribute('aria-label', color.name[langCurrent()]);
    swatch.addEventListener('click', function () {
      clickSound();
      poopColorId = color.id;
      paintPoopColor();
    });
  }
  paintPoopColor();

  label(poopBox, 'small muted', T(`Consistency`, `Consistência`, `Consistencia`, `Consistance`, `Konsistenz`, `Consistenza`));
  segmentPicker(poopBox, poopTextureOptions(), poopTexture, true, function (value) {
    poopTexture = value;
  });
  label(poopBox, 'small muted', T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`));
  segmentPicker(poopBox, poopAmountOptions(), poopAmount, true, function (value) {
    poopAmount = value;
  });

  syncSections();

  // ---- Date, time and optional note
  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });
  const note = inputField(panel, T(`Notes (optional)`, `Notas (opcional)`, `Notas (opcional)`, `Notes (facultatif)`, `Notizen (optional)`, `Note (opzionale)`), 'text', editing && existing.note ? existing.note : '', {
    maxlength: '120',
    placeholder: T(`e.g. leak, mucus, rash...`, `ex.: fuga, muco, assadura...`, `ej.: fuga, moco, irritación...`, `ex. : fuite, mucus, rougeur...`, `z. B. ausgelaufen, Schleim...`, `es.: perdita, muco, arrossamento...`),
  });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      const oldDay = clockDayNumber(existing.start);

      moreDelete('diapers', existing.id);
      diaperSyncDay(oldDay);
      persist();
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = parseLocalDateTime(date.value, time.value);

    if (start === null) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }
    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }

    const wet = kind === 'wet' || kind === 'both' ? 1 : 0;
    const dirty = kind === 'dirty' || kind === 'both' ? 1 : 0;
    const trimmed = note.value.trim();
    const record = { start: start, wet: wet, dirty: dirty };

    if (editing) {
      record.id = existing.id;
    }
    if (wet) {
      record.peeAmount = peeAmount;
      record.peeColor = peeColorId;
    }
    if (dirty) {
      record.poopColor = poopColorId;
      record.poopTexture = poopTexture;
      record.poopAmount = poopAmount;
    }
    if (trimmed) {
      record.note = trimmed;
    }

    const oldDay = editing ? clockDayNumber(existing.start) : null;
    const newDay = clockDayNumber(record.start);

    moreSave('diapers', record);
    if (oldDay !== null && oldDay !== newDay) {
      diaperSyncDay(oldDay);
    }
    diaperSyncDay(newDay);
    persist();
    if (start > markGet('diaper_at', 0)) {
      markSet('diaper_at', start);
    }
    alertClose();
    happySound();
    refresh();
    if (homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }
    toast(T(`Diaper saved`, `Fralda guardada`, `Pañal guardado`, `Couche enregistrée`, `Windel gespeichert`, `Pannolino salvato`));
  });
}

function homeSleepLogCb() {
  clickSound();
  sleepHomeEditor();
}

function sleepHomeEditor(existing, index) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const today = localDateInputValue(now);
  const defaultStart = editing ? existing.start : (state.nap_start !== 0 && state.nap_start < now ? state.nap_start : now - 3600);
  const defaultEnd = editing ? (existing.start + existing.seconds) : now;

  label(panel, 'title center', editing
    ? T(`Edit sleep`, `Editar sono`, `Editar sueño`, `Modifier le sommeil`, `Schlaf bearbeiten`, `Modifica sonno`)
    : T(`Add sleep`, `Adicionar sono`, `Añadir sueño`, `Ajouter un sommeil`, `Schlaf eintragen`, `Aggiungi sonno`));

  const startBox = add(panel, el('div', 'sleep-group'));

  label(startBox, 'body', T(`Start`, `Início`, `Inicio`, `Début`, `Beginn`, `Inizio`));

  const startGrid = add(startBox, el('div', 'field-grid'));
  const startDate = inputField(startGrid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(defaultStart), { max: today, class: 'text-input date-input' });
  const startTime = inputField(startGrid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(defaultStart), { class: 'text-input date-input' });

  const endBox = add(panel, el('div', 'sleep-group'));

  label(endBox, 'body', T(`End`, `Fim`, `Fin`, `Fin`, `Ende`, `Fine`));

  const endGrid = add(endBox, el('div', 'field-grid'));
  const endDate = inputField(endGrid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(defaultEnd), { max: today, class: 'text-input date-input' });
  const endTime = inputField(endGrid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(defaultEnd), { class: 'text-input date-input' });

  const durationLabel = label(panel, 'small primary-text sleep-duration', '');
  const error = label(panel, 'small primary-text center', '');

  function updateDuration() {
    const start = parseLocalDateTime(startDate.value, startTime.value);
    const end = parseLocalDateTime(endDate.value, endTime.value);

    error.textContent = '';
    if (start !== null && end !== null && end > start) {
      const dur = clockFormatDuration(end - start);

      durationLabel.textContent = T(`Duration: ${dur}`, `Duração: ${dur}`, `Duración: ${dur}`, `Durée : ${dur}`, `Dauer: ${dur}`, `Durata: ${dur}`);
    } else {
      durationLabel.textContent = T(`Duration: --`, `Duração: --`, `Duración: --`, `Durée : --`, `Dauer: --`, `Durata: --`);
    }
  }

  for (const field of [startDate, startTime, endDate, endTime]) {
    field.addEventListener('input', updateDuration);
    field.addEventListener('change', updateDuration);
  }
  updateDuration();

  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      storeDeleteNap(index);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = parseLocalDateTime(startDate.value, startTime.value);
    const end = parseLocalDateTime(endDate.value, endTime.value);

    if (start === null || end === null) {
      error.textContent = T(`Choose start and end date and time.`, `Escolhe a data e a hora de início e fim.`, `Elige la fecha y la hora de inicio y fin.`, `Choisissez les dates et heures de début et de fin.`, `Wähle Start- und Endzeit.`, `Scegli data e ora di inizio e fine.`);
      return;
    }
    if (end > clockNow()) {
      error.textContent = T(`End time cannot be in the future.`, `A hora de fim não pode ser no futuro.`, `La hora de fin no puede estar en el futuro.`, `L'heure de fin ne peut pas être dans le futur.`, `Die Endzeit darf nicht in der Zukunft liegen.`, `L'ora di fine non può essere nel futuro.`);
      return;
    }
    if (end <= start) {
      error.textContent = T(`End must be after start.`, `O fim tem de ser depois do início.`, `El fin debe ser después del inicio.`, `La fin doit être après le début.`, `Das Ende muss nach dem Beginn liegen.`, `La fine deve essere dopo l'inizio.`);
      return;
    }

    const seconds = end - start;

    if (seconds < APP_MIN_NAP_S) {
      error.textContent = T(`Sleep must be at least 1 minute.`, `O sono tem de durar pelo menos 1 minuto.`, `El sueño debe durar al menos 1 minuto.`, `Le sommeil doit durer au moins 1 minute.`, `Der Schlaf muss mindestens 1 Minute dauern.`, `Il sonno deve durare almeno 1 minuto.`);
      return;
    }

    if (editing) {
      storeUpdateNap(index, { id: existing.id, start: start, seconds: seconds });
    } else {
      if (state.nap_start !== 0 && Math.abs(start - state.nap_start) < 60) {
        state.nap_start = 0;
        state.nap_mt = Date.now();
      }
      storeInsertNap({ start: start, seconds: seconds });
    }
    alertClose();
    happySound();
    refresh();
    if (!editing && homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }

    const dur = clockFormatDuration(seconds);

    toast(T(`Sleep saved: ${dur}`, `Sono guardado: ${dur}`, `Sueño guardado: ${dur}`, `Sommeil enregistré : ${dur}`, `Schlaf gespeichert: ${dur}`, `Sonno salvato: ${dur}`));
  });
}

function pumpShow(root) {
  const now = clockNow();
  const today = localDateInputValue(now);
  const box = card(root, 'page-card', 40);

  mlStepper(box, pumpMl, function (value) {
    pumpMl = value;
  });

  const places = add(box, el('div', 'segment'));
  const placeButtons = {};
  const placeOpts = [
    ['fridge', T(`Fridge`, `Frigorífico`, `Nevera`, `Frigo`, `Kühlschrank`, `Frigo`)],
    ['freezer', T(`Freezer`, `Congelador`, `Congelador`, `Congélateur`, `Gefrierfach`, `Freezer`)],
    ['none', T(`Use now`, `Usar já`, `Usar ya`, `Tout de suite`, `Sofort`, `Subito`)],
  ];

  for (const [value, text] of placeOpts) {
    placeButtons[value] = button(places, value === pumpPlace ? 'on' : '', text, function () {
      clickSound();
      pumpPlace = value;
      for (const key of Object.keys(placeButtons)) {
        placeButtons[key].classList.toggle('on', key === pumpPlace);
      }
    });
  }

  const grid = add(box, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', today, { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(now), { class: 'text-input date-input' });
  const error = label(box, 'small primary-text center', '');
  const clearError = function () {
    error.textContent = '';
  };

  date.addEventListener('change', clearError);
  time.addEventListener('change', clearError);

  button(box, 'primary', T(`Log pumping`, `Registar extração`, `Anotar extracción`, `Noter le tirage`, `Abpumpen eintragen`, `Segna estrazione`), function (event) {
    const start = parseLocalDateTime(date.value, time.value);

    if (start === null) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }
    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }
    moreSave('pump', { start: start, ml: pumpMl, place: pumpPlace, used: pumpPlace === 'none' ? 1 : 0 });
    if (typeof pushPlanUpdate === 'function') {
      pushPlanUpdate();
    }
    happySound();
    burst(event.currentTarget, 'art_drop');
    toast(T(`Pumping saved: ${pumpMl} ml`, `Extração guardada: ${pumpMl} ml`, `Extracción guardada: ${pumpMl} ml`, `Tirage enregistré : ${pumpMl} ml`, `Abpumpen gespeichert: ${pumpMl} ml`, `Estrazione salvata: ${pumpMl} ml`));
    setTimeout(refresh, 350);
  });

  const rows = pop(add(root, el('div', 'log-list')), 60);

  for (const record of moreList('pump').slice(0, 40)) {
    const row = logRow(rows, '', function () {
      clickSound();
      pumpHomeEditor(record);
    });

    add(row, el('span', '', `${dayName(clockDayNumber(record.start))} ${timeOf(record.start)}`));
    add(row, el('span', 'small muted', placeName(record.place)));
    add(row, el('span', 'total', `${record.ml} ml`));
  }
}

function placeName(place) {
  if (place === 'thawed') {
    return T(`Thawed (24h)`, `Descongelado (24h)`, `Descongelada (24h)`, `Décongelé (24h)`, `Aufgetaut (24 Std.)`, `Scongelato (24h)`);
  }
  if (place === 'freezer') {
    return T(`Freezer`, `Congelador`, `Congelador`, `Congélateur`, `Gefrierfach`, `Freezer`);
  }
  if (place === 'fridge') {
    return T(`Fridge`, `Frigorífico`, `Nevera`, `Frigo`, `Kühlschrank`, `Frigo`);
  }
  return T(`Used`, `Usado`, `Usado`, `Utilisé`, `Verbraucht`, `Usato`);
}

function stockList() {
  return moreList('pump').filter(function (record) {
    return !record.used && (record.place === 'thawed' || record.place === 'fridge' || record.place === 'freezer');
  }).sort(function (a, b) {
    const aThaw = a.place === 'thawed' ? 0 : 1;
    const bThaw = b.place === 'thawed' ? 0 : 1;

    if (aThaw !== bThaw) {
      return aThaw - bThaw;
    }
    if (aThaw === 0) {
      return Number(a.thawed_at || a.start) - Number(b.thawed_at || b.start);
    }
    return a.start - b.start;
  });
}

function stockLogUseBottle(record, withVitd) {
  const now = clockNow();

  moreSave('pump', Object.assign({}, record, { used: 1 }));
  moreSave('bottles', { start: now, ml: record.ml, kind: 'breast', vitd: withVitd ? 1 : 0 });
  if (withVitd) {
    vitdSave(now, null);
  }
  bottleChanged();
  happySound();
  toast(withVitd
    ? T(`Bottle (${record.ml} ml) + Vitamin D logged ✓`, `Biberão (${record.ml} ml) + Vitamina D registados ✓`, `Biberón (${record.ml} ml) + Vitamina D anotados ✓`, `Biberon (${record.ml} ml) + Vitamine D notés ✓`, `Fläschchen (${record.ml} ml) + Vitamin D gespeichert ✓`, `Biberon (${record.ml} ml) + Vitamina D segnati ✓`)
    : T(`Bottle of ${record.ml} ml logged`, `Biberão de ${record.ml} ml registado`, `Biberón de ${record.ml} ml anotado`, `Biberon de ${record.ml} ml noté`, `Fläschchen mit ${record.ml} ml eingetragen`, `Biberon da ${record.ml} ml segnato`));
  refresh();
}

function stockUseBottlePrompt(record) {
  const panel = modal('edit');
  let hasVitd = false;

  label(panel, 'title center', T(`Log bottle from stock`, `Registar biberão do stock`, `Anotar biberón de reserva`, `Noter un biberon du stock`, `Fläschchen aus Vorrat`, `Segna biberon dalla scorta`));
  label(panel, 'body primary-text center', `${placeName(record.place)} · ${shortDate(record.start)} · ${record.ml} ml`);

  const vitdWrap = add(panel, el('label', 'bottle-vitd-check'));
  const vitdBox = add(vitdWrap, el('input'));

  vitdBox.type = 'checkbox';
  vitdBox.checked = false;

  const vitdIco = add(vitdWrap, el('span', 'bottle-vitd-ico'));

  vitdIco.appendChild(icon('vitd'));

  const vitdText = add(vitdWrap, el('span', 'bottle-vitd-text'));

  add(vitdText, el('span', 'body', T(`Contains Vitamin D`, `Contém Vitamina D`, `Contiene Vitamina D`, `Contient de la Vitamine D`, `Enthält Vitamin D`, `Contiene Vitamina D`)));

  const vitdHint = add(vitdText, el('span', 'small muted', T(`Already logged today`, `Já registada hoje`, `Ya anotada hoy`, `Déjà notée aujourd'hui`, `Heute bereits erfasst`, `Già segnata oggi`)));

  vitdHint.hidden = !vitdGiven(todayNumber());
  vitdBox.addEventListener('change', function () {
    clickSound();
    hasVitd = vitdBox.checked;
    vitdWrap.classList.toggle('checked', hasVitd);
  });

  const buttons = add(panel, el('div', 'modal-buttons'));

  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Log bottle`, `Registar biberão`, `Anotar biberón`, `Noter biberon`, `Speichern`, `Segna biberon`), function () {
    alertClose();
    stockLogUseBottle(record, hasVitd);
  });
}

function stockFrozenAlert(record) {
  const panel = modal('edit');

  label(panel, 'title center', T(`Frozen milk · 24h max`, `Leite congelado · máx. 24h`, `Leche congelada · máx. 24h`, `Lait congelé · 24h max`, `Gefrorene Milch · max. 24 Std.`, `Latte congelato · max 24h`));
  label(panel, 'body primary-text center', `${shortDate(record.start)} · ${record.ml} ml`);
  label(panel, 'small muted center', T(
    `Once thawed in the fridge, frozen breast milk must be used within 24 hours and never refrozen.`,
    `Depois de descongelado no frigorífico, o leite congelado deve ser usado no máximo em 24 horas e nunca voltar a congelar.`,
    `Una vez descongelada en la nevera, la leche congelada debe usarse en un máximo de 24 horas y nunca volver a congelarse.`,
    `Une fois décongelé au frigo, le lait congelé doit être utilisé sous 24 heures maximum et ne jamais être recongelé.`,
    `Im Kühlschrank aufgetaute Milch muss innerhalb von max. 24 Stunden verbraucht und darf nicht wieder eingefroren werden.`,
    `Una volta scongelato in frigo, il latte congelato va usato entro max 24 ore e mai ricongelato.`
  ));

  const actions = add(panel, el('div', 'frozen-actions'));

  button(actions, 'primary', T(`Thaw now (24h)`, `Descongelar (24h)`, `Descongelar (24h)`, `Décongeler (24h)`, `Auftauen (24 Std.)`, `Scongela (24h)`), function () {
    moreSave('pump', Object.assign({}, record, { place: 'thawed', thawed_at: clockNow(), used: 0 }));
    phoneSet('thaw-asked:' + record.id, '');
    alertClose();
    happySound();
    if (typeof pushPlanUpdate === 'function') {
      pushPlanUpdate();
    }
    toast(T(`Thawing started · use within 24h`, `A descongelar · usar em máx. 24h`, `Descongelando · usar en máx. 24h`, `Décongélation · utiliser sous 24h`, `Taut auf · max. 24 Std. haltbar`, `In scongelamento · usare entro 24h`));
    refresh();
  });
  button(actions, 'soft', T(`Already thawed · log bottle`, `Já descongelado · registar biberão`, `Ya descongelada · anotar biberón`, `Déjà décongelé · noter biberon`, `Schon aufgetaut · Fläschchen`, `Già scongelato · segna biberon`), function () {
    clickSound();
    stockUseBottlePrompt(record);
  });
  button(actions, 'soft', wordCancel(), alertClose);
}

function stockShow(root) {
  const today = todayNumber();
  const stock = stockList();
  const expiring = stockExpiring(today);
  const total = stock.reduce(function (sum, record) {
    return sum + record.ml;
  }, 0);
  const box = card(root, 'page-card', 40);

  label(box, 'large primary-text center', `${total} ml`);
  label(box, 'small muted center', T(`Use the oldest first. Fridge: up to ${FRIDGE_DAYS} days. Freezer: up to 6 months. Thawed: max ${THAWED_HOURS}h.`, `Usa primeiro o mais antigo. Frigorífico: até ${FRIDGE_DAYS} dias. Congelador: até 6 meses. Descongelado: máx. ${THAWED_HOURS}h.`, `Usa primero la más antigua. Nevera: hasta ${FRIDGE_DAYS} días. Congelador: hasta 6 meses. Descongelada: máx. ${THAWED_HOURS}h.`, `Utilisez d'abord le plus ancien. Frigo : ${FRIDGE_DAYS} jours max. Congélateur : 6 mois max. Décongelé : ${THAWED_HOURS}h max.`, `Das Älteste zuerst. Kühlschrank: bis ${FRIDGE_DAYS} Tage. Gefrierfach: bis 6 Monate. Aufgetaut: max. ${THAWED_HOURS} Std.`, `Usa prima il più vecchio. Frigo: fino a ${FRIDGE_DAYS} giorni. Freezer: fino a 6 mesi. Scongelato: max ${THAWED_HOURS}h.`));

  if (expiring.length > 0) {
    const expiredCount = expiring.filter(function (item) {
      return item.left < 0;
    }).length;
    const soonCount = expiring.length - expiredCount;
    const top = expiring[0];
    const banner = card(root, 'page-card stock-warn-banner' + (top.left < 0 || (!top.thawed && top.left === 0) ? ' urgent' : ''), 50);

    label(banner, 'body', T(`Expiry alert`, `Aviso de validade`, `Aviso de caducidad`, `Alerte péremption`, `Haltbarkeitshinweis`, `Avviso scadenza`));

    const parts = [];

    if (expiredCount > 0) {
      parts.push(T(`${expiredCount} expired`, `${expiredCount} fora de prazo`, `${expiredCount} caducada(s)`, `${expiredCount} expiré(s)`, `${expiredCount} abgelaufen`, `${expiredCount} scaduto/i`));
    }
    if (soonCount > 0) {
      parts.push(T(`${soonCount} expiring soon`, `${soonCount} a terminar validade`, `${soonCount} por caducar`, `${soonCount} bientôt expiré(s)`, `${soonCount} läuft bald ab`, `${soonCount} in scadenza`));
    }
    label(banner, 'small', parts.join(' · '));
    label(banner, 'small muted', `${placeName(top.record.place)} · ${shortDate(top.record.start)} · ${top.record.ml} ml · ${stockItemLeftText(top)}`);
  }

  const rows = pop(add(root, el('div', 'log-list')), 60);

  for (const record of stock) {
    const info = stockItemStatus(record, today);
    const rowCls = 'stock-row' + (info.state === 'expired' ? ' is-expired' : (info.state === 'soon' || (!info.thawed && info.left === 0) ? ' is-soon' : (info.state === 'thawed' ? ' is-thawed' : '')));
    const txtCls = 'small ' + (info.state === 'expired' ? 'old' : (info.state === 'soon' || (!info.thawed && info.left === 0) ? 'warn' : (info.state === 'thawed' ? 'thaw' : 'muted')));
    const row = logRow(rows, rowCls, null);
    const text = add(row, el('span', ''));

    add(text, el('div', '', `${shortDate(record.start)} · ${record.ml} ml`));
    add(text, el('div', txtCls, `${placeName(record.place)} · ${stockItemLeftText(info)}`));
    button(row, 'soft small-btn', T(`Use`, `Usar`, `Usar`, `Utiliser`, `Nutzen`, `Usa`), function () {
      if (record.place === 'freezer') {
        clickSound();
        stockFrozenAlert(record);
        return;
      }
      if (info.thawed && info.leftSec <= 0) {
        clickSound();
        alertShow(
          MOOD_NORMAL,
          T(`Expired (>24h)`, `Fora de prazo (>24h)`, `Caducada (>24h)`, `Expiré (>24h)`, `Abgelaufen (>24 Std.)`, `Scaduto (>24h)`),
          T(`More than 24 hours have passed since thawing this milk. It is safest to discard it.`, `Já passaram mais de 24 horas desde que descongelaste este leite. O mais seguro é descartar.`, `Han pasado más de 24 horas desde que descongelaste esta leche. Es más seguro desecharla.`, `Plus de 24 heures se sont écoulées depuis la décongélation. Il vaut mieux le jeter.`, `Seit dem Auftauen sind mehr als 24 Stunden vergangen. Am besten entsorgen.`, `Sono passate più di 24 ore dallo scongelamento. È più sicuro buttarlo.`),
          T(`Discard`, `Descartar`, `Descartar`, `Jeter`, `Entsorgen`, `Scarta`),
          function () {
            moreSave('pump', Object.assign({}, record, { used: 1 }));
            alertDismiss();
            if (typeof pushPlanUpdate === 'function') {
              pushPlanUpdate();
            }
            refresh();
          },
          wordCancel(),
          null
        );
        return;
      }
      clickSound();
      stockUseBottlePrompt(record);
    });
    button(row, 'soft small-btn', '✕', function () {
      confirmDelete(`${shortDate(record.start)} · ${record.ml} ml`, function () {
        moreSave('pump', Object.assign({}, record, { used: 1 }));
        if (typeof pushPlanUpdate === 'function') {
          pushPlanUpdate();
        }
      });
    });
  }
  if (stock.length === 0) {
    emptyState(rows, T(`No milk stored`, `Sem leite guardado`, `Sin leche guardada`, `Pas de lait stocké`, `Keine Milch gelagert`, `Nessun latte conservato`));
  }
}

function milkShow(root) {
  if (milkTab !== 'stock') {
    milkTab = 'pump';
  }
  choiceRow(root, [['pump', T(`Pumping`, `Extração`, `Extracción`, `Tirage`, `Abpumpen`, `Estrazione`)], ['stock', `${T(`Stock`, `Stock`, `Reserva`, `Réserve`, `Vorrat`, `Scorta`)} (${stockList().length})`]], milkTab, function (value) {
    milkTab = value;
  });
  if (milkTab === 'stock') {
    stockShow(root);
  } else {
    pumpShow(root);
  }
}

pageRegister('milk', {
  icon: 'art_glass',
  title: function () {
    return T(`Pumping and stock`, `Extração e stock`, `Extracción y reserva`, `Tirage et réserve`, `Abpumpen und Vorrat`, `Estrazione e scorta`);
  },
  note: function () {
    const total = stockList().reduce(function (sum, record) {
      return sum + record.ml;
    }, 0);
    const base = T(`Stock: ${total} ml`, `Stock: ${total} ml`, `Reserva: ${total} ml`, `Réserve : ${total} ml`, `Vorrat: ${total} ml`, `Scorta: ${total} ml`);
    const expiringCount = stockExpiring().length;

    if (expiringCount > 0) {
      return `${base} · ⚠ ${expiringCount} ${T(`expiring`, `a expirar`, `por caducar`, `bientôt expiré`, `läuft ab`, `in scadenza`)}`;
    }
    return base;
  },
  show: milkShow,
});

// ---------------------------------------------------------------- Diary of first times, with a photo

// The small copy in the record (the list, the PDFs, servers without files)
const PHOTO_SIZE = 480;
const PHOTO_QUALITY = 0.72;
const PHOTOS_MAX_CHARS = 1200000;
// The photo itself goes to the server as a file, as the phone took it (up to the servers' limit)
const PHOTO_FILE_MAX = 20000000;
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function diaryPresets() {
  return [
    T(`😊 First smile`, `😊 Primeiro sorriso`, `😊 Primera sonrisa`, `😊 Premier sourire`, `😊 Erstes Lächeln`, `😊 Primo sorriso`),
    T(`😂 First laugh`, `😂 Primeira gargalhada`, `😂 Primera carcajada`, `😂 Premier éclat de rire`, `😂 Erstes Lachen`, `😂 Prima risata`),
    T(`💪 Holds the head`, `💪 Segura a cabeça`, `💪 Sostiene la cabeza`, `💪 Tient sa tête`, `💪 Hält den Kopf`, `💪 Tiene la testa`),
    T(`🔄 Rolled over`, `🔄 Rebolou`, `🔄 Se dio la vuelta`, `🔄 S'est retourné`, `🔄 Umgedreht`, `🔄 Si è girato`),
    T(`🦷 First tooth`, `🦷 Primeiro dente`, `🦷 Primer diente`, `🦷 Première dent`, `🦷 Erster Zahn`, `🦷 Primo dentino`),
    T(`🪑 Sits up`, `🪑 Senta-se sozinho`, `🪑 Se sienta solo`, `🪑 S'assoit seul`, `🪑 Sitzt allein`, `🪑 Sta seduto`),
    T(`🥣 First solid food`, `🥣 Primeira papa`, `🥣 Primera papilla`, `🥣 Première purée`, `🥣 Erster Brei`, `🥣 Prima pappa`),
    T(`🐣 Crawls`, `🐣 Gatinhou`, `🐣 Gatea`, `🐣 Marche à quatre pattes`, `🐣 Krabbelt`, `🐣 Gattona`),
    T(`💬 First word`, `💬 Primeira palavra`, `💬 Primera palabra`, `💬 Premier mot`, `💬 Erstes Wort`, `💬 Prima parola`),
    T(`👣 First steps`, `👣 Primeiros passos`, `👣 Primeros pasos`, `👣 Premiers pas`, `👣 Erste Schritte`, `👣 Primi passi`),
    T(`🛁 First bath`, `🛁 Primeiro banho`, `🛁 Primer baño`, `🛁 Premier bain`, `🛁 Erstes Bad`, `🛁 Primo bagnetto`),
    T(`🌙 Slept all night`, `🌙 Dormiu a noite toda`, `🌙 Durmió toda la noche`, `🌙 Première nuit complète`, `🌙 Durchgeschlafen`, `🌙 Dormito tutta la notte`),
    T(`✈️ First outing`, `✈️ Primeiro passeio`, `✈️ Primer paseo`, `✈️ Première sortie`, `✈️ Erster Ausflug`, `✈️ Prima uscita`),
    T(`🎂 Monthly milestone`, `🎂 Mesversário`, `🎂 Cumplemés`, `🎂 Moisiversaire`, `🎂 Monatstag`, `🎂 Mesiversario`),
  ];
}

// Photos of every baby (twins share the account's 1 MB on the server)
function photosChars(except) {
  const count = function (list) {
    return (list || []).reduce(function (sum, record) {
      return sum + (record.id !== except && record.photo ? record.photo.length : 0);
    }, 0);
  };
  let total = count(moreList('diary'));

  for (const id of Object.keys(babies.data)) {
    const blob = babies.data[id];

    total += blob && blob.more ? count(blob.more.diary) : 0;
  }
  return total;
}

// A picture drawn again at most `side` pixels: a data URL, or a Blob with `asBlob`
function photoDraw(file, side, quality, asBlob) {
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = function () {
      const scale = Math.min(1, side / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');

      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      if (!asBlob) {
        resolve(canvas.toDataURL('image/jpeg', quality));
        return;
      }
      canvas.toBlob(function (blob) {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('image'));
        }
      }, 'image/jpeg', quality);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error('image'));
    };
    img.src = url;
  });
}

// The small copy kept in the record
function photoRead(file) {
  return photoDraw(file, PHOTO_SIZE, PHOTO_QUALITY, false);
}

// The photo to keep: the phone's own file when it is a JPEG / PNG / WebP within the limit,
// otherwise (HEIC, too big) a sharp JPEG as large as fits
function photoOriginalOf(file, limit) {
  const max = limit || PHOTO_FILE_MAX;

  if (PHOTO_TYPES[file.type] && file.size > 0 && file.size <= max) {
    return Promise.resolve(file.slice(0, file.size, file.type));
  }

  const tries = [[4096, 0.92], [3072, 0.88], [2048, 0.85], [1600, 0.8], [1200, 0.75]];

  return tries.reduce(function (chain, step) {
    return chain.then(function (found) {
      return found || photoDraw(file, step[0], step[1], true).then(function (blob) {
        return blob.size <= max ? blob : null;
      });
    });
  }, Promise.resolve(null)).then(function (blob) {
    if (!blob) {
      throw new Error('image');
    }
    return blob;
  });
}

let diaryFilter = 'all';
let diaryQuery = '';

function diaryAgeText(epoch) {
  const born = babyBornDay();
  const when = clockDayNumber(epoch);
  const diffDays = Math.max(0, when - born);

  if (diffDays === 0) {
    return T(`Day of birth`, `Dia do nascimento`, `Día de nacimiento`, `Jour de naissance`, `Geburtstag`, `Giorno della nascita`);
  }
  const months = Math.floor(diffDays / 30.4375);

  if (months <= 0) {
    return `${diffDays} ${wordDay(diffDays)}`;
  }
  return ageWords(months);
}

function diaryEditor(record) {
  const panel = modal('edit');
  const editing = record !== null;
  let photo = editing ? record.photo || '' : '';
  // The photo as taken (a Blob), only when a new one was chosen
  let original = null;

  label(panel, 'title center', editing ? T(`Edit moment`, `Editar momento`, `Editar momento`, `Modifier le moment`, `Moment bearbeiten`, `Modifica momento`) : T(`New moment`, `Novo momento`, `Nuevo momento`, `Nouveau moment`, `Neuer Moment`, `Nuovo momento`));

  const chips = add(panel, el('div', 'chips-wrap'));
  const title = inputField(panel, T(`What happened?`, `O que aconteceu?`, `¿Qué pasó?`, `Que s'est-il passé ?`, `Was ist passiert?`, `Cosa è successo?`), 'text', editing ? record.title : '', { maxlength: '60' });

  for (const preset of diaryPresets()) {
    button(chips, 'soft', preset, function () {
      clickSound();
      title.value = preset;
    });
  }

  const date = inputField(panel, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', editing ? isoDay(clockDayNumber(record.start)) : isoDay(todayNumber()), { max: isoDay(todayNumber()), class: 'text-input date-input' });
  const note = inputField(panel, T(`Tell the story`, `Conta a história`, `Cuenta la historia`, `Racontez ce moment`, `Erzähl die Geschichte`, `Racconta il momento`), 'textarea', editing ? record.note || '' : '', { maxlength: '400' });
  const preview = add(panel, el('img', 'photo-preview'));
  const file = add(panel, el('input'));
  const error = label(panel, 'small primary-text center', '');
  const photoRow = add(panel, el('div', 'diary-photo-actions'));
  const pickBtn = button(photoRow, 'soft', '', function () {
    file.click();
  });
  const clearBtn = button(photoRow, 'soft', T(`Remove photo`, `Remover foto`, `Quitar foto`, `Retirer la photo`, `Foto entfernen`, `Rimuovi foto`), function () {
    clickSound();
    photo = '';
    original = null;
    file.value = '';
    syncPhotoUi();
  });

  function syncPhotoUi() {
    preview.hidden = !photo;
    preview.src = photo || '';
    clearBtn.hidden = !photo;
    pickBtn.textContent = photo
      ? T(`Change photo`, `Mudar fotografia`, `Cambiar foto`, `Changer la photo`, `Foto ändern`, `Cambia foto`)
      : T(`Add photo`, `Adicionar fotografia`, `Añadir foto`, `Ajouter une photo`, `Foto hinzufügen`, `Aggiungi foto`);
  }

  preview.alt = '';
  file.type = 'file';
  file.accept = 'image/*';
  file.hidden = true;
  file.addEventListener('change', function () {
    if (!file.files || !file.files[0]) {
      return;
    }
    const picked = file.files[0];

    error.textContent = '';
    Promise.all([photoRead(picked), photoOriginalOf(picked)]).then(function (both) {
      const data = both[0];

      if (photosChars(editing ? record.id : '') + data.length > PHOTOS_MAX_CHARS) {
        error.textContent = T(`Too many photos: delete an old one first.`, `Demasiadas fotos: apaga uma antiga primeiro.`, `Demasiadas fotos: borra una antigua primero.`, `Trop de photos : supprimez-en une ancienne.`, `Zu viele Fotos: lösche zuerst ein altes.`, `Troppe foto: eliminane prima una vecchia.`);
        return;
      }
      photo = data;
      original = both[1];
      syncPhotoUi();
    }, function () {
      error.textContent = T(`Could not read that picture.`, `Não consegui ler essa imagem.`, `No pude leer esa imagen.`, `Image illisible.`, `Bild nicht lesbar.`, `Immagine non leggibile.`);
    });
  });
  syncPhotoUi();

  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      photoForget(record);
      moreDelete('diary', record.id);
      alertDismiss();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = noonOf(date.value);

    if (!title.value.trim() || !start) {
      error.textContent = T(`Write what happened.`, `Escreve o que aconteceu.`, `Escribe qué pasó.`, `Écrivez ce qui s'est passé.`, `Schreib, was passiert ist.`, `Scrivi cosa è successo.`);
      return;
    }
    const id = editing ? record.id : newId();
    // A new or changed picture gets a new file name, so the other phones fetch it again
    const changed = photo !== (editing ? record.photo || '' : '');
    const photoFile = !photo ? '' : changed ? photoNewName(id, original ? PHOTO_TYPES[original.type] || 'jpg' : 'jpg') : photoName(record);
    const full = !photo ? 0 : changed ? (original ? 1 : 0) : record.photo_full || 0;

    if (editing && changed) {
      photoForget(record);
    }
    if (changed && original) {
      // Kept on this phone until it is on the server (and after, for the full view offline)
      photoStorePut(photoFile, original).catch(noop);
    }
    moreSave('diary', { id: id, start: start, title: title.value.trim().slice(0, 60), note: note.value.trim().slice(0, 400), photo: photo, photo_file: photoFile, photo_full: full });
    alertDismiss();
    happySound();
    refresh();
    confettiPop(screenEl.querySelector('.diary-card') || screenEl, 30);
  });
}

function diaryShow(root) {
  const list = moreList('diary');
  const photosCount = list.filter(function (item) {
    return Boolean(item.photo);
  }).length;
  const hero = card(root, 'page-card diary-hero', 30);
  const heroTop = add(hero, el('div', 'diary-hero-top'));
  const heroText = add(heroTop, el('div', ''));

  label(heroText, 'body primary-text', T(`${config.name}'s memories`, `Memórias de ${config.name}`, `Recuerdos de ${config.name}`, `Souvenirs de ${config.name}`, `Erinnerungen von ${config.name}`, `Ricordi di ${config.name}`));
  label(heroText, 'small muted', T(`Every smile, milestone and little story.`, `Cada sorriso, conquista e pequena história.`, `Cada sonrisa, logro y pequeña historia.`, `Chaque sourire, étape et petite histoire.`, `Jedes Lächeln, jeder Meilenstein und jede Geschichte.`, `Ogni sorriso, traguardo e piccola storia.`));

  const statsRow = add(hero, el('div', 'diary-hero-stats'));

  add(statsRow, el('span', 'diary-pill', `✨ ${list.length} ${list.length === 1 ? T(`moment`, `momento`, `momento`, `moment`, `Moment`, `momento`) : T(`moments`, `momentos`, `momentos`, `moments`, `Momente`, `momenti`)}`));
  add(statsRow, el('span', 'diary-pill', `📷 ${photosCount} ${photosCount === 1 ? T(`photo`, `foto`, `foto`, `photo`, `Foto`, `foto`) : T(`photos`, `fotos`, `fotos`, `photos`, `Fotos`, `foto`)}`));
  button(hero, 'primary', T(`+ New moment`, `+ Novo momento`, `+ Nuevo momento`, `+ Nouveau moment`, `+ Neuer Moment`, `+ Nuovo momento`), function () {
    clickSound();
    diaryEditor(null);
  });

  if (list.length === 0) {
    emptyState(root, T(`Keep the first times here: a smile, a tooth, the first steps...`, `Guarda aqui as primeiras vezes: um sorriso, um dente, os primeiros passos...`, `Guarda aquí las primeras veces: una sonrisa, un diente, los primeros pasos...`, `Gardez ici les premières fois : un sourire, une dent, les premiers pas...`, `Halte hier die ersten Male fest: ein Lächeln, ein Zahn, die ersten Schritte...`, `Conserva qui le prime volte: un sorriso, un dentino, i primi passi...`));
    return;
  }

  const toolbar = card(root, 'page-card diary-toolbar', 45);
  const filterBar = add(toolbar, el('div', 'segment'));
  const allBtn = button(filterBar, diaryFilter === 'all' ? 'on' : '', T(`All`, `Todos`, `Todos`, `Tous`, `Alle`, `Tutti`), function () {
    clickSound();
    diaryFilter = 'all';
    allBtn.classList.add('on');
    photoBtn.classList.remove('on');
    renderList();
  });
  const photoBtn = button(filterBar, diaryFilter === 'photos' ? 'on' : '', T(`With photo`, `Com foto`, `Con foto`, `Avec photo`, `Mit Foto`, `Con foto`), function () {
    clickSound();
    diaryFilter = 'photos';
    photoBtn.classList.add('on');
    allBtn.classList.remove('on');
    renderList();
  });
  const search = add(toolbar, el('input', 'text-input diary-search'));

  search.type = 'search';
  search.value = diaryQuery;
  search.placeholder = T(`Search moments…`, `Pesquisar momentos…`, `Buscar momentos…`, `Rechercher…`, `Momente suchen…`, `Cerca momenti…`);

  const timeline = add(root, el('div', 'diary-timeline'));

  function renderList() {
    const q = plainText(diaryQuery).trim();
    const filtered = list.filter(function (record) {
      if (diaryFilter === 'photos' && !record.photo) {
        return false;
      }
      if (q !== '') {
        const hay = plainText(`${record.title || ''} ${record.note || ''} ${shortDate(record.start)}`);

        return hay.indexOf(q) >= 0;
      }
      return true;
    });

    timeline.textContent = '';
    if (filtered.length === 0) {
      emptyState(timeline, T(`No moments match your filter.`, `Nenhum momento corresponde ao filtro.`, `Ningún momento coincide con el filtro.`, `Aucun moment ne correspond au filtre.`, `Keine Momente passen zum Filter.`, `Nessun momento corrisponde al filtro.`));
      return;
    }
    filtered.forEach(function (record, i) {
      const box = pop(add(timeline, el('button', 'card diary-card')), 50 + Math.min(i, 6) * 25);

      box.type = 'button';
      box.addEventListener('click', function () {
        clickSound();
        diaryEditor(record);
      });
      if (record.photo) {
        const wrap = add(box, el('div', 'diary-photo-wrap'));
        const img = add(wrap, el('img'));

        img.src = record.photo;
        img.alt = '';
        add(wrap, el('span', 'diary-photo-zoom', T(`View`, `Ver foto`, `Ver`, `Voir`, `Ansehen`, `Vedi`)));
        wrap.addEventListener('click', function (event) {
          event.stopPropagation();
          clickSound();
          photoViewer(record);
        });
      }

      const head = add(box, el('div', 'diary-card-head'));

      add(head, el('div', 'diary-card-title', record.title));

      const badges = add(box, el('div', 'diary-badges'));

      add(badges, el('span', 'diary-badge', `📅 ${shortDate(record.start)}`));
      add(badges, el('span', 'diary-badge', `🌱 ${diaryAgeText(record.start)}`));
      if (record.note) {
        add(box, el('div', 'diary-note', record.note));
      }
    });
  }

  search.addEventListener('input', function () {
    diaryQuery = search.value;
    renderList();
  });
  renderList();
}

let photoViewUrl = '';

// The photo whole: from this phone, else from the server, else the small copy
function photoViewer(record) {
  const panel = modal('photo-view');
  const img = add(panel, el('img'));
  const info = label(panel, 'small muted center', T(`Opening the photo…`, `A abrir a fotografia…`, `Abriendo la foto…`, `Ouverture de la photo…`, `Foto wird geöffnet…`, `Apro la foto…`));
  const buttons = add(panel, el('div', 'modal-buttons'));
  let blob = null;

  if (photoViewUrl) {
    URL.revokeObjectURL(photoViewUrl);
    photoViewUrl = '';
  }
  img.src = record.photo;
  img.alt = record.title || '';
  button(buttons, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), alertClose);

  const save = button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Enregistrer`, `Speichern`, `Salva`), function () {
    if (blob) {
      downloadBlob(blob, `${dmyFile(clockDayNumber(record.start))}-${fileSafe(record.title)}.${PHOTO_TYPES[blob.type] || 'jpg'}`);
    }
  });

  save.disabled = true;
  photoOriginal(record).then(function (found) {
    if (!img.isConnected) {
      return;
    }
    blob = found || photoBlob(record.photo);
    save.disabled = false;
    if (found && (record.photo_full || 0) === 1) {
      photoViewUrl = URL.createObjectURL(found);
      img.src = photoViewUrl;
      info.textContent = T(`Original photo · ${photoSizeText(found.size)}`, `Fotografia original · ${photoSizeText(found.size)}`, `Foto original · ${photoSizeText(found.size)}`, `Photo d'origine · ${photoSizeText(found.size)}`, `Originalfoto · ${photoSizeText(found.size)}`, `Foto originale · ${photoSizeText(found.size)}`);
    } else if ((record.photo_full || 0) === 1 && !serverFiles) {
      info.textContent = T(`Only the small copy here: this server does not keep photo files, so the original stays on the phone that took it.`, `Aqui só a cópia pequena: este servidor não guarda ficheiros de fotografias, por isso o original fica no telemóvel que a tirou.`, `Aquí solo la copia pequeña: este servidor no guarda archivos de fotos, así que el original queda en el móvil que la hizo.`, `Ici seulement la petite copie : ce serveur ne garde pas les fichiers photo, l'original reste sur le téléphone qui l'a prise.`, `Hier nur die kleine Kopie: Dieser Server speichert keine Fotodateien, das Original bleibt auf dem Handy, das es gemacht hat.`, `Qui solo la copia piccola: questo server non conserva i file delle foto, l'originale resta sul telefono che l'ha scattata.`);
    } else if ((record.photo_full || 0) === 1) {
      info.textContent = T(`Only the small copy for now: the original is still on the phone that took it (it goes up at its next sync).`, `Por agora só a cópia pequena: o original ainda está no telemóvel que a tirou (sobe na próxima sincronização dele).`, `Por ahora solo la copia pequeña: el original sigue en el móvil que la hizo (se sube en su próxima sincronización).`, `Pour l'instant, seulement la petite copie : l'original est encore sur le téléphone qui l'a prise (envoyé à sa prochaine synchronisation).`, `Vorerst nur die kleine Kopie: Das Original ist noch auf dem Handy, das es gemacht hat (es wird bei dessen nächster Synchronisierung hochgeladen).`, `Per ora solo la copia piccola: l'originale è ancora sul telefono che l'ha scattata (si carica alla sua prossima sincronizzazione).`);
    } else {
      info.textContent = T(`This photo was saved small, by an older version of the app.`, `Esta fotografia foi guardada pequena, por uma versão antiga da app.`, `Esta foto se guardó pequeña, con una versión antigua de la app.`, `Cette photo a été enregistrée en petit, par une ancienne version de l'app.`, `Dieses Foto wurde von einer älteren App-Version klein gespeichert.`, `Questa foto è stata salvata piccola, da una versione precedente dell'app.`);
    }
  });
}

function photoSizeText(bytes) {
  return bytes >= 1000000 ? `${(bytes / 1000000).toFixed(1).replace('.', langCurrent() === 0 ? '.' : ',')} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

pageRegister('diary', {
  icon: 'art_diary',
  title: function () {
    return T(`Diary`, `Diário`, `Diario`, `Journal intime`, `Tagebuch`, `Diario`);
  },
  note: function () {
    return T(`First times and photos`, `Primeiras vezes e fotos`, `Primeras veces y fotos`, `Premières fois et photos`, `Erste Male und Fotos`, `Prime volte e foto`);
  },
  show: diaryShow,
});
