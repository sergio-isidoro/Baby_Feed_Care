'use strict';

// =========================================================================
// Care Plus: Health (Temperature & Medications), Solids & Allergens,
// 24h Routine Timeline, Wake Windows, Pediatrician Visits & Questions,
// Media Session / Persistent Feed Notification, and Backup / Restore.
// =========================================================================

// ---------------------------------------------------------------- Temperature & Fever

const TEMP_FEVER_C = 38.0;
const TEMP_SUBFEBRILE_C = 37.5;

const TEMP_METHODS = [
  { id: 'axillary', name: ['Armpit', 'Axila', 'Axila', 'Aisselle', 'Achsel', 'Ascella'] },
  { id: 'rectal', name: ['Rectal', 'Retal', 'Rectal', 'Rectale', 'Rektal', 'Rettale'] },
  { id: 'ear', name: ['Ear', 'Ouvido', 'Oído', 'Oreille', 'Ohr', 'Orecchio'] },
  { id: 'forehead', name: ['Forehead', 'Testa', 'Frente', 'Front', 'Stirn', 'Fronte'] },
];

function tempUseF() {
  return Boolean(config && config.temp_unit === 1);
}

function tempToDisplayValue(tempC) {
  const c = Number(tempC) || 0;

  return tempUseF() ? (c * 9) / 5 + 32 : c;
}

function tempFromInput(rawVal) {
  const n = Number(String(rawVal || '').replace(',', '.'));

  if (!Number.isFinite(n)) {
    return null;
  }
  const c = tempUseF() ? ((n - 32) * 5) / 9 : n;

  if (c < 33 || c > 43) {
    return null;
  }
  return Math.round(c * 10) / 10;
}

function tempFormat(tempC) {
  const v = tempToDisplayValue(tempC).toFixed(1);

  return tempUseF() ? `${v} °F` : `${v} °C`;
}

function tempIsFever(tempC) {
  return Number(tempC) >= TEMP_FEVER_C;
}

function tempIsSubfebrile(tempC) {
  const c = Number(tempC);

  return c >= TEMP_SUBFEBRILE_C && c < TEMP_FEVER_C;
}

function tempMethodName(id) {
  const found = TEMP_METHODS.find(function (item) {
    return item.id === id;
  }) || TEMP_METHODS[0];

  return found.name[langCurrent()];
}

function tempEditor(existing) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing ? existing.start : now;
  const today = localDateInputValue(now);

  label(panel, 'title center', editing
    ? T('Edit temperature', 'Editar temperatura', 'Editar temperatura', 'Modifier température', 'Temperatur bearbeiten', 'Modifica temperatura')
    : T('Add temperature', 'Adicionar temperatura', 'Añadir temperatura', 'Ajouter température', 'Temperatur eintragen', 'Aggiungi temperatura'));

  const grid = add(panel, el('div', 'field-grid'));
  const dateIn = inputField(grid, T('Date', 'Data', 'Fecha', 'Date', 'Datum', 'Data'), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const timeIn = inputField(grid, T('Time', 'Hora', 'Hora', 'Heure', 'Uhrzeit', 'Ora'), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });

  const defTemp = editing ? tempToDisplayValue(existing.tempC).toFixed(1) : (tempUseF() ? '98.6' : '36.8');
  const unitLabel = tempUseF() ? '°F' : '°C';
  const tempIn = inputField(panel, T(`Temperature (${unitLabel})`, `Temperatura (${unitLabel})`, `Temperatura (${unitLabel})`, `Température (${unitLabel})`, `Temperatur (${unitLabel})`, `Temperatura (${unitLabel})`), 'number', defTemp, {
    step: '0.1',
    min: tempUseF() ? '91.4' : '33',
    max: tempUseF() ? '109.4' : '43',
    inputmode: 'decimal',
  });

  const liveBadge = label(panel, 'small center temp-live-badge', '');
  const updateLiveBadge = function () {
    const c = tempFromInput(tempIn.value);

    if (c === null) {
      liveBadge.textContent = '';
      liveBadge.className = 'small center temp-live-badge';
    } else if (tempIsFever(c)) {
      liveBadge.textContent = T(`⚠ Fever (≥ ${tempFormat(TEMP_FEVER_C)})`, `⚠ Febre (≥ ${tempFormat(TEMP_FEVER_C)})`, `⚠ Fiebre (≥ ${tempFormat(TEMP_FEVER_C)})`, `⚠ Fièvre (≥ ${tempFormat(TEMP_FEVER_C)})`, `⚠ Fieber (≥ ${tempFormat(TEMP_FEVER_C)})`, `⚠ Febbre (≥ ${tempFormat(TEMP_FEVER_C)})`);
      liveBadge.className = 'small center temp-live-badge is-fever';
    } else if (tempIsSubfebrile(c)) {
      liveBadge.textContent = T(`Slightly elevated (${tempFormat(TEMP_SUBFEBRILE_C)}–${tempFormat(37.9)})`, `Ligeiramente elevada (${tempFormat(TEMP_SUBFEBRILE_C)}–${tempFormat(37.9)})`, `Ligeramente elevada (${tempFormat(TEMP_SUBFEBRILE_C)}–${tempFormat(37.9)})`, `Légèrement élevée (${tempFormat(TEMP_SUBFEBRILE_C)}–${tempFormat(37.9)})`, `Leicht erhöht (${tempFormat(TEMP_SUBFEBRILE_C)}–${tempFormat(37.9)})`, `Leggermente alta (${tempFormat(TEMP_SUBFEBRILE_C)}–${tempFormat(37.9)})`);
      liveBadge.className = 'small center temp-live-badge is-sub';
    } else {
      liveBadge.textContent = T('Normal temperature ✓', 'Temperatura normal ✓', 'Temperatura normal ✓', 'Température normale ✓', 'Normale Temperatur ✓', 'Temperatura normale ✓');
      liveBadge.className = 'small center temp-live-badge is-ok';
    }
  };

  tempIn.addEventListener('input', updateLiveBadge);
  updateLiveBadge();

  let method = editing && existing.method ? existing.method : 'axillary';

  label(panel, 'small muted', T('Measurement site', 'Local da medição', 'Zona de medición', 'Zone de mesure', 'Messort', 'Sede misura'));
  const methodWrap = add(panel, el('div', 'chip-pick-row'));
  const methodBtns = {};
  const paintMethods = function () {
    for (const m of TEMP_METHODS) {
      methodBtns[m.id].classList.toggle('primary', m.id === method);
      methodBtns[m.id].classList.toggle('soft', m.id !== method);
    }
  };

  for (const m of TEMP_METHODS) {
    methodBtns[m.id] = button(methodWrap, 'soft small-chip-btn', m.name[langCurrent()], function () {
      clickSound();
      method = m.id;
      paintMethods();
    });
  }
  paintMethods();

  const noteIn = inputField(panel, T('Notes (optional)', 'Notas (opcional)', 'Notas (opcional)', 'Notes (facultatif)', 'Notizen (optional)', 'Note (facoltativo)'), 'text', editing ? (existing.note || '') : '', { maxLength: 140 });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('temp', existing.id);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T('Save', 'Guardar', 'Guardar', 'Valider', 'Speichern', 'Salva'), function () {
    const start = parseLocalDateTime(dateIn.value, timeIn.value);

    if (start === null) {
      error.textContent = T('Choose a date and a time.', 'Escolhe a data e a hora.', 'Elige la fecha y la hora.', 'Choisissez la date et l\'heure.', 'Wähle Datum und Uhrzeit.', 'Scegli data e ora.');
      return;
    }
    if (start > clockNow()) {
      error.textContent = T('The time cannot be in the future.', 'A hora não pode ser no futuro.', 'La hora no puede estar en el futuro.', 'L\'heure ne peut pas être dans le futur.', 'Die Uhrzeit darf nicht in der Zukunft liegen.', 'L\'ora non può essere nel futuro.');
      return;
    }
    const tempC = tempFromInput(tempIn.value);

    if (tempC === null) {
      error.textContent = T('Enter a valid temperature.', 'Insere uma temperatura válida.', 'Introduce una temperatura válida.', 'Saisissez une température valide.', 'Gib eine gültige Temperatur ein.', 'Inserisci una temperatura valida.');
      return;
    }
    const rec = editing ? Object.assign({}, existing) : { id: newId() };

    rec.start = start;
    rec.tempC = tempC;
    rec.method = method;
    rec.note = noteIn.value.trim();
    moreSave('temp', rec);
    alertClose();
    if (tempIsFever(tempC)) {
      toast(T(`Fever alert: ${tempFormat(tempC)}`, `Alerta de febre: ${tempFormat(tempC)}`, `Alerta de fiebre: ${tempFormat(tempC)}`, `Alerte fièvre : ${tempFormat(tempC)}`, `Fieberhinweis: ${tempFormat(tempC)}`, `Avviso febbre: ${tempFormat(tempC)}`));
    } else {
      happySound();
      toast(T(`Temperature saved · ${tempFormat(tempC)}`, `Temperatura guardada · ${tempFormat(tempC)}`, `Temperatura guardada · ${tempFormat(tempC)}`, `Température enregistrée · ${tempFormat(tempC)}`, `Temperatur gespeichert · ${tempFormat(tempC)}`, `Temperatura salvata · ${tempFormat(tempC)}`));
    }
    refresh();
  });
}

// ---------------------------------------------------------------- Medications

const MED_PRESETS = [
  { id: 'paracetamol', dose: '2.5 ml', intervalH: 6, name: ['Paracetamol', 'Paracetamol / Ben-u-ron', 'Paracetamol', 'Paracétamol', 'Paracetamol', 'Paracetamolo'] },
  { id: 'ibuprofen', dose: '2.5 ml', intervalH: 8, name: ['Ibuprofen', 'Ibuprofeno / Brufen', 'Ibuprofeno', 'Ibuprofène', 'Ibuprofen', 'Ibuprofene'] },
  { id: 'probiotics', dose: '5 drops', intervalH: 24, name: ['Probiotics', 'Probióticos', 'Probióticos', 'Probiotiques', 'Probiotika', 'Probiotici'] },
  { id: 'colic', dose: '15 drops', intervalH: 6, name: ['Colic drops', 'Gotas cólicas', 'Gotas cólicos', 'Gouttes coliques', 'Koliktropfen', 'Gocce coliche'] },
  { id: 'iron', dose: '1 ml', intervalH: 24, name: ['Iron drops', 'Ferro', 'Hierro', 'Fer', 'Eisen', 'Ferro'] },
  { id: 'saline', dose: '2 ml', intervalH: 4, name: ['Saline spray', 'Soro fisiológico', 'Suero fisiológico', 'Sérum physio', 'Kochsalzlösung', 'Soluzione salina'] },
];

const MED_INTERVALS = [0, 4, 6, 8, 12, 24];

function medsNextDue(record) {
  if (!record || !record.intervalH || Number(record.intervalH) <= 0) {
    return 0;
  }
  return record.start + Number(record.intervalH) * 3600;
}

function medsActiveCountdowns() {
  const byName = new Map();
  const list = moreList('meds');

  for (const rec of list) {
    if (!rec || !rec.name) {
      continue;
    }
    const key = rec.name.trim().toLowerCase();

    if (!byName.has(key) || rec.start > byName.get(key).start) {
      byName.set(key, rec);
    }
  }
  const now = clockNow();
  const out = [];

  for (const rec of byName.values()) {
    const due = medsNextDue(rec);

    if (due > 0 && now - rec.start < 48 * 3600) {
      out.push({ record: rec, due: due, remaining: due - now });
    }
  }
  return out.sort(function (a, b) {
    return a.remaining - b.remaining;
  });
}

function medsEditor(existing, preset) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing ? existing.start : now;
  const today = localDateInputValue(now);

  label(panel, 'title center', editing
    ? T('Edit medication', 'Editar medicamento', 'Editar medicamento', 'Modifier médicament', 'Medikament bearbeiten', 'Modifica farmaco')
    : T('Add medication', 'Adicionar medicamento', 'Añadir medicamento', 'Ajouter médicament', 'Medikament eintragen', 'Aggiungi farmaco'));

  const grid = add(panel, el('div', 'field-grid'));
  const dateIn = inputField(grid, T('Date', 'Data', 'Fecha', 'Date', 'Datum', 'Data'), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const timeIn = inputField(grid, T('Time', 'Hora', 'Hora', 'Heure', 'Uhrzeit', 'Ora'), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });

  let intervalH = editing ? Number(existing.intervalH || 0) : (preset ? Number(preset.intervalH || 0) : 6);
  const nameIn = inputField(panel, T('Medication name', 'Medicamento', 'Medicamento', 'Médicament', 'Medikament', 'Farmaco'), 'text', editing ? (existing.name || '') : (preset ? (preset.nameText || preset.name[langCurrent()]) : ''), { maxLength: 60 });
  const doseIn = inputField(panel, T('Dose (e.g. 2.5 ml, 5 drops)', 'Dose (ex.: 2,5 ml, 5 gotas)', 'Dosis (ej.: 2,5 ml, 5 gotas)', 'Dose (ex. 2,5 ml, 5 gouttes)', 'Dosis (z. B. 2,5 ml)', 'Dose (es. 2,5 ml, 5 gocce)'), 'text', editing ? (existing.dose || '') : (preset ? (preset.dose || '') : ''), { maxLength: 40 });

  const intervalWrap = add(panel, el('div', 'chip-pick-row'));
  const intBtns = {};
  const paintIntervals = function () {
    for (const h of MED_INTERVALS) {
      intBtns[h].classList.toggle('primary', h === intervalH);
      intBtns[h].classList.toggle('soft', h !== intervalH);
    }
  };

  if (!editing) {
    label(panel, 'small muted', T('Quick fill', 'Preenchimento rápido', 'Relleno rápido', 'Saisie rapide', 'Schnellwahl', 'Scelta rapida'));
    const presetsWrap = add(panel, el('div', 'chip-pick-row'));

    for (const p of MED_PRESETS) {
      button(presetsWrap, 'soft small-chip-btn', p.name[langCurrent()], function () {
        clickSound();
        nameIn.value = p.name[langCurrent()];
        doseIn.value = p.dose;
        intervalH = p.intervalH;
        paintIntervals();
      });
    }
  }

  label(panel, 'small muted', T('Minimum interval between doses', 'Intervalo mínimo entre tomas', 'Intervalo mínimo entre tomas', 'Intervalle minimal entre prises', 'Mindestabstand zwischen Gaben', 'Intervallo minimo tra dosi'));
  panel.appendChild(intervalWrap);
  for (const h of MED_INTERVALS) {
    const lbl = h === 0 ? T('None', 'Nenhum', 'Ninguno', 'Aucun', 'Keiner', 'Nessuno') : `${h}h`;

    intBtns[h] = button(intervalWrap, 'soft small-chip-btn', lbl, function () {
      clickSound();
      intervalH = h;
      paintIntervals();
    });
  }
  paintIntervals();

  const noteIn = inputField(panel, T('Notes (optional)', 'Notas (opcional)', 'Notas (opcional)', 'Notes (facultatif)', 'Notizen (optional)', 'Note (facoltativo)'), 'text', editing ? (existing.note || '') : '', { maxLength: 140 });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('meds', existing.id);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T('Save', 'Guardar', 'Guardar', 'Valider', 'Speichern', 'Salva'), function () {
    const start = parseLocalDateTime(dateIn.value, timeIn.value);
    const name = nameIn.value.trim();

    if (!name) {
      error.textContent = T('Enter a medication name.', 'Indica o nome do medicamento.', 'Indica el nombre del medicamento.', 'Indiquez le nom du médicament.', 'Gib den Namen des Medikaments ein.', 'Inserisci il nome del farmaco.');
      return;
    }
    if (start === null) {
      error.textContent = T('Choose a date and a time.', 'Escolhe a data e a hora.', 'Elige la fecha y la hora.', 'Choisissez la date et l\'heure.', 'Wähle Datum und Uhrzeit.', 'Scegli data e ora.');
      return;
    }
    if (start > clockNow()) {
      error.textContent = T('The time cannot be in the future.', 'A hora não pode ser no futuro.', 'La hora no puede estar en el futuro.', 'L\'heure ne peut pas être dans le futur.', 'Die Uhrzeit darf nicht in der Zukunft liegen.', 'L\'ora non può essere nel futuro.');
      return;
    }
    const rec = editing ? Object.assign({}, existing) : { id: newId() };

    rec.start = start;
    rec.name = name;
    rec.dose = doseIn.value.trim();
    rec.intervalH = intervalH;
    rec.note = noteIn.value.trim();
    moreSave('meds', rec);
    alertClose();
    happySound();
    toast(T(`Saved: ${name}`, `Guardado: ${name}`, `Guardado: ${name}`, `Enregistré : ${name}`, `Gespeichert: ${name}`, `Salvato: ${name}`));
    refresh();
  });
}

function healthTempChart(parent, list) {
  const recent = list.slice(0, 14).reverse();

  if (recent.length === 0) {
    return;
  }
  const width = 320;
  const height = 148;
  const left = 36;
  const rightPad = 12;
  const topPad = 16;
  const bottomPad = 24;
  const plotW = width - left - rightPad;
  const plotH = height - topPad - bottomPad;
  const vals = recent.map(function (r) {
    return Number(r.tempC) || 36.8;
  });
  const minC = Math.min(35.8, Math.floor((Math.min(...vals) - 0.3) * 2) / 2);
  const maxC = Math.max(38.6, Math.ceil((Math.max(...vals) + 0.3) * 2) / 2);
  const span = Math.max(1, maxC - minC);
  const xAt = function (i) {
    return recent.length === 1 ? left + plotW / 2 : left + (i / (recent.length - 1)) * plotW;
  };
  const yAt = function (c) {
    return topPad + plotH - ((c - minC) / span) * plotH;
  };

  let svg = `<svg class="stat-chart temp-chart" viewBox="0 0 ${width} ${height}" aria-hidden="true">`;
  const gridSteps = [minC, (minC + maxC) / 2, maxC];

  for (const g of gridSteps) {
    const yy = yAt(g);

    svg += `<line class="grid" x1="${left}" x2="${width - rightPad}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}"/>`;
    svg += `<text x="${left - 4}" y="${(yy + 3).toFixed(1)}" text-anchor="end">${tempToDisplayValue(g).toFixed(1)}°</text>`;
  }
  if (TEMP_FEVER_C >= minC && TEMP_FEVER_C <= maxC) {
    const fy = yAt(TEMP_FEVER_C);

    svg += `<line x1="${left}" x2="${width - rightPad}" y1="${fy.toFixed(1)}" y2="${fy.toFixed(1)}" stroke="#e05252" stroke-width="1.3" stroke-dasharray="4 3"/>`;
    svg += `<text x="${width - rightPad}" y="${(fy - 4).toFixed(1)}" text-anchor="end" fill="#e05252">${tempFormat(TEMP_FEVER_C)}</text>`;
  }
  if (recent.length > 1) {
    const pts = recent.map(function (r, i) {
      return `${xAt(i).toFixed(1)},${yAt(r.tempC).toFixed(1)}`;
    }).join(' ');

    svg += `<polyline fill="none" stroke="var(--primary)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/>`;
  }
  recent.forEach(function (r, i) {
    const cx = xAt(i);
    const cy = yAt(r.tempC);
    const col = tempIsFever(r.tempC) ? '#e05252' : (tempIsSubfebrile(r.tempC) ? '#e8962e' : 'var(--primary)');

    svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.2" fill="${col}" stroke="var(--card)" stroke-width="1.4"/>`;
    svg += `<circle class="chart-hit" data-idx="${i}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="12" fill="transparent"/>`;
  });
  svg += `<text x="${left}" y="${height - 5}" text-anchor="start">${shortDate(recent[0].start)}</text>`;
  if (recent.length > 1) {
    svg += `<text x="${width - rightPad}" y="${height - 5}" text-anchor="end">${shortDate(recent[recent.length - 1].start)}</text>`;
  }
  svg += '</svg>';

  const wrap = add(parent, el('div', 'chart-wrap'));

  wrap.insertAdjacentHTML('beforeend', svg);
  wrap.querySelectorAll('.chart-hit').forEach(function (hit) {
    hit.addEventListener('click', function (ev) {
      ev.stopPropagation();
      const i = Number(hit.getAttribute('data-idx'));
      const r = recent[i];
      const text = `${formatWhen(r.start)} · ${tempFormat(r.tempC)}${tempIsFever(r.tempC) ? ' ⚠' : ''}`;

      chartTipShow(wrap, i, (xAt(i) / width) * 100, Math.max(16, (yAt(r.tempC) / height) * 100 - 6), text);
    });
  });
}

function healthShow(root) {
  const temps = moreList('temp');
  const meds = moreList('meds');
  const latest = temps[0] || null;
  const recentFever = latest && tempIsFever(latest.tempC) && clockNow() - latest.start <= 24 * 3600;

  if (recentFever) {
    const alertCard = card(root, 'page-card fever-banner', 0);

    add(alertCard, el('div', 'body', T(
      `⚠ Fever alert: ${tempFormat(latest.tempC)}`,
      `⚠ Alerta de febre: ${tempFormat(latest.tempC)}`,
      `⚠ Alerta de fiebre: ${tempFormat(latest.tempC)}`,
      `⚠ Alerte fièvre : ${tempFormat(latest.tempC)}`,
      `⚠ Fieberhinweis: ${tempFormat(latest.tempC)}`,
      `⚠ Avviso febbre: ${tempFormat(latest.tempC)}`
    )));
    label(alertCard, 'small', `${formatWhen(latest.start)} · ${tempMethodName(latest.method)} — ${T('Monitor closely and consult your doctor if needed.', 'Vigiar de perto e contactar o pediatra se necessário.', 'Vigilar de cerca y consultar al pediatra si es necesario.', 'Surveiller et consulter le pédiatre si besoin.', 'Gut beobachten und bei Bedarf den Arzt fragen.', 'Controllare e consultare il pediatra se necessario.')}`);
  }

  // Quick-add row
  const actions = add(root, el('div', 'log-add-row'));

  add(logRow(actions, 'add', function () {
    clickSound();
    tempEditor(null);
  }), el('span', 'small', T('+ Temperature', '+ Temperatura', '+ Temperatura', '+ Température', '+ Temperatur', '+ Temperatura')));
  add(logRow(actions, 'add', function () {
    clickSound();
    medsEditor(null, null);
  }), el('span', 'small', T('+ Medication', '+ Medicamento', '+ Medicamento', '+ Médicament', '+ Medikament', '+ Farmaco')));

  // Active medication countdowns
  const countdowns = medsActiveCountdowns();

  if (countdowns.length > 0) {
    const cdCard = card(root, 'page-card', 20);

    label(cdCard, 'small muted', T('Next dose countdown', 'Próxima toma (contagem)', 'Próxima toma (cuenta atrás)', 'Prochaine prise', 'Nächste Gabe', 'Prossima dose'));
    for (const item of countdowns) {
      const r = item.record;
      const row = add(cdCard, el('div', 'med-cd-row'));
      const left = add(row, el('div', 'med-cd-main'));

      add(left, el('span', 'body', r.name));
      label(left, 'small muted', `${r.dose ? r.dose + ' · ' : ''}${T('last', 'última', 'última', 'dernière', 'letzte', 'ultima')} ${timeOf(r.start)} (${r.intervalH}h)`);
      const badge = add(row, el('span', 'med-cd-badge ' + (item.remaining > 0 ? 'wait' : 'ready')));

      badge.textContent = item.remaining > 0
        ? T(`in ${clockFormatDuration(item.remaining)}`, `em ${clockFormatDuration(item.remaining)}`, `en ${clockFormatDuration(item.remaining)}`, `dans ${clockFormatDuration(item.remaining)}`, `in ${clockFormatDuration(item.remaining)}`, `tra ${clockFormatDuration(item.remaining)}`)
        : T('Ready now', 'Pode dar', 'Puede darse', 'Possible', 'Möglich', 'Possibile');
      button(row, 'soft small-chip-btn', T('+ Dose', '+ Toma', '+ Toma', '+ Prise', '+ Gabe', '+ Dose'), function () {
        clickSound();
        medsEditor(null, { nameText: r.name, dose: r.dose || '', intervalH: r.intervalH || 0 });
      });
    }
  }

  // Temperature chart & list
  const tempCard = card(root, 'page-card', 40);
  const tHead = add(tempCard, el('div', 'medal-cat-head'));

  label(tHead, 'body', T('Temperature', 'Temperatura', 'Temperatura', 'Température', 'Temperatur', 'Temperatura'));
  button(tHead, 'soft small-chip-btn', tempUseF() ? '°F' : '°C', function () {
    clickSound();
    config.temp_unit = tempUseF() ? 0 : 1;
    storeSaveConfig();
    refresh();
  });
  if (temps.length > 0) {
    healthTempChart(tempCard, temps);
    const tList = add(tempCard, el('div', 'log-list compact-list'));

    for (const r of temps.slice(0, 20)) {
      const fever = tempIsFever(r.tempC);
      const row = logRow(tList, fever ? 'temp-row fever' : 'temp-row', function () {
        clickSound();
        tempEditor(r);
      });

      add(row, el('span', '', formatWhen(r.start)));
      add(row, el('span', 'muted small', tempMethodName(r.method) + (r.note ? ` · ${r.note}` : '')));
      add(row, el('span', 'total' + (fever ? ' is-fever-text' : ''), `${tempFormat(r.tempC)}${fever ? ' ⚠' : ''}`));
    }
  } else {
    emptyState(tempCard, T('No temperature readings yet', 'Ainda sem temperaturas registadas', 'Aún no hay temperaturas', 'Aucune température enregistrée', 'Noch keine Messungen', 'Nessuna temperatura registrata'));
  }

  // Medications list
  const medCard = card(root, 'page-card', 60);

  label(medCard, 'body', T('Medications & drops', 'Medicamentos e gotas', 'Medicamentos y gotas', 'Médicaments et gouttes', 'Medikamente & Tropfen', 'Farmaci e gocce'));
  if (meds.length > 0) {
    const mList = add(medCard, el('div', 'log-list compact-list'));

    for (const r of meds.slice(0, 30)) {
      const row = logRow(mList, 'med-row', function () {
        clickSound();
        medsEditor(r, null);
      });

      add(row, el('span', '', formatWhen(r.start)));
      add(row, el('span', 'med-row-info', `${r.name}${r.dose ? ' · ' + r.dose : ''}${r.note ? ' — ' + r.note : ''}`));
      add(row, el('span', 'total small muted', r.intervalH > 0 ? `${r.intervalH}h` : '—'));
    }
  } else {
    emptyState(medCard, T('No medications logged yet', 'Ainda sem medicamentos registados', 'Aún no hay medicamentos', 'Aucun médicament enregistré', 'Noch keine Medikamente', 'Nessun farmaco registrato'));
  }
}

pageRegister('health', {
  icon: 'art_health',
  title: function () {
    return T('Temperature & meds', 'Temperatura e meds', 'Temperatura y meds', 'Température et meds', 'Fieber & Medikamente', 'Temperatura e farmaci');
  },
  note: function () {
    const latest = moreList('temp')[0];
    const active = medsActiveCountdowns().length;

    if (latest && tempIsFever(latest.tempC) && clockNow() - latest.start <= 24 * 3600) {
      return T(`⚠ Fever: ${tempFormat(latest.tempC)}`, `⚠ Febre: ${tempFormat(latest.tempC)}`, `⚠ Fiebre: ${tempFormat(latest.tempC)}`, `⚠ Fièvre : ${tempFormat(latest.tempC)}`, `⚠ Fieber: ${tempFormat(latest.tempC)}`, `⚠ Febbre: ${tempFormat(latest.tempC)}`);
    }
    if (active > 0) {
      return T(`${active} active countdown${active === 1 ? '' : 's'}`, `${active} toma${active === 1 ? '' : 's'} ativa${active === 1 ? '' : 's'}`, `${active} toma${active === 1 ? '' : 's'} activa${active === 1 ? '' : 's'}`, `${active} suivi${active === 1 ? '' : 's'} actif${active === 1 ? '' : 's'}`, `${active} aktiv`, `${active} attiv${active === 1 ? 'a' : 'e'}`);
    }
    return T('Fever chart & dose timers', 'Febre e intervalos de tomas', 'Fiebre y temporizadores', 'Fièvre et intervalles', 'Fieberkurve & Abstände', 'Febbre e intervalli');
  },
  show: healthShow,
});

// ---------------------------------------------------------------- Solids & Allergens

const SOLID_CATEGORIES = [
  { id: 'fruit', name: ['Fruit', 'Fruta', 'Fruta', 'Fruit', 'Obst', 'Frutta'] },
  { id: 'veg', name: ['Vegetables', 'Legumes', 'Verduras', 'Légumes', 'Gemüse', 'Verdure'] },
  { id: 'cereal', name: ['Cereal / grains', 'Cereal / papa', 'Cereal / papilla', 'Céréales', 'Getreide / Brei', 'Cereali / pappa'] },
  { id: 'protein', name: ['Protein', 'Proteína', 'Proteína', 'Protéine', 'Protein', 'Proteina'] },
  { id: 'dairy', name: ['Dairy', 'Lacticínio', 'Lácteo', 'Produit laitier', 'Milchprodukt', 'Latticini'] },
  { id: 'other', name: ['Other', 'Outro', 'Otro', 'Autre', 'Sonstiges', 'Altro'] },
];

const SOLID_STYLES = [
  { id: 'puree', name: ['Purée', 'Puré', 'Puré', 'Purée', 'Brei', 'Purea'] },
  { id: 'soup', name: ['Soup', 'Sopa', 'Sopa', 'Soupe', 'Suppe', 'Zuppa'] },
  { id: 'porridge', name: ['Porridge', 'Papa', 'Papilla', 'Bouillie', 'Getreidebrei', 'Pappa'] },
  { id: 'blw', name: ['BLW', 'BLW', 'BLW', 'DME / BLW', 'BLW', 'Autosvezz.'] },
  { id: 'finger', name: ['Finger food', 'Pedaços', 'Trozos', 'Morceaux', 'Fingerfood', 'Pezzetti'] },
];

const SOLID_REACTIONS = [
  { id: 'loved', icon: '😋', name: ['Loved', 'Gostou', 'Le encantó', 'Adoré', 'Gemocht', 'Piaciuto'] },
  { id: 'ok', icon: '😐', name: ['Neutral', 'Normal', 'Normal', 'Neutre', 'Neutral', 'Neutro'] },
  { id: 'refused', icon: '😣', name: ['Refused', 'Recusou', 'Rechazó', 'Refusé', 'Abgelehnt', 'Rifiutato'] },
];

const SOLID_ALLERGENS = [
  { id: 'egg', name: ['Egg', 'Ovo', 'Huevo', 'Œuf', 'Ei', 'Uovo'] },
  { id: 'peanut', name: ['Peanut', 'Amendoim', 'Cacahuete', 'Arachide', 'Erdnuss', 'Arachide'] },
  { id: 'milk', name: ['Milk', 'Leite', 'Leche', 'Lait', 'Milch', 'Latte'] },
  { id: 'fish', name: ['Fish', 'Peixe', 'Pescado', 'Poisson', 'Fisch', 'Pesce'] },
  { id: 'gluten', name: ['Gluten', 'Glúten', 'Gluten', 'Gluten', 'Gluten', 'Glutine'] },
  { id: 'soy', name: ['Soy', 'Soja', 'Soja', 'Soja', 'Soja', 'Soia'] },
  { id: 'nut', name: ['Tree nuts', 'Frutos secos', 'Frutos secos', 'Fruits à coque', 'Nüsse', 'Frutta secca'] },
  { id: 'sesame', name: ['Sesame', 'Sésamo', 'Sésamo', 'Sésame', 'Sesam', 'Sesamo'] },
  { id: 'shellfish', name: ['Shellfish', 'Marisco', 'Marisco', 'Crustacés', 'Schalentiere', 'Crostacei'] },
];

const SOLID_QUICK_FOODS = [
  ['Banana', 'Banana', 'Plátano', 'Banane', 'Banane', 'Banana'],
  ['Apple', 'Maçã', 'Manzana', 'Pomme', 'Apfel', 'Mela'],
  ['Pear', 'Pera', 'Pera', 'Poire', 'Birne', 'Pera'],
  ['Carrot', 'Cenoura', 'Zanahoria', 'Carotte', 'Karotte', 'Carota'],
  ['Pumpkin', 'Abóbora', 'Calabaza', 'Potiron', 'Kürbis', 'Zucca'],
  ['Sweet potato', 'Batata-doce', 'Boniato', 'Patate douce', 'Süßkartoffel', 'Patata dolce'],
  ['Avocado', 'Abacate', 'Aguacate', 'Avocat', 'Avocado', 'Avocado'],
  ['Egg', 'Ovo', 'Huevo', 'Œuf', 'Ei', 'Uovo'],
];

function solidCategoryName(id) {
  return (SOLID_CATEGORIES.find(function (c) { return c.id === id; }) || SOLID_CATEGORIES[5]).name[langCurrent()];
}

function solidStyleName(id) {
  return (SOLID_STYLES.find(function (s) { return s.id === id; }) || SOLID_STYLES[0]).name[langCurrent()];
}

function solidReactionObj(id) {
  return SOLID_REACTIONS.find(function (r) { return r.id === id; }) || SOLID_REACTIONS[1];
}

function solidAllergenName(id) {
  const found = SOLID_ALLERGENS.find(function (a) { return a.id === id; });

  return found ? found.name[langCurrent()] : id;
}

function solidsEditor(existing) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing ? existing.start : now;
  const today = localDateInputValue(now);

  label(panel, 'title center', editing
    ? T('Edit solid food', 'Editar alimento', 'Editar alimento', 'Modifier aliment', 'Essen bearbeiten', 'Modifica alimento')
    : T('Add solid food', 'Adicionar alimento', 'Añadir alimento', 'Ajouter aliment', 'Beikost eintragen', 'Aggiungi alimento'));

  const grid = add(panel, el('div', 'field-grid'));
  const dateIn = inputField(grid, T('Date', 'Data', 'Fecha', 'Date', 'Datum', 'Data'), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const timeIn = inputField(grid, T('Time', 'Hora', 'Hora', 'Heure', 'Uhrzeit', 'Ora'), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });

  const foodIn = inputField(panel, T('Food name', 'Alimento', 'Alimento', 'Aliment', 'Lebensmittel', 'Alimento'), 'text', editing ? (existing.food || '') : '', { maxLength: 60 });

  if (!editing) {
    const quickWrap = add(panel, el('div', 'chip-pick-row'));

    for (const q of SOLID_QUICK_FOODS) {
      button(quickWrap, 'soft small-chip-btn', q[langCurrent()], function () {
        clickSound();
        foodIn.value = q[langCurrent()];
      });
    }
  }

  let category = editing && existing.category ? existing.category : 'fruit';
  let style = editing && existing.style ? existing.style : 'puree';
  let reaction = editing && existing.reaction ? existing.reaction : 'loved';
  const allergens = new Set(editing && Array.isArray(existing.allergens) ? existing.allergens : []);

  label(panel, 'small muted', T('Category', 'Categoria', 'Categoría', 'Catégorie', 'Kategorie', 'Categoria'));
  const catWrap = add(panel, el('div', 'chip-pick-row'));
  const catBtns = {};
  const paintCats = function () {
    for (const c of SOLID_CATEGORIES) {
      catBtns[c.id].classList.toggle('primary', c.id === category);
      catBtns[c.id].classList.toggle('soft', c.id !== category);
    }
  };

  for (const c of SOLID_CATEGORIES) {
    catBtns[c.id] = button(catWrap, 'soft small-chip-btn', c.name[langCurrent()], function () {
      clickSound();
      category = c.id;
      paintCats();
    });
  }
  paintCats();

  label(panel, 'small muted', T('Format', 'Formato', 'Formato', 'Format', 'Form', 'Formato'));
  const styleWrap = add(panel, el('div', 'chip-pick-row'));
  const styleBtns = {};
  const paintStyles = function () {
    for (const s of SOLID_STYLES) {
      styleBtns[s.id].classList.toggle('primary', s.id === style);
      styleBtns[s.id].classList.toggle('soft', s.id !== style);
    }
  };

  for (const s of SOLID_STYLES) {
    styleBtns[s.id] = button(styleWrap, 'soft small-chip-btn', s.name[langCurrent()], function () {
      clickSound();
      style = s.id;
      paintStyles();
    });
  }
  paintStyles();

  label(panel, 'small muted', T('Reaction', 'Reação', 'Reacción', 'Réaction', 'Reaktion', 'Reazione'));
  const reactWrap = add(panel, el('div', 'chip-pick-row'));
  const reactBtns = {};
  const paintReact = function () {
    for (const r of SOLID_REACTIONS) {
      reactBtns[r.id].classList.toggle('primary', r.id === reaction);
      reactBtns[r.id].classList.toggle('soft', r.id !== reaction);
    }
  };

  for (const r of SOLID_REACTIONS) {
    reactBtns[r.id] = button(reactWrap, 'soft small-chip-btn', `${r.icon} ${r.name[langCurrent()]}`, function () {
      clickSound();
      reaction = r.id;
      paintReact();
    });
  }
  paintReact();

  label(panel, 'small muted', T('Allergens', 'Alergénios', 'Alérgenos', 'Allergènes', 'Allergene', 'Allergeni'));
  const algWrap = add(panel, el('div', 'chip-pick-row'));
  const algBtns = {};
  const paintAlg = function () {
    for (const a of SOLID_ALLERGENS) {
      const on = allergens.has(a.id);

      algBtns[a.id].classList.toggle('accent', on);
      algBtns[a.id].classList.toggle('soft', !on);
    }
  };

  for (const a of SOLID_ALLERGENS) {
    algBtns[a.id] = button(algWrap, 'soft small-chip-btn', a.name[langCurrent()], function () {
      clickSound();
      if (allergens.has(a.id)) {
        allergens.delete(a.id);
      } else {
        allergens.add(a.id);
      }
      paintAlg();
    });
  }
  paintAlg();

  const warnRow = add(panel, el('label', 'check-row small'));
  const warnChk = add(warnRow, el('input', ''));

  warnChk.type = 'checkbox';
  warnChk.checked = Boolean(editing && existing.allergyWarn);
  add(warnRow, el('span', '', T('Possible allergic reaction', 'Possível reação alérgica', 'Posible reacción alérgica', 'Réaction allergique possible', 'Mögliche allergische Reaktion', 'Possibile reazione allergica')));

  const allergyNoteIn = inputField(panel, T('Reaction / allergy notes (optional)', 'Notas de alergia (opcional)', 'Notas de alergia (opcional)', 'Notes d\'allergie (facultatif)', 'Allergienotizen (optional)', 'Note allergia (facoltativo)'), 'text', editing ? (existing.allergyNote || '') : '', { maxLength: 140 });
  const noteIn = inputField(panel, T('Notes (optional)', 'Notas (opcional)', 'Notas (opcional)', 'Notes (facultatif)', 'Notizen (optional)', 'Note (facoltativo)'), 'text', editing ? (existing.note || '') : '', { maxLength: 140 });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('solids', existing.id);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T('Save', 'Guardar', 'Guardar', 'Valider', 'Speichern', 'Salva'), function () {
    const start = parseLocalDateTime(dateIn.value, timeIn.value);
    const food = foodIn.value.trim();

    if (!food) {
      error.textContent = T('Enter a food name.', 'Indica o nome do alimento.', 'Indica el nombre del alimento.', 'Indiquez un aliment.', 'Gib ein Lebensmittel ein.', 'Inserisci un alimento.');
      return;
    }
    if (start === null) {
      error.textContent = T('Choose a date and a time.', 'Escolhe a data e a hora.', 'Elige la fecha y la hora.', 'Choisissez la date et l\'heure.', 'Wähle Datum und Uhrzeit.', 'Scegli data e ora.');
      return;
    }
    if (start > clockNow()) {
      error.textContent = T('The time cannot be in the future.', 'A hora não pode ser no futuro.', 'La hora no puede estar en el futuro.', 'L\'heure ne peut pas être dans le futur.', 'Die Uhrzeit darf nicht in der Zukunft liegen.', 'L\'ora non può essere nel futuro.');
      return;
    }
    const rec = editing ? Object.assign({}, existing) : { id: newId() };

    rec.start = start;
    rec.food = food;
    rec.category = category;
    rec.style = style;
    rec.reaction = reaction;
    rec.allergens = Array.from(allergens);
    rec.allergyWarn = warnChk.checked ? 1 : 0;
    rec.allergyNote = allergyNoteIn.value.trim();
    rec.note = noteIn.value.trim();
    moreSave('solids', rec);
    alertClose();
    happySound();
    toast(T(`Saved: ${food}`, `Guardado: ${food}`, `Guardado: ${food}`, `Enregistré : ${food}`, `Gespeichert: ${food}`, `Salvato: ${food}`));
    refresh();
  });
}

function solidsShow(root) {
  const list = moreList('solids');
  const uniqueFoods = new Set();
  const introduced = new Set();
  const warnedAllergens = new Set();
  const rxCount = { loved: 0, ok: 0, refused: 0 };

  for (const r of list) {
    if (r.food) {
      uniqueFoods.add(r.food.trim().toLowerCase());
    }
    rxCount[r.reaction || 'ok'] = (rxCount[r.reaction || 'ok'] || 0) + 1;
    for (const a of (Array.isArray(r.allergens) ? r.allergens : [])) {
      introduced.add(a);
      if (r.allergyWarn) {
        warnedAllergens.add(a);
      }
    }
  }

  const summary = card(root, 'page-card', 0);
  const grid = add(summary, el('div', 'stat-grid'));

  statBox(grid, T('Foods tried', 'Alimentos provados', 'Alimentos probados', 'Aliments goûtés', 'Lebensmittel', 'Alimenti provati'), String(uniqueFoods.size));
  statBox(grid, T('Allergens', 'Alergénios', 'Alérgenos', 'Allergènes', 'Allergene', 'Allergeni'), `${introduced.size} / ${SOLID_ALLERGENS.length}`);

  label(summary, 'small muted', T(
    `😋 ${rxCount.loved} loved · 😐 ${rxCount.ok} neutral · 😣 ${rxCount.refused} refused`,
    `😋 ${rxCount.loved} gostou · 😐 ${rxCount.ok} normal · 😣 ${rxCount.refused} recusou`,
    `😋 ${rxCount.loved} encantó · 😐 ${rxCount.ok} normal · 😣 ${rxCount.refused} rechazó`,
    `😋 ${rxCount.loved} adoré · 😐 ${rxCount.ok} neutre · 😣 ${rxCount.refused} refusé`,
    `😋 ${rxCount.loved} gemocht · 😐 ${rxCount.ok} neutral · 😣 ${rxCount.refused} abgelehnt`,
    `😋 ${rxCount.loved} piaciuto · 😐 ${rxCount.ok} neutro · 😣 ${rxCount.refused} rifiutato`
  ));

  const algStrip = add(summary, el('div', 'allergen-grid'));

  for (const a of SOLID_ALLERGENS) {
    const warn = warnedAllergens.has(a.id);
    const done = introduced.has(a.id);
    const pill = add(algStrip, el('span', 'allergen-pill' + (warn ? ' warn' : (done ? ' done' : ''))));

    pill.textContent = `${warn ? '⚠ ' : (done ? '✓ ' : '')}${a.name[langCurrent()]}`;
  }

  const logCard = add(root, el('div', 'log-list'));

  add(logRow(logCard, 'add', function () {
    clickSound();
    solidsEditor(null);
  }), el('span', 'small', T('+  Add food', '+  Adicionar alimento', '+  Añadir alimento', '+  Ajouter un aliment', '+  Beikost eintragen', '+  Aggiungi alimento')));

  let prevDay = null;

  for (const r of list.slice(0, 80)) {
    const day = clockDayNumber(r.start);
    const rowCls = 'solid-row' + (prevDay !== null && day !== prevDay ? ' day-gap' : '') + (r.allergyWarn ? ' has-warn' : '');

    prevDay = day;
    const row = logRow(logCard, rowCls, function () {
      clickSound();
      solidsEditor(r);
    });
    const rx = solidReactionObj(r.reaction);

    add(row, el('span', 'solid-rx', rx.icon));
    const main = add(row, el('div', 'solid-main'));

    add(main, el('div', 'body', r.food + (r.allergyWarn ? ' ⚠' : '')));
    const details = [formatWhen(r.start), solidCategoryName(r.category), solidStyleName(r.style)].filter(Boolean).join(' · ');

    label(main, 'small muted', details);
    const aList = Array.isArray(r.allergens) ? r.allergens : [];

    if (aList.length > 0 || r.allergyNote || r.note) {
      const extras = [];

      if (aList.length > 0) {
        extras.push(aList.map(solidAllergenName).join(', '));
      }
      if (r.allergyNote) {
        extras.push(r.allergyNote);
      }
      if (r.note) {
        extras.push(r.note);
      }
      label(main, 'small' + (r.allergyWarn ? ' is-fever-text' : ' muted'), extras.join(' · '));
    }
  }
  if (list.length === 0) {
    emptyState(logCard, T('No solid foods logged yet', 'Ainda sem sólidos registados', 'Aún no hay sólidos registrados', 'Aucun aliment solide enregistré', 'Noch keine Beikost erfasst', 'Nessuno solido registrato'));
  }
}

pageRegister('solids', {
  icon: 'art_solids',
  title: function () {
    return T('Solids & allergens', 'Sólidos e alergénios', 'Sólidos y alérgenos', 'Solides et allergènes', 'Beikost & Allergene', 'Solidi e allergeni');
  },
  note: function () {
    const n = moreList('solids').length;

    return n > 0
      ? T(`${n} meal${n === 1 ? '' : 's'} logged`, `${n} refeição${n === 1 ? '' : 'ões'}`, `${n} comida${n === 1 ? '' : 's'}`, `${n} repas`, `${n} Mahlzeit${n === 1 ? '' : 'en'}`, `${n} past${n === 1 ? 'o' : 'i'}`)
      : T('Purees, BLW & allergens', 'Purés, BLW e alergénios', 'Purés, BLW y alérgenos', 'Purées, DME et allergènes', 'Brei, BLW & Allergene', 'Puree, BLW e allergeni');
  },
  show: solidsShow,
});

// ---------------------------------------------------------------- 24h Visual Routine Timeline

const timelineFilters = { sleep: true, feeds: true, bottles: true, diapers: true };

function timelineShow(root) {
  const days = daysSinceBirth(7);
  const top = card(root, 'page-card', 0);

  label(top, 'small muted', T(
    'Last 7 days aligned by hour (00h–24h). Tap any day column for details.',
    'Últimos 7 dias alinhados por hora (00h–24h). Toca num dia para ver o resumo.',
    'Últimos 7 días por hora (00h–24h). Toca un día para ver el resumen.',
    '7 derniers jours par heure (00h–24h). Touchez un jour pour les détails.',
    'Letzte 7 Tage nach Uhrzeit (00–24h). Tippe auf einen Tag für Details.',
    'Ultimi 7 giorni per ora (00–24h). Tocca un giorno per i dettagli.'
  ));

  const dadMode = isDadOnly();
  const legend = add(top, el('div', 'tl-filters'));
  const defs = [
    ['sleep', '#b07cf0', T('Sleep', 'Sono', 'Sueño', 'Sommeil', 'Schlaf', 'Sonno')],
    dadMode ? null : ['feeds', 'var(--primary)', T('Feeds', 'Mamadas', 'Tomas', 'Tétées', 'Stillen', 'Poppate')],
    ['bottles', '#ffb84d', T('Bottles', 'Biberões', 'Biberones', 'Biberons', 'Fläschchen', 'Biberon')],
    ['diapers', '#7cc8ff', T('Diapers', 'Fraldas', 'Pañales', 'Couches', 'Windeln', 'Pannolini')],
  ].filter(Boolean);

  for (const [key, color, text] of defs) {
    const chip = button(legend, 'tl-chip' + (timelineFilters[key] ? ' on' : ''), undefined, function () {
      clickSound();
      timelineFilters[key] = !timelineFilters[key];
      refresh();
    });

    add(chip, el('i', 'tl-dot')).style.background = color;
    add(chip, el('span', '', text));
  }

  const wrap = add(top, el('div', 'tl-wrap'));
  const hourAxis = add(wrap, el('div', 'tl-axis'));

  for (const h of [0, 3, 6, 9, 12, 15, 18, 21, 24]) {
    const lbl = add(hourAxis, el('span', 'tl-hour-lbl', h === 24 ? (config.clock_12h ? '12a' : '24') : (config.clock_12h ? formatHour(h, false).replace(':00', '') : pad2(h))));

    lbl.style.top = `${(h / 24) * 100}%`;
  }

  const grid = add(wrap, el('div', 'tl-days'));
  const dayInfoOut = label(top, 'small muted tl-info', T('Tap a day column to see totals.', 'Toca numa coluna para ver os totais do dia.', 'Toca una columna para ver los totales.', 'Touchez une colonne pour voir les totaux.', 'Tippe auf eine Spalte für Tageswerte.', 'Tocca una colonna per i totali.'));

  const epochDayBounds = function (dayNum) {
    const ref = new Date(dayNum * 86400000 + 12 * 3600000);
    const start = Math.floor(new Date(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate(), 0, 0, 0).getTime() / 1000);

    return { start: start, end: start + 86400 };
  };

  for (const dayNum of days) {
    const { start: dStart, end: dEnd } = epochDayBounds(dayNum);
    const col = add(grid, el('button', 'tl-col'));

    col.type = 'button';
    const dDate = new Date(dayNum * 86400000 + 12 * 3600000);
    const dayLbl = `${clockWeekdayName((dDate.getUTCDay() + 6) % 7).slice(0, 2)} ${pad2(dDate.getUTCDate())}`;

    label(col, 'tl-day-lbl', dayLbl);
    const track = add(col, el('div', 'tl-track'));

    for (const h of [6, 12, 18]) {
      const line = add(track, el('div', 'tl-grid-line'));

      line.style.top = `${(h / 24) * 100}%`;
    }

    let sleepS = 0;
    let feedN = 0;
    let bottleN = 0;

    if (timelineFilters.sleep) {
      for (const nap of naps) {
        const nStart = nap.start;
        const nEnd = nap.start + (nap.seconds || 0);

        if (nEnd <= dStart || nStart >= dEnd) {
          continue;
        }
        const cs = Math.max(nStart, dStart);
        const ce = Math.min(nEnd, dEnd);

        sleepS += ce - cs;
        const blk = add(track, el('div', 'tl-blk sleep'));

        blk.style.top = `${((cs - dStart) / 86400) * 100}%`;
        blk.style.height = `${Math.max(1.5, ((ce - cs) / 86400) * 100)}%`;
      }
      if (state.nap_start !== 0 && state.nap_start < dEnd && clockNow() > dStart) {
        const cs = Math.max(state.nap_start, dStart);
        const ce = Math.min(clockNow(), dEnd);

        if (ce > cs) {
          const blk = add(track, el('div', 'tl-blk sleep active'));

          blk.style.top = `${((cs - dStart) / 86400) * 100}%`;
          blk.style.height = `${Math.max(1.5, ((ce - cs) / 86400) * 100)}%`;
        }
      }
    }
    if (!dadMode && timelineFilters.feeds) {
      for (const f of history) {
        if (f.start >= dStart && f.start < dEnd) {
          feedN++;
          const dur = Math.max(300, (f.left || 0) + (f.right || 0));
          const blk = add(track, el('div', 'tl-blk feed'));

          blk.style.top = `${((f.start - dStart) / 86400) * 100}%`;
          blk.style.height = `${Math.max(1.6, Math.min(8, (dur / 86400) * 100))}%`;
        }
      }
    }
    if (timelineFilters.bottles) {
      for (const b of moreList('bottles')) {
        if (b.start >= dStart && b.start < dEnd) {
          bottleN++;
          const blk = add(track, el('div', 'tl-blk bottle'));

          blk.style.top = `${((b.start - dStart) / 86400) * 100}%`;
        }
      }
    }
    if (timelineFilters.diapers) {
      for (const d of moreList('diapers')) {
        if (d.start >= dStart && d.start < dEnd) {
          const dot = add(track, el('div', 'tl-marker ' + (d.dirty ? 'dirty' : 'wet')));

          dot.style.top = `${((d.start - dStart) / 86400) * 100}%`;
        }
      }
    }

    const dc = diaperCountsForDay(dayNum);

    col.addEventListener('click', function () {
      clickSound();
      grid.querySelectorAll('.tl-col.on').forEach(function (n) { n.classList.remove('on'); });
      col.classList.add('on');
      const allSleep = naps.reduce(function (acc, n) {
        const cs = Math.max(n.start, dStart);
        const ce = Math.min(n.start + (n.seconds || 0), dEnd);

        return acc + (ce > cs ? ce - cs : 0);
      }, 0);
      const allFeeds = dadMode ? 0 : history.filter(function (f) { return f.start >= dStart && f.start < dEnd; }).length;
      const allBottles = moreList('bottles').filter(function (b) { return b.start >= dStart && b.start < dEnd; }).length;
      const feedPart = dadMode ? '' : `${T('Feeds', 'Mamadas', 'Tomas', 'Tétées', 'Stillen', 'Poppate')}: ${allFeeds} · `;

      dayInfoOut.textContent = `${dmy(dayNum)} · ${feedPart}${T('Bottles', 'Biberões', 'Biberones', 'Biberons', 'Fläschchen', 'Biberon')}: ${allBottles} · ${T('Sleep', 'Sono', 'Sueño', 'Sommeil', 'Schlaf', 'Sonno')}: ${clockFormatDuration(allSleep)} · ${T('Diapers', 'Fraldas', 'Pañales', 'Couches', 'Windeln', 'Pannolini')}: ${dc.wet}/${dc.dirty}`;
    });
  }
}

pageRegister('timeline', {
  icon: 'art_timeline',
  title: function () {
    return T('24h routine', 'Rotina 24h', 'Rutina 24h', 'Routine 24h', '24h-Routine', 'Routine 24h');
  },
  note: function () {
    return T('7-day visual timeline', 'Linha visual dos últimos 7 dias', 'Vista visual de 7 días', 'Frise visuelle sur 7 jours', '7-Tage-Übersicht', 'Timeline visiva 7 giorni');
  },
  show: timelineShow,
});

// ---------------------------------------------------------------- Wake Windows (Sleep)

function sleepWakeWindowInfo() {
  if (state.nap_start !== 0 || !Array.isArray(naps) || naps.length === 0) {
    return null;
  }
  const latest = naps[0];
  const lastEnd = (latest.start || 0) + (latest.seconds || 0);
  const now = clockNow();

  if (lastEnd <= 0 || now < lastEnd) {
    return null;
  }
  const awakeSec = now - lastEnd;

  if (awakeSec > 18 * 3600) {
    return null;
  }
  const months = Math.max(0, ageMonthsAt(now));
  let range = [210, 300];

  if (months < 1) {
    range = [45, 60];
  } else if (months < 2) {
    range = [60, 75];
  } else if (months < 3) {
    range = [75, 90];
  } else if (months < 4) {
    range = [90, 120];
  } else if (months < 5) {
    range = [105, 135];
  } else if (months < 6) {
    range = [120, 150];
  } else if (months < 8) {
    range = [135, 180];
  } else if (months < 10) {
    range = [150, 210];
  } else if (months < 12) {
    range = [180, 240];
  }
  const minSec = range[0] * 60;
  const maxSec = range[1] * 60;
  const status = awakeSec < minSec ? 'rested' : (awakeSec <= maxSec ? 'window' : 'overdue');

  return {
    awakeSec: awakeSec,
    minMin: range[0],
    maxMin: range[1],
    pct: Math.min(100, Math.round((awakeSec / maxSec) * 100)),
    status: status,
  };
}

function renderWakeWindowCard(parent) {
  const info = sleepWakeWindowInfo();

  if (!info) {
    return;
  }
  const box = add(parent, el('div', 'wake-card status-' + info.status));
  const top = add(box, el('div', 'wake-top'));
  const left = add(top, el('div', 'wake-main'));

  label(left, 'small muted', T('Awake since last nap', 'Acordado há', 'Despierto desde última siesta', 'Éveillé depuis', 'Wach seit', 'Sveglio da'));
  label(left, 'body', clockFormatDuration(info.awakeSec));
  button(top, 'primary small-chip-btn', T('Start nap', 'Iniciar sesta', 'Iniciar siesta', 'Démarrer sieste', 'Schlaf starten', 'Inizia nanna'), function () {
    clickSound();
    appNapToggle();
    refresh();
  });

  const bar = add(box, el('div', 'wake-bar'));

  add(bar, el('i', '')).style.width = `${info.pct}%`;
  const rangeText = `${info.minMin}–${info.maxMin} min`;
  const hint = info.status === 'overdue'
    ? T(`Past usual window (${rangeText}) — sleepy cues likely.`, `Passou da janela habitual (${rangeText}) — pode estar cansado.`, `Pasó la ventana habitual (${rangeText}).`, `Fenêtre dépassée (${rangeText}).`, `Über dem üblichen Fenster (${rangeText}).`, `Oltre la finestra abituale (${rangeText}).`)
    : info.status === 'window'
    ? T(`In ideal wake window (${rangeText}).`, `Na janela ideal para adormecer (${rangeText}).`, `En la ventana ideal (${rangeText}).`, `Dans la fenêtre idéale (${rangeText}).`, `Im idealen Wachfenster (${rangeText}).`, `Nella finestra ideale (${rangeText}).`)
    : T(`Usual wake window for this age: ${rangeText}.`, `Janela habitual para esta idade: ${rangeText}.`, `Ventana habitual para su edad: ${rangeText}.`, `Fenêtre habituelle : ${rangeText}.`, `Übliches Wachfenster: ${rangeText}.`, `Finestra abituale: ${rangeText}.`);

  label(box, 'small muted', hint);
}

// ---------------------------------------------------------------- Pediatrician Visits & Questions

function visitsEditor(existing) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing ? existing.start : now + 7 * 86400;

  label(panel, 'title center', editing
    ? T('Edit appointment', 'Editar consulta', 'Editar consulta', 'Modifier rendez-vous', 'Termin bearbeiten', 'Modifica visita')
    : T('Schedule visit', 'Marcar consulta', 'Programar consulta', 'Planifier rendez-vous', 'Termin planen', 'Prenota visita'));

  const grid = add(panel, el('div', 'field-grid'));
  const dateIn = inputField(grid, T('Date', 'Data', 'Fecha', 'Date', 'Datum', 'Data'), 'date', localDateInputValue(baseEpoch), { class: 'text-input date-input' });
  const timeIn = inputField(grid, T('Time', 'Hora', 'Hora', 'Heure', 'Uhrzeit', 'Ora'), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });
  const docIn = inputField(panel, T('Doctor / clinic', 'Pediatra / clínica', 'Pediatra / clínica', 'Pédiatre / clinique', 'Arzt / Praxis', 'Pediatra / clinica'), 'text', editing ? (existing.doctor || '') : '', { maxLength: 80 });
  const locIn = inputField(panel, T('Location (optional)', 'Local (opcional)', 'Lugar (opcional)', 'Lieu (facultatif)', 'Ort (optional)', 'Luogo (facoltativo)'), 'text', editing ? (existing.location || '') : '', { maxLength: 80 });
  const notesIn = inputField(panel, T('Notes (optional)', 'Notas (opcional)', 'Notas (opcional)', 'Notes (facultatif)', 'Notizen (optional)', 'Note (facoltativo)'), 'text', editing ? (existing.notes || '') : '', { maxLength: 200 });

  const doneRow = add(panel, el('label', 'check-row small'));
  const doneChk = add(doneRow, el('input', ''));

  doneChk.type = 'checkbox';
  doneChk.checked = Boolean(editing && existing.done);
  add(doneRow, el('span', '', T('Completed', 'Realizada', 'Realizada', 'Effectuée', 'Erledigt', 'Completata')));

  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('visits', existing.id);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T('Save', 'Guardar', 'Guardar', 'Valider', 'Speichern', 'Salva'), function () {
    const start = parseLocalDateTime(dateIn.value, timeIn.value);

    if (start === null) {
      error.textContent = T('Choose a date and a time.', 'Escolhe a data e a hora.', 'Elige la fecha y la hora.', 'Choisissez la date et l\'heure.', 'Wähle Datum und Uhrzeit.', 'Scegli data e ora.');
      return;
    }
    const rec = editing ? Object.assign({}, existing) : { id: newId(), questions: [] };

    rec.start = start;
    rec.doctor = docIn.value.trim();
    rec.location = locIn.value.trim();
    rec.notes = notesIn.value.trim();
    rec.done = doneChk.checked ? 1 : 0;
    if (!Array.isArray(rec.questions)) {
      rec.questions = [];
    }
    moreSave('visits', rec);
    alertClose();
    happySound();
    refresh();
  });
}

function visitNextUpcoming() {
  const now = clockNow();
  const upcoming = moreList('visits').filter(function (v) {
    return !v.done && v.start >= now - 3600;
  }).sort(function (a, b) {
    return a.start - b.start;
  });

  return upcoming[0] || null;
}

function visitOpenQuestions() {
  const next = visitNextUpcoming();

  if (!next || !Array.isArray(next.questions)) {
    return [];
  }
  return next.questions.filter(function (q) {
    return q && q.text && !q.done;
  });
}

function visitsShow(root) {
  const all = moreList('visits').slice().sort(function (a, b) {
    return b.start - a.start;
  });
  const next = visitNextUpcoming();

  if (next) {
    const cardNext = card(root, 'page-card visit-next-card', 0);
    const daysLeft = Math.max(0, clockDayNumber(next.start) - todayNumber());
    const top = add(cardNext, el('div', 'medal-cat-head'));

    add(top, el('span', 'body', T('Next appointment', 'Próxima consulta', 'Próxima consulta', 'Prochain rendez-vous', 'Nächster Termin', 'Prossima visita')));
    add(top, el('span', 'visit-countdown', daysLeft === 0
      ? T('Today', 'Hoje', 'Hoy', 'Aujourd\'hui', 'Heute', 'Oggi')
      : T(`in ${daysLeft}d`, `em ${daysLeft}d`, `en ${daysLeft}d`, `dans ${daysLeft}j`, `in ${daysLeft}T`, `tra ${daysLeft}g`)));
    label(cardNext, 'title primary-text', `${dmyOf(next.start)} · ${timeOf(next.start)}`);
    if (next.doctor || next.location) {
      label(cardNext, 'small muted', [next.doctor, next.location].filter(Boolean).join(' — '));
    }

    // Question checklist
    label(cardNext, 'small muted visit-q-title', T('Questions for the doctor', 'Perguntas para o pediatra', 'Preguntas para el pediatra', 'Questions pour le pédiatre', 'Fragen an den Kinderarzt', 'Domande per il pediatra'));
    const qList = add(cardNext, el('div', 'visit-q-list'));
    const questions = Array.isArray(next.questions) ? next.questions : [];

    questions.forEach(function (q, idx) {
      const qRow = add(qList, el('div', 'visit-q-row'));
      const chk = add(qRow, el('input', ''));

      chk.type = 'checkbox';
      chk.checked = Boolean(q.done);
      chk.addEventListener('change', function () {
        const copy = Object.assign({}, next, {
          questions: questions.map(function (item, i) {
            return i === idx ? Object.assign({}, item, { done: chk.checked ? 1 : 0 }) : item;
          }),
        });

        moreSave('visits', copy);
        qText.classList.toggle('done', chk.checked);
      });
      const qText = add(qRow, el('span', 'visit-q-text' + (q.done ? ' done' : ''), q.text));
      const del = button(qRow, 'soft visit-q-del', '×', function () {
        clickSound();
        const copy = Object.assign({}, next, {
          questions: questions.filter(function (_, i) { return i !== idx; }),
        });

        moreSave('visits', copy);
        refresh();
      });

      del.setAttribute('aria-label', wordDelete());
    });

    const addQForm = add(cardNext, el('form', 'visit-q-add'));
    const qInput = add(addQForm, el('input', 'text-input'));

    qInput.type = 'text';
    qInput.maxLength = 120;
    qInput.placeholder = T('Add a question (e.g. reflux, Vit. D dose)…', 'Adicionar pergunta (ex.: refluxo, Vit. D)…', 'Añadir pregunta (ej.: reflujo, Vit. D)…', 'Ajouter une question…', 'Frage hinzufügen…', 'Aggiungi una domanda…');
    const qBtn = add(addQForm, el('button', 'btn soft small-chip-btn', '+'));

    qBtn.type = 'submit';
    addQForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const text = qInput.value.trim();

      if (!text) {
        return;
      }
      const copy = Object.assign({}, next, {
        questions: questions.concat([{ text: text, done: 0 }]),
      });

      moreSave('visits', copy);
      refresh();
    });

    const btnRow = add(cardNext, el('div', 'visit-actions'));

    button(btnRow, 'primary', T("Doctor's Report (A4 PDF)", 'Relatório Pediatra (A4)', 'Informe Pediatra (A4)', 'Rapport Pédiatre (A4)', 'Arztbericht (A4)', 'Resoconto Pediatra (A4)'), function () {
      clickSound();
      if (typeof reportOpen === 'function') {
        reportOpen();
      }
    });
    button(btnRow, 'soft', T('Edit', 'Editar', 'Editar', 'Modifier', 'Bearbeiten', 'Modifica'), function () {
      clickSound();
      visitsEditor(next);
    });
  }

  const listWrap = add(root, el('div', 'log-list'));

  add(logRow(listWrap, 'add', function () {
    clickSound();
    visitsEditor(null);
  }), el('span', 'small', T('+  Schedule appointment', '+  Marcar consulta', '+  Programar consulta', '+  Planifier rendez-vous', '+  Termin planen', '+  Prenota visita')));

  for (const v of all) {
    const qCount = Array.isArray(v.questions) ? v.questions.length : 0;
    const row = logRow(listWrap, 'visit-row' + (v.done ? ' is-done' : ''), function () {
      clickSound();
      visitsEditor(v);
    });

    add(row, el('span', '', `${dmyOf(v.start)} · ${timeOf(v.start)}`));
    add(row, el('span', 'muted small', [v.doctor, v.location].filter(Boolean).join(' · ') || '—'));
    add(row, el('span', 'total small', v.done ? '✓' : (qCount > 0 ? `${qCount}?` : '›')));
  }
  if (all.length === 0) {
    emptyState(listWrap, T('No appointments scheduled yet', 'Ainda sem consultas marcadas', 'Aún no hay consultas', 'Aucun rendez-vous prévu', 'Noch keine Termine', 'Nessuna visita programmata'));
  }
}

pageRegister('visits', {
  icon: 'art_visits',
  title: function () {
    return T('Doctor visits', 'Consultas', 'Consultas', 'Rendez-vous', 'Arzttermine', 'Visite');
  },
  note: function () {
    const next = visitNextUpcoming();

    if (next) {
      return `${dmyOf(next.start)} · ${next.doctor || T('Paediatrician', 'Pediatra', 'Pediatra', 'Pédiatre', 'Kinderarzt', 'Pediatra')}`;
    }
    return T('Appointments & questions', 'Agenda e perguntas ao pediatra', 'Agenda y preguntas', 'Rendez-vous et questions', 'Termine & Fragen', 'Appuntamenti e domande');
  },
  show: visitsShow,
});

// ---------------------------------------------------------------- Media Session & Persistent Feed Notification

let liveNotifLastAt = 0;
let liveNotifLastKey = '';

function feedMediaSessionUpdate(force) {
  if (!feedActive()) {
    feedMediaSessionClear();
    return;
  }
  const sideText = sideName(feedCurrentSide());
  const paused = feedPaused();
  const timeText = formatMmSs(feedTotalSeconds());
  const titleText = paused
    ? `${T('Feeding paused', 'Mamada em pausa', 'Toma en pausa', 'Tétée en pause', 'Stillen pausiert', 'Poppata in pausa')} · ${timeText}`
    : `${T('Feeding', 'A mamar', 'Mamando', 'Tétée', 'Stillt', 'Poppata')} · ${sideText} (${timeText})`;

  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && typeof MediaMetadata === 'function') {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: titleText,
        artist: (config && config.name) || 'Baby Feed Care',
        album: 'Baby Feed Care',
      });
      navigator.mediaSession.playbackState = paused ? 'paused' : 'playing';
      navigator.mediaSession.setActionHandler('play', function () {
        if (feedActive() && feedPaused()) {
          feedTogglePause();
          refresh();
        }
      });
      navigator.mediaSession.setActionHandler('pause', function () {
        if (feedActive() && !feedPaused()) {
          feedTogglePause();
          refresh();
        }
      });
      navigator.mediaSession.setActionHandler('nexttrack', function () {
        if (feedActive()) {
          feedSwap();
          refresh();
        }
      });
      navigator.mediaSession.setActionHandler('stop', function () {
        if (feedActive() && !feedPaused()) {
          feedTogglePause();
          refresh();
        }
      });
    } catch (e) {
      // Unsupported mediaSession action on older browsers
    }
  }

  // Silent persistent notification (throttled to once per minute unless side/pause changed)
  const key = `${feedCurrentSide()}:${paused ? 1 : 0}`;
  const nowMs = Date.now();

  if ((force || key !== liveNotifLastKey || nowMs - liveNotifLastAt >= 60000)
    && typeof Notification !== 'undefined' && Notification.permission === 'granted'
    && typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.ready) {
    liveNotifLastKey = key;
    liveNotifLastAt = nowMs;
    navigator.serviceWorker.ready.then(function (reg) {
      if (!feedActive() || typeof reg.showNotification !== 'function') {
        return;
      }
      reg.showNotification(titleText, {
        body: (config && config.name) ? config.name : 'Baby Feed Care',
        tag: 'babycare-live-feed',
        renotify: false,
        silent: true,
        icon: 'icons/icon-192.png',
      }).catch(noop);
    }).catch(noop);
  }
}

function feedMediaSessionClear() {
  liveNotifLastKey = '';
  liveNotifLastAt = 0;
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
    } catch (e) {
      // Ignore
    }
  }
  if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.ready) {
    navigator.serviceWorker.ready.then(function (reg) {
      if (typeof reg.getNotifications !== 'function') {
        return;
      }
      reg.getNotifications({ tag: 'babycare-live-feed' }).then(function (list) {
        for (const n of list) {
          n.close();
        }
      }).catch(noop);
    }).catch(noop);
  }
}

// ---------------------------------------------------------------- One-Tap Full Backup & Restore (.json)

function backupBuildObject() {
  return {
    app: 'Baby Feed Care',
    version: 2,
    exported_at: Date.now(),
    data: syncPayload(),
  };
}

function backupExport() {
  const payload = backupBuildObject();
  const name = `babycare-backup-${fileSafe(config.name || 'baby')}-${dmyFile(todayNumber())}.json`;

  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), name);
  toast(T('Backup downloaded ✓', 'Backup transferido ✓', 'Copia descargada ✓', 'Sauvegarde téléchargée ✓', 'Backup gespeichert ✓', 'Backup scaricato ✓'));
}

function backupCounts(data) {
  const moreObj = (data && data.more) || {};

  return {
    name: (data && data.baby && data.baby.name) || '—',
    feeds: Array.isArray(data && data.feeds) ? data.feeds.length : 0,
    naps: Array.isArray(data && data.naps) ? data.naps.length : 0,
    bottles: Array.isArray(moreObj.bottles) ? moreObj.bottles.length : 0,
    diapers: Array.isArray(moreObj.diapers) ? moreObj.diapers.length : 0,
    temp: Array.isArray(moreObj.temp) ? moreObj.temp.length : 0,
    meds: Array.isArray(moreObj.meds) ? moreObj.meds.length : 0,
    solids: Array.isArray(moreObj.solids) ? moreObj.solids.length : 0,
    visits: Array.isArray(moreObj.visits) ? moreObj.visits.length : 0,
  };
}

function backupConfirmModal(rawData) {
  const data = rawData && rawData.data && typeof rawData.data === 'object' ? rawData.data : rawData;

  if (!data || typeof data !== 'object' || !('feeds' in data || 'baby' in data)) {
    toast(T('Invalid backup file.', 'Ficheiro de backup inválido.', 'Archivo de copia inválido.', 'Fichier de sauvegarde invalide.', 'Ungültige Backup-Datei.', 'File di backup non valido.'));
    return;
  }
  const c = backupCounts(data);
  const panel = modal('edit');

  label(panel, 'title center', T('Restore backup', 'Restaurar backup', 'Restaurar copia', 'Restaurer sauvegarde', 'Backup wiederherstellen', 'Ripristina backup'));
  label(panel, 'body center', c.name);
  label(panel, 'small muted center', `${T('Feeds', 'Mamadas', 'Tomas', 'Tétées', 'Stillen', 'Poppate')}: ${c.feeds} · ${T('Bottles', 'Biberões', 'Biberones', 'Biberons', 'Fläschchen', 'Biberon')}: ${c.bottles} · ${T('Diapers', 'Fraldas', 'Pañales', 'Couches', 'Windeln', 'Pannolini')}: ${c.diapers} · ${T('Sleep', 'Sono', 'Sueño', 'Sommeil', 'Schlaf', 'Sonno')}: ${c.naps}`);
  label(panel, 'small muted center', `${T('Temp', 'Temp', 'Temp', 'Temp', 'Temp', 'Temp')}: ${c.temp} · ${T('Meds', 'Meds', 'Meds', 'Meds', 'Meds', 'Farmaci')}: ${c.meds} · ${T('Solids', 'Sólidos', 'Sólidos', 'Solides', 'Beikost', 'Solidi')}: ${c.solids} · ${T('Visits', 'Consultas', 'Consultas', 'Visites', 'Termine', 'Visite')}: ${c.visits}`);

  const btns = add(panel, el('div', 'modal-buttons backup-btns'));

  button(btns, 'soft', wordCancel(), alertClose);
  button(btns, 'accent', T('Replace all', 'Substituir tudo', 'Reemplazar todo', 'Tout remplacer', 'Alles ersetzen', 'Sostituisci tutto'), function () {
    storeFactoryReset();
    syncMerge(data);
    persist();
    applyTheme();
    applyBrightness();
    if (typeof syncNow === 'function') {
      syncNow();
    }
    alertClose();
    happySound();
    toast(T('Backup restored ✓', 'Backup restaurado ✓', 'Copia restaurada ✓', 'Sauvegarde restaurée ✓', 'Backup wiederhergestellt ✓', 'Backup ripristinato ✓'));
    go(SCREEN_HOME);
  });
  button(btns, 'primary', T('Merge', 'Combinar', 'Combinar', 'Fusionner', 'Zusammenführen', 'Unisci'), function () {
    syncMerge(data);
    persist();
    applyTheme();
    applyBrightness();
    if (typeof syncNow === 'function') {
      syncNow();
    }
    alertClose();
    happySound();
    toast(T('Backup merged ✓', 'Backup combinado ✓', 'Copia combinada ✓', 'Sauvegarde fusionnée ✓', 'Backup zusammengeführt ✓', 'Backup unito ✓'));
    go(SCREEN_HOME);
  });
}

function backupImportPrompt() {
  const input = document.createElement('input');

  input.type = 'file';
  input.accept = '.json,application/json';
  input.style.display = 'none';
  input.addEventListener('change', function () {
    const file = input.files && input.files[0];

    input.remove();
    if (!file) {
      return;
    }
    file.text().then(function (text) {
      try {
        backupConfirmModal(JSON.parse(text));
      } catch (e) {
        toast(T('Could not read JSON file.', 'Não foi possível ler o JSON.', 'No se pudo leer el JSON.', 'Impossible de lire le JSON.', 'JSON-Datei ungültig.', 'Impossibile leggere il JSON.'));
      }
    }).catch(function () {
      toast(T('Could not read file.', 'Não foi possível ler o ficheiro.', 'No se pudo leer el archivo.', 'Impossible de lire le fichier.', 'Datei konnte nicht gelesen werden.', 'Impossibile leggere il file.'));
    });
  });
  document.body.appendChild(input);
  input.click();
}
