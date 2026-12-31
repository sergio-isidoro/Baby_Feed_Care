'use strict';

// ---------------------------------------------------------------- Settings

const STEPPER_FEED = 0;
const STEPPER_SWAP = 1;
const STEPPER_SLEEP = 2;
const STEPPER_VOLUME = 3;
const STEPPER_NIGHT_START = 4;
const STEPPER_NIGHT_END = 5;
const STEPPER_NIGHT_BRIGHTNESS = 6;
const STEPPER_SONG = 7;
const STEPPER_LANGUAGE = 8;
const STEPPER_THEME = 9;
const STEPPER_NIGHT_MODE = 10;
const STEPPER_COUNTRY = 11;
const STEPPER_MEAL_ML = 12;
const STEPPER_BREAST_ML_30 = 13;
const NIGHT_OFF = 0;
const NIGHT_SCHEDULED = 1;
const NIGHT_ALWAYS = 2;
const NIGHT_MODE_NAMES = [
  ['Off', 'Scheduled', 'Always'],
  ['Desligado', 'Por horário', 'Sempre'],
  ['Desactivado', 'Por horario', 'Siempre'],
  ['Désactivé', 'Selon l\'horaire', 'Toujours'],
  ['Aus', 'Nach Zeitplan', 'Immer'],
  ['Spento', 'Ad orario', 'Sempre'],
];

const VOLUME_NAMES = [
  ['Low', 'Medium', 'High'],
  ['Baixo', 'Médio', 'Alto'],
  ['Bajo', 'Medio', 'Alto'],
  ['Faible', 'Moyen', 'Fort'],
  ['Leise', 'Mittel', 'Laut'],
  ['Basso', 'Medio', 'Alto'],
];


let stepperValues = [];
let feedAdaptiveNoteEl = null;

function feedAdaptiveNoteText() {
  const fullMin = Math.max(60, Number(config.feed_interval_min || 180));
  const fullH = `${Math.floor(fullMin / 60)}:${pad2(fullMin % 60)} h`;
  const halfMin = Math.round(fullMin / 2);
  const halfH = `${Math.floor(halfMin / 60)}:${pad2(halfMin % 60)} h`;
  const mealMl = Math.max(30, Number(config.feed_meal_ml || 90));
  const halfMl = Math.round(mealMl / 2);
  const breastMl30 = Math.max(20, Number(config.feed_breast_ml_30 || 90));
  const breastMinForMeal = Math.max(5, Math.round((mealMl / breastMl30) * 30));

  if (isDadOnly()) {
    return T(
      `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH}`,
      `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH}`,
      `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH}`,
      `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH}`,
      `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH}`,
      `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH}`
    );
  }
  return T(
    `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH} · ${breastMinForMeal} min breast ≈ ${mealMl} ml`,
    `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH} · ${breastMinForMeal} min mama ≈ ${mealMl} ml`,
    `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH} · ${breastMinForMeal} min pecho ≈ ${mealMl} ml`,
    `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH} · ${breastMinForMeal} min sein ≈ ${mealMl} ml`,
    `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH} · ${breastMinForMeal} Min. Stillen ≈ ${mealMl} ml`,
    `${mealMl} ml = ${fullH} · ${halfMl} ml = ${halfH} · ${breastMinForMeal} min seno ≈ ${mealMl} ml`
  );
}

function clamp(value, low, high) {
  return Math.min(Math.max(value, low), high);
}

function showStepperValue(id) {
  const target = stepperValues[id];

  if (!target) {
    return;
  }
  switch (id) {
    case STEPPER_NIGHT_MODE: {
      target.textContent = TL(...NIGHT_MODE_NAMES)[Math.min(config.auto_night, NIGHT_ALWAYS)];
      break;
    }
    case STEPPER_FEED: {
      target.textContent = `${Math.floor(config.feed_interval_min / 60)}:${pad2(config.feed_interval_min % 60)} h`;
      if (feedAdaptiveNoteEl && feedAdaptiveNoteEl.isConnected) {
        feedAdaptiveNoteEl.textContent = feedAdaptiveNoteText();
      }
      break;
    }
    case STEPPER_MEAL_ML: {
      target.textContent = `${config.feed_meal_ml} ml`;
      if (feedAdaptiveNoteEl && feedAdaptiveNoteEl.isConnected) {
        feedAdaptiveNoteEl.textContent = feedAdaptiveNoteText();
      }
      break;
    }
    case STEPPER_BREAST_ML_30: {
      target.textContent = `${Number(config.feed_breast_ml_30 || 90)} ml`;
      if (feedAdaptiveNoteEl && feedAdaptiveNoteEl.isConnected) {
        feedAdaptiveNoteEl.textContent = feedAdaptiveNoteText();
      }
      break;
    }
    case STEPPER_SWAP: {
      target.textContent = `${config.swap_min} min`;
      break;
    }
    case STEPPER_SLEEP: {
      target.textContent = config.sleep_s === 0 || config.keep_on !== 0 ? T('never', 'nunca', 'nunca', 'jamais', 'nie', 'mai') : `${config.sleep_s} s`;
      break;
    }
    case STEPPER_VOLUME: {
      target.textContent = TL(...VOLUME_NAMES)[Math.min(config.volume, 2)];
      break;
    }
    case STEPPER_NIGHT_START: {
      target.textContent = formatHour(config.night_start, true);
      break;
    }
    case STEPPER_NIGHT_END: {
      target.textContent = formatHour(config.night_end, true);
      break;
    }
    case STEPPER_NIGHT_BRIGHTNESS: {
      target.textContent = `${config.night_brightness} %`;
      break;
    }
    case STEPPER_SONG: {
      target.textContent = songName(config.lullaby_song);
      break;
    }
    case STEPPER_LANGUAGE: {
      target.textContent = LANG_NAMES[config.language];
      break;
    }
    case STEPPER_COUNTRY: {
      target.innerHTML = flagSvg(config.country);
      add(target, el('span', '', countryName(config.country)));
      break;
    }
    case STEPPER_THEME: {
      target.textContent = THEME_NAMES[langCurrent()][Math.min(config.theme, THEME_COUNT - 1)];
      break;
    }
    default: {
      break;
    }
  }
}

// Rebuilds the settings list and keeps the scroll position
function settingsRefresh() {
  const scroll = screenEl.scrollTop;

  go(SCREEN_SETTINGS);
  screenEl.scrollTop = scroll;
}

function stepperCb(id, direction) {
  return function () {
    switch (id) {
      case STEPPER_NIGHT_MODE: {
        config.auto_night = (Math.min(config.auto_night, NIGHT_ALWAYS) + 3 + direction) % 3;
        storeSaveConfig();
        applyTheme();
        applyBrightness();
        // The start and end hours only matter for "Scheduled"
        settingsRefresh();
        return;
      }
      case STEPPER_FEED: {
        config.feed_interval_min = clamp(config.feed_interval_min + direction * 15, 60, 360);
        break;
      }
      case STEPPER_MEAL_ML: {
        config.feed_meal_ml = clamp(config.feed_meal_ml + direction * 10, 30, 300);
        break;
      }
      case STEPPER_BREAST_ML_30: {
        config.feed_breast_ml_30 = clamp(Number(config.feed_breast_ml_30 || 90) + direction * 10, 20, 300);
        break;
      }
      case STEPPER_SWAP: {
        config.swap_min = clamp(config.swap_min + direction, 3, 40);
        break;
      }
      case STEPPER_SLEEP: {
        config.sleep_s = clamp(config.sleep_s + direction * 15, 0, 600);
        break;
      }
      case STEPPER_VOLUME: {
        config.volume = clamp(config.volume + direction, 0, 2);
        buzzerSetVolume(config.volume);
        buzzerPlay(MELODY_HAPPY);
        break;
      }
      case STEPPER_NIGHT_START: {
        config.night_start = (config.night_start + 24 + direction) % 24;
        break;
      }
      case STEPPER_NIGHT_END: {
        config.night_end = (config.night_end + 24 + direction) % 24;
        break;
      }
      case STEPPER_NIGHT_BRIGHTNESS: {
        config.night_brightness = clamp(config.night_brightness + direction * 5, 5, 100);
        break;
      }
      case STEPPER_SONG: {
        config.lullaby_song = (config.lullaby_song + LULLABIES.length + direction) % LULLABIES.length;
        break;
      }
      case STEPPER_LANGUAGE: {
        config.language = (config.language + LANG_COUNT + direction) % LANG_COUNT;
        storeSaveConfig();
        settingsRefresh();
        return;
      }
      case STEPPER_COUNTRY: {
        const count = COUNTRY_ORDER.length;
        const index = Math.max(0, COUNTRY_ORDER.indexOf(config.country));

        config.country = COUNTRY_ORDER[(index + count + direction) % count];
        storeSaveConfig();
        showStepperValue(id);
        return;
      }
      case STEPPER_THEME: {
        config.theme = (config.theme + THEME_COUNT + direction) % THEME_COUNT;
        storeSaveConfig();
        applyTheme();
        showStepperValue(id);
        return;
      }
      default: {
        break;
      }
    }
    showStepperValue(id);
    storeSaveConfig();
    if (id === STEPPER_FEED || id === STEPPER_MEAL_ML || id === STEPPER_BREAST_ML_30) {
      feedDismissStaleAlert();
      if (typeof pushPlanUpdate === 'function') {
        pushPlanUpdate();
      }
    }
    if (id === STEPPER_NIGHT_START || id === STEPPER_NIGHT_END || id === STEPPER_NIGHT_BRIGHTNESS) {
      refreshNight(SCREEN_SETTINGS);
    }
  };
}

function addClockFormatRow(list) {
  const control = addRow(list, T(`Time format`, `Formato da hora`, `Formato de hora`, `Format de l'heure`, `Zeitformat`, `Formato ora`));
  const seg = add(control, el('div', 'segment clock-fmt-seg'));
  const is12 = Boolean(config.clock_12h);

  button(seg, is12 ? '' : 'on', '24H', function () {
    if (!config.clock_12h) {
      return;
    }
    config.clock_12h = 0;
    storeSaveConfig();
    clickSound();
    settingsRefresh();
  });
  button(seg, is12 ? 'on' : '', 'AM/PM', function () {
    if (config.clock_12h) {
      return;
    }
    config.clock_12h = 1;
    storeSaveConfig();
    clickSound();
    settingsRefresh();
  });
}

function addRow(list, title) {
  const row = add(list, el('div', 'row'));

  add(label(row, 'small row-title', ''), el('div', '', title));
  return add(row, el('div', 'row-control'));
}

function addStepper(list, title, id) {
  const control = addRow(list, title);

  button(control, 'soft round', '−', stepperCb(id, -1));
  stepperValues[id] = label(control, 'small primary-text stepper-value', '');
  button(control, 'soft round', '+', stepperCb(id, 1));
  showStepperValue(id);
}

function addSwitch(list, title, on, handler) {
  const control = addRow(list, title);
  const wrap = add(control, el('label', 'switch'));
  const input = add(wrap, el('input'));

  input.type = 'checkbox';
  input.checked = on;
  add(wrap, el('span', 'knob'));
  input.addEventListener('change', handler);
  return input;
}

function buzzerSwitchCb(event) {
  config.buzzer_on = event.target.checked ? 1 : 0;
  storeSaveConfig();
  if (config.buzzer_on !== 0) {
    buzzerPlay(MELODY_HAPPY);
  }
}

function clickSoundSwitchCb(event) {
  config.click_sound = event.target.checked ? 1 : 0;
  storeSaveConfig();
}

function quietNightSwitchCb(event) {
  config.quiet_night = event.target.checked ? 1 : 0;
  storeSaveConfig();
}

function feedAdaptiveSwitchCb(event) {
  config.feed_adaptive = event.target.checked ? 1 : 0;
  storeSaveConfig();
  feedDismissStaleAlert();
  if (typeof pushPlanUpdate === 'function') {
    pushPlanUpdate();
  }
  settingsRefresh();
}

function bedsideSwitchCb(event) {
  config.bedside_clock = event.target.checked ? 1 : 0;
  storeSaveConfig();
}

function brightnessCb(event) {
  config.brightness = Number(event.target.value);
  applyBrightness();
}

function brightnessSaveCb() {
  storeSaveConfig();
}

function babySettingCb() {
  wizardStart(true, true);
}

// Settings: every baby, switch to one, add a twin, remove one that is not the first
function addBabiesRows(list) {
  for (const id of babies.order) {
    const info = babyInfo(id);
    const control = addRow(list, info.name || '…');

    if (id === babies.active) {
      button(control, 'soft small-btn', T('Change', 'Alterar', 'Cambiar', 'Modifier', 'Ändern', 'Modifica'), babySettingCb);
    } else {
      button(control, 'primary small-btn', T(`Show`, `Mostrar`, `Mostrar`, `Afficher`, `Anzeigen`, `Mostra`), function () {
        clickSound();
        babySwitch(id);
      });
    }
    if (id !== 'main') {
      button(control, 'accent small-btn', '✕', function () {
        alertShow(MOOD_HUNGRY, T(`Remove ${info.name}?`, `Remover ${info.name}?`, `¿Quitar a ${info.name}?`, `Retirer ${info.name} ?`, `${info.name} entfernen?`, `Rimuovere ${info.name}?`), T(`The log of this baby is deleted on every phone.`, `Os registos deste bebé são apagados em todos os telemóveis.`, `Los registros de este bebé se borran en todos los móviles.`, `Le journal de ce bébé est supprimé sur tous les téléphones.`, `Das Protokoll dieses Babys wird auf allen Handys gelöscht.`, `Il registro di questo bebè viene cancellato su tutti i telefoni.`), wordDelete(), function () {
          alertClose();
          babyRemove(id);
          refresh();
        }, wordCancel(), null);
      });
    }
  }

  const add_ = addRow(list, T(`Add another baby`, `Adicionar outro bebé`, `Añadir otro bebé`, `Ajouter un autre bébé`, `Weiteres Baby hinzufügen`, `Aggiungi un altro bebè`));

  button(add_, 'soft small-btn', '+', function () {
    clickSound();
    babyAdd();
  });
}

function resetConfirmCb() {
  alertClose();
  buzzerStop();
  if (account !== null) {
    accountEraseAll().finally(resetLocal);
    return;
  }
  resetLocal();
}

function resetLocal() {
  feedReset();
  storeFactoryReset();
  feedSnoozeSet(0);
  feedAlertSet(0);
  buzzerSetVolume(config.volume);
  applyTheme();
  applyBrightness();
  wizardStart(false);
}

function keepOnSwitchCb(event) {
  config.keep_on = event.target.checked ? 1 : 0;
  storeSaveConfig();
  triggerActivity();
  // The switch tap is the gesture a browser needs to start the video
  updateWakeLock();
  showStepperValue(STEPPER_SLEEP);
  paintWake();
}

// iPhone ignores every way a plain http page can keep the screen on: offer https, or the
// phone's own Auto-Lock setting
function iphoneAwakeGuide() {
  const panel = modal('guide');

  label(panel, 'title center', T('Keep the iPhone screen on', 'Ecrã ligado no iPhone', 'Pantalla encendida en iPhone', 'Écran allumé sur iPhone', 'iPhone-Bildschirm an lassen', 'Schermo acceso su iPhone'));
  label(panel, 'small muted center', T('On this page (http) iPhone does not let the app keep the screen on. Choose one:', 'Nesta página (http) o iPhone não deixa a app manter o ecrã ligado. Escolhe uma opção:', 'En esta página (http) el iPhone no deja que la app mantenga la pantalla encendida. Elige una opción:', 'Sur cette page (http), l\'iPhone ne laisse pas l\'app garder l\'écran allumé. Choisissez :', 'Auf dieser Seite (http) lässt das iPhone die App den Bildschirm nicht anlassen. Wähle:', 'Su questa pagina (http) l\'iPhone non lascia che l\'app tenga lo schermo acceso. Scegli:'));

  const steps = add(panel, el('div', 'guide-steps'));
  let number = 1;
  const step = (text) => {
    const row = add(steps, el('div', 'guide-step text-only'));

    add(row, el('span', 'guide-number', String(number++)));
    return label(row, 'body guide-text', text);
  };

  if (secureAvailable()) {
    const secure = step(T('The secure page (https) keeps it on by itself:', 'A página segura (https) mantém-no ligado sozinha:', 'La página segura (https) la mantiene encendida sola:', 'La page sécurisée (https) le garde allumé toute seule :', 'Die sichere Seite (https) lässt ihn von selbst an:', 'La pagina sicura (https) lo tiene acceso da sola:'));

    button(secure, 'primary small-text guide-action', T('Use the secure page (https)', 'Usar a página segura (https)', 'Usar la página segura (https)', 'Utiliser la page sécurisée (https)', 'Sichere Seite (https) nutzen', 'Usa la pagina sicura (https)'), secureGuide);
  }
  step(T('On the iPhone: Settings › Display & Brightness › Auto-Lock › Never.', 'No iPhone: Definições › Ecrã e brilho › Bloqueio automático › Nunca.', 'En el iPhone: Ajustes › Pantalla y brillo › Bloqueo automático › Nunca.', 'Sur l\'iPhone : Réglages › Luminosité et affichage › Verrouillage automatique › Jamais.', 'Am iPhone: Einstellungen › Anzeige & Helligkeit › Automatische Sperre › Nie.', 'Sull\'iPhone: Impostazioni › Schermo e luminosità › Blocco automatico › Mai.'));
  label(panel, 'small muted center', T('Low Power Mode locks the iPhone after 30 s anyway: turn it off or keep the phone charging.', 'Com o Modo de poupança de energia o iPhone bloqueia sempre ao fim de 30 s: desliga-o ou deixa o telemóvel a carregar.', 'Con el Modo de bajo consumo el iPhone se bloquea igualmente a los 30 s: desactívalo o deja el móvil cargando.', 'En mode Économie d\'énergie, l\'iPhone se verrouille quand même après 30 s : désactivez-le ou laissez le téléphone en charge.', 'Im Stromsparmodus sperrt das iPhone trotzdem nach 30 s: schalte ihn aus oder lade das Handy.', 'Con il Risparmio energetico l\'iPhone si blocca comunque dopo 30 s: disattivalo o tieni il telefono in carica.'));

  const row = add(panel, el('div', 'modal-buttons'));

  button(row, 'soft', T('Close', 'Fechar', 'Cerrar', 'Fermer', 'Schließen', 'Chiudi'), alertClose);
}

// A small grey line under a settings row's title
function addRowNote(insideRow, text) {
  const row = insideRow ? insideRow.closest('.row') : null;

  if (row !== null) {
    row.classList.add('with-note');
    label(row.querySelector('.row-title'), 'small muted row-note', text);
  }
}

function addKeepOnRow(list) {
  const input = addSwitch(list, T('Keep the screen on', 'Manter o ecrã sempre ligado', 'Pantalla siempre encendida', 'Garder l\'écran allumé', 'Bildschirm immer an', 'Schermo sempre acceso'), config.keep_on !== 0, keepOnSwitchCb);
  const row = input.closest('.row');
  const note = label(row.querySelector('.row-title'), 'small muted row-note', '');
  const state = add(note, el('span', '', ''));

  state.id = 'awake-state';
  row.classList.add('with-note');
  if (isAppleTouch() && !window.isSecureContext) {
    const how = add(note, el('button', 'link-btn', T(' Not working?', ' Não funciona?', ' ¿No funciona?', ' Ça ne marche pas ?', ' Geht nicht?', ' Non funziona?')));

    how.type = 'button';
    how.addEventListener('click', function () {
      clickSound();
      iphoneAwakeGuide();
    });
  }
  paintWake();
}

function fullscreenSwitchCb(event) {
  config.fullscreen = event.target.checked ? 1 : 0;
  storeSaveConfig();
  // The switch tap itself is the gesture the browser needs
  if (config.fullscreen !== 0) {
    enterFullscreen();
  } else {
    exitFullscreen();
  }
}

let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', function (event) {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (typeof currentScreen !== 'undefined' && currentScreen === SCREEN_SETTINGS) {
    go(SCREEN_SETTINGS);
  }
});

window.addEventListener('appinstalled', function () {
  deferredInstallPrompt = null;
  if (typeof currentScreen !== 'undefined' && currentScreen === SCREEN_SETTINGS) {
    go(SCREEN_SETTINGS);
  }
});

function installAppCb() {
  if (!deferredInstallPrompt) {
    return;
  }
  clickSound();
  const promptEvent = deferredInstallPrompt;

  deferredInstallPrompt = null;
  promptEvent.prompt();
  promptEvent.userChoice.catch(noop).then(function () {
    if (typeof currentScreen !== 'undefined' && currentScreen === SCREEN_SETTINGS) {
      go(SCREEN_SETTINGS);
    }
  });
}

// "Always fullscreen": iPhone Safari has no fullscreen for pages, only the home screen icon
function addFullscreenRow(list) {
  if (deferredInstallPrompt && !runningStandalone()) {
    const control = addRow(list, T('Install app', 'Instalar app', 'Instalar app', 'Installer l\'app', 'App installieren', 'Installa app'));
    const row = control.parentNode;

    row.classList.add('with-note');
    label(row.querySelector('.row-title'), 'small muted row-note', T('Run fullscreen without browser bars', 'Abrir em ecrã inteiro sem barras do browser', 'Abrir a pantalla completa sin barras', 'Ouvrir en plein écran sans barres', 'Vollbild ohne Browserleisten öffnen', 'Apri a schermo intero senza barre'));
    button(control, 'primary small-btn', T('Install', 'Instalar', 'Instalar', 'Installer', 'Installieren', 'Installa'), installAppCb);
  }

  if (isAppleTouch() && !fullscreenSupported()) {
    if (runningStandalone()) {
      return;
    }

    const control = addRow(list, T('Fullscreen', 'Ecrã inteiro', 'Pantalla completa', 'Plein écran', 'Vollbild', 'Schermo intero'));
    const row = control.parentNode;

    row.classList.add('with-note');
    label(row.querySelector('.row-title'), 'small muted row-note', T('Add to the Home Screen', 'Adicionar ao ecrã principal', 'Añadir a pantalla de inicio', 'Ajouter à l\'écran d\'accueil', 'Zum Home-Bildschirm', 'Aggiungi alla Home'));
    button(control, 'soft small-btn', T('How?', 'Como?', '¿Cómo?', 'Comment ?', 'Wie?', 'Come?'), function () {
      clickSound();
      homeScreenGuide();
    });
    return;
  }

  const input = addSwitch(list, T('Always fullscreen', 'Abrir sempre em ecrã inteiro', 'Siempre pantalla completa', 'Toujours en plein écran', 'Immer Vollbild', 'Sempre a schermo intero'), config.fullscreen !== 0, fullscreenSwitchCb);

  if (!fullscreenSupported() && !runningStandalone()) {
    const row = input.closest('.row');

    row.classList.add('with-note');
    label(row.querySelector('.row-title'), 'small muted row-note', T('On iPhone: Share, then Add to Home Screen.', 'No iPhone: Partilhar e depois Adicionar ao ecrã principal.', 'En iPhone: Compartir y Añadir a pantalla de inicio.', 'Sur iPhone : Partager, puis Sur l\'écran d\'accueil.', 'Auf dem iPhone: Teilen, dann Zum Home-Bildschirm.', 'Su iPhone: Condividi, poi Aggiungi a Home.'));
  }
}

function resetCb() {
  const text = account !== null
    ? T(`Everything in the account "${account.user}" is erased, on every phone: the babies' details, feeds, naps, diapers, bottles, growth, diary and photos, reminders and settings. The account itself stays.`, `É apagado tudo o que está na conta "${account.user}", em todos os telemóveis: dados dos bebés, mamadas, sestas, fraldas, biberões, crescimento, diário e fotografias, lembretes e ajustes. A conta continua a existir.`, `Se borra todo lo que hay en la cuenta "${account.user}", en todos los móviles: datos de los bebés, tomas, siestas, pañales, biberones, crecimiento, diario y fotos, recordatorios y ajustes. La cuenta sigue existiendo.`, `Tout ce qui est dans le compte « ${account.user} » est effacé, sur tous les téléphones : données des bébés, tétées, siestes, couches, biberons, croissance, journal et photos, rappels et réglages. Le compte reste.`, `Alles im Konto „${account.user}“ wird gelöscht, auf allen Handys: Babydaten, Stillen, Schläfchen, Windeln, Fläschchen, Wachstum, Tagebuch und Fotos, Erinnerungen und Einstellungen. Das Konto selbst bleibt.`, `Viene cancellato tutto ciò che c'è nell'account "${account.user}", su tutti i telefoni: dati dei bebè, poppate, sonnellini, pannolini, biberon, crescita, diario e foto, promemoria e impostazioni. L'account resta.`)
    : T('The baby\'s details, the log and the settings will be erased.', 'Os dados do bebé, os registos e os ajustes são apagados.', 'Se borrarán los datos del bebé, los registros y los ajustes.', 'Les données du bébé, le journal et les réglages seront effacés.', 'Babydaten, Protokoll und Einstellungen werden gelöscht.', 'I dati del bebè, il registro e le impostazioni verranno cancellati.');

  alertShow(MOOD_HUNGRY, T('Erase everything?', 'Apagar tudo?', '¿Borrar todo?', 'Tout effacer ?', 'Alles löschen?', 'Cancellare tutto?'), text, T('Erase', 'Apagar', 'Borrar', 'Effacer', 'Löschen', 'Cancella'), resetConfirmCb, T('Cancel', 'Cancelar', 'Cancelar', 'Annuler', 'Abbrechen', 'Annulla'), null);
}

const SETTINGS_TABS = ['all', 'babies', 'feeds', 'sound', 'screen', 'night', 'general'];
let settingsTab = 'all';

function settingsTabNames() {
  return [
    T(`All`, `Tudo`, `Todo`, `Tout`, `Alle`, `Tutto`),
    T(`Babies`, `Bebés`, `Bebés`, `Bébés`, `Babys`, `Bebè`),
    T(`Feeding`, `Alimentação`, `Alimentación`, `Alimentation`, `Ernährung`, `Alimentazione`),
    T(`Sound`, `Som`, `Sonido`, `Son`, `Ton`, `Suono`),
    T(`Screen`, `Ecrã`, `Pantalla`, `Écran`, `Bildschirm`, `Schermo`),
    T(`Night`, `Noite`, `Noche`, `Nuit`, `Nacht`, `Notte`),
    T(`General`, `Geral`, `General`, `Général`, `Allgemein`, `Generale`),
  ];
}

// The settings: "All" or six individual tabs (babies, feeds, sound, screen, night, general)
function settingsShow() {
  const root = screenRoot('settings');
  const tabs = add(root, el('div', 'segment settings-tabs'));
  const names = settingsTabNames();

  SETTINGS_TABS.forEach(function (id, i) {
    const cls = (id === 'all' ? 'settings-tab-all ' : '') + (id === settingsTab ? 'on' : '');

    button(tabs, cls.trim(), names[i], function () {
      settingsTab = id;
      clickSound();
      refresh();
    });
  });

  const list = add(root, el('div', 'settings-list'));
  const showAll = settingsTab === 'all';
  const heading = function (tabIndex) {
    if (showAll) {
      label(list, 'extras-sec-title settings-sec-title', names[tabIndex]);
    }
  };

  stepperValues = [];
  if (showAll || settingsTab === 'babies') {
    heading(1);
    addBabiesRows(list);
  }
  if (showAll || settingsTab === 'feeds') {
    heading(2);
    addStepper(list, T('Milk time reminder every', 'Hora do Leite a cada', 'Hora de la leche cada', 'Heure du lait tous les', 'Milchzeit alle', 'Ora del latte ogni'), STEPPER_FEED);
    addSwitch(list, T('Calculate time by amount fed', 'Calcular tempo pelo alimentado', 'Calcular tiempo según lo tomado', 'Calculer le délai selon la quantité', 'Zeit nach Trinkmenge berechnen', 'Calcola tempo in base alla quantità'), config.feed_adaptive !== 0, feedAdaptiveSwitchCb);
    if (config.feed_adaptive !== 0) {
      addStepper(list, T('Amount per meal', 'Quantidade por refeição', 'Cantidad por toma', 'Quantité par repas', 'Menge pro Mahlzeit', 'Quantità per poppata'), STEPPER_MEAL_ML);
      if (!isDadOnly()) {
        addStepper(list, T('Milk extracted in 30 min', 'Leite extraído em 30 min', 'Leche extraída en 30 min', 'Lait tiré en 30 min', 'Milchmenge in 30 Min.', 'Latte estratto in 30 min'), STEPPER_BREAST_ML_30);
      }
      feedAdaptiveNoteEl = label(list, 'row-note-block small muted', feedAdaptiveNoteText());
    } else {
      feedAdaptiveNoteEl = null;
    }
    if (!isDadOnly()) {
      addStepper(list, T('Switch breast after', 'Trocar de mama após', 'Cambiar de pecho tras', 'Changer de sein après', 'Seite wechseln nach', 'Cambia seno dopo'), STEPPER_SWAP);
    }
    addPushRow(list);
  }
  if (showAll || settingsTab === 'sound') {
    heading(3);
    addSwitch(list, T('Sound alerts', 'Avisos com som', 'Avisos con sonido', 'Alertes sonores', 'Töne bei Hinweisen', 'Avvisi sonori'), config.buzzer_on !== 0, buzzerSwitchCb);
    addStepper(list, 'Volume', STEPPER_VOLUME);
    addSwitch(list, T('Sound on screen tap', 'Som ao tocar no ecrã', 'Sonido al tocar', 'Son au toucher', 'Ton bei Berührung', 'Suono al tocco'), config.click_sound !== 0, clickSoundSwitchCb);
    addStepper(list, T('Lullaby', 'Canção de embalar', 'Canción de cuna', 'Berceuse', 'Schlaflied', 'Ninna nanna'), STEPPER_SONG);
  }
  if (showAll || settingsTab === 'screen') {
    heading(4);
    // "Keep the screen on" and "Screen sleeps after" side by side: both decide when the screen goes dark
    addKeepOnRow(list);
    addStepper(list, T('Screen sleeps after', 'Ecrã dorme após', 'Pantalla se apaga tras', 'Veille de l\'écran après', 'Bildschirm aus nach', 'Schermo in pausa dopo'), STEPPER_SLEEP);
    addRowNote(stepperValues[STEPPER_SLEEP], T('The app goes dark, no lock. Never while feeding.', 'A app escurece sem bloquear. Nunca a mamar.', 'La app se oscurece sin bloquear. Nunca en la toma.', 'L\'app s\'assombrit sans verrouiller. Jamais en tétée.', 'Die App wird dunkel, ohne Sperre. Nie beim Stillen.', 'L\'app si oscura senza bloccare. Mai in poppata.'));
    addSwitch(list, T('Clock on the sleeping screen', 'Relógio no ecrã a dormir', 'Reloj con la pantalla en reposo', 'Horloge écran en veille', 'Uhr bei Bildschirmruhe', 'Orologio a schermo in pausa'), config.bedside_clock !== 0, bedsideSwitchCb);

    const brightnessControl = addRow(list, T('Brightness', 'Brilho', 'Brillo', 'Luminosité', 'Helligkeit', 'Luminosità'));
    const slider = add(brightnessControl, el('input', 'slider'));

    slider.type = 'range';
    slider.min = '5';
    slider.max = '100';
    slider.value = String(config.brightness);
    slider.addEventListener('input', brightnessCb);
    slider.addEventListener('change', brightnessSaveCb);
    addStepper(list, T('Colours', 'Cores', 'Colores', 'Couleurs', 'Farben', 'Colori'), STEPPER_THEME);
    addSwitch(list, T('One-hand quick mode', 'Modo uma só mão', 'Modo una mano', 'Mode une main', 'Einhand-Modus', 'Modalità una mano'), config.one_hand !== 0, function (event) {
      config.one_hand = event.target.checked ? 1 : 0;
      storeSaveConfig();
      applyTheme();
    });
    addFullscreenRow(list);
  }
  if (showAll || settingsTab === 'night') {
    heading(5);
    addStepper(list, T('Night mode', 'Modo noite', 'Modo noche', 'Mode nuit', 'Nachtmodus', 'Modalità notte'), STEPPER_NIGHT_MODE);
    if (config.auto_night === NIGHT_SCHEDULED) {
      addStepper(list, T('Night starts at', 'Noite começa às', 'La noche empieza a las', 'La nuit commence à', 'Nacht beginnt um', 'Notte inizia alle'), STEPPER_NIGHT_START);
      addStepper(list, T('Night ends at', 'Noite acaba às', 'La noche acaba a las', 'La nuit finit à', 'Nacht endet um', 'Notte finisce alle'), STEPPER_NIGHT_END);
    }
    addSwitch(list, T('Pure black OLED (#000000)', 'Preto puro OLED (#000000)', 'Negro puro OLED (#000000)', 'Noir pur OLED (#000000)', 'Reines Schwarz OLED (#000000)', 'Nero puro OLED (#000000)'), config.night_oled !== 0, function (event) {
      config.night_oled = event.target.checked ? 1 : 0;
      storeSaveConfig();
      applyTheme();
    });
    addStepper(list, T('Night brightness', 'Brilho à noite', 'Brillo de noche', 'Luminosité la nuit', 'Helligkeit nachts', 'Luminosità notte'), STEPPER_NIGHT_BRIGHTNESS);
    addSwitch(list, T('Silent alerts at night', 'Avisos sem som à noite', 'Avisos sin sonido de noche', 'Alertes muettes la nuit', 'Nachts lautlose Hinweise', 'Avvisi muti di notte'), config.quiet_night !== 0, quietNightSwitchCb);
  }
  if (showAll || settingsTab === 'general') {
    heading(6);
    addStepper(list, T('Language', 'Idioma', 'Idioma', 'Langue', 'Sprache', 'Lingua'), STEPPER_LANGUAGE);
    addStepper(list, T(`Country`, `País`, `País`, `Pays`, `Land`, `Paese`), STEPPER_COUNTRY);
    label(list, 'small muted settings-note', countryNote());
    if (!isDadOnly()) {
      addSwitch(list, T('Include Dad in daily messages', 'Incluir mensagens para o Pai', 'Incluir mensajes para Papá', 'Inclure papa dans les messages', 'Nachrichten für Papa einbeziehen', 'Includi messaggi per il Papà'), config.dad_messages !== 0, function (event) {
        config.dad_messages = event.target.checked ? 1 : 0;
        storeSaveConfig();
        clickSound();
      });
    }
    const dadOnlySwitch = addSwitch(list, T('Single male parenting (Dad mode)', 'Parentalidade única masculina (Modo Pai)', 'Paternidad única masculina (Modo Papá)', 'Parentalité solo masculine (Mode Papa)', 'Alleinerziehender Vater (Papa-Modus)', 'Genitorialità singola maschile (Modalità Papà)'), config.dad_only !== 0, function (event) {
      const next = event.target.checked ? 1 : 0;

      if (next === 1 && feedActive()) {
        event.target.checked = false;
        toast(T('Finish the active feed first.', 'Termina primeiro a mamada ativa.', 'Termina primero la toma activa.', 'Terminez d\'abord la tétée en cours.', 'Beende zuerst das laufende Stillen.', 'Termina prima la poppata attiva.'));
        return;
      }
      config.dad_only = next;
      if (next === 1) {
        config.dad_messages = 1;
      }
      storeSaveConfig();
      clickSound();
      applyTheme();
      settingsRefresh();
    });

    addRowNote(dadOnlySwitch.closest('.row').querySelector('.row-control'), T('Hides breastfeeding and adapts all messages to Dad. Turn off anytime to revert to Mum.', 'Oculta as mamadas e adapta todas as mensagens ao Pai. Desativa quando quiseres para reverter para a Mãe.', 'Oculta la lactancia y adapta los mensajes a Papá. Desactívalo para volver a Mamá.', 'Masque l\'allaitement et adapte les messages à Papa. Désactivez pour revenir à Maman.', 'Blendet Stillen aus und passt Nachrichten an Papa an. Zum Zurücksetzen einfach ausschalten.', 'Nasconde l\'allattamento e adatta i messaggi al Papà. Disattiva per tornare alla Mamma.'));
    addClockFormatRow(list);
    const tempControl = addRow(list, T('Temperature unit', 'Unidade temperatura', 'Unidad temperatura', 'Unité température', 'Temperatureinheit', 'Unità temperatura'));
    const tempSeg = add(tempControl, el('div', 'segment clock-fmt-seg'));

    button(tempSeg, config.temp_unit === 1 ? '' : 'on', '°C', function () {
      if (config.temp_unit === 0) {
        return;
      }
      config.temp_unit = 0;
      storeSaveConfig();
      clickSound();
      settingsRefresh();
    });
    button(tempSeg, config.temp_unit === 1 ? 'on' : '', '°F', function () {
      if (config.temp_unit === 1) {
        return;
      }
      config.temp_unit = 1;
      storeSaveConfig();
      clickSound();
      settingsRefresh();
    });
    addVoicePackRow(list);
    addHotwordRow(list);
    addAccountRow(list);

    const backupControl = addRow(list, T('Backup & restore', 'Backup e restauro', 'Copia y restauración', 'Sauvegarde', 'Backup & Restore', 'Backup e ripristino'));

    button(backupControl, 'soft small-btn', T('Export', 'Exportar', 'Exportar', 'Exporter', 'Export', 'Esporta'), function () {
      clickSound();
      if (typeof backupExport === 'function') {
        backupExport();
      }
    });
    button(backupControl, 'soft small-btn', T('Import', 'Importar', 'Importar', 'Importer', 'Import', 'Importa'), function () {
      clickSound();
      if (typeof backupImportPrompt === 'function') {
        backupImportPrompt();
      }
    });

    const resetControl = addRow(list, T('Start over', 'Recomeçar do início', 'Empezar de nuevo', 'Tout recommencer', 'Neu beginnen', 'Ricomincia'));

    button(resetControl, 'accent small-btn', T('Erase', 'Apagar', 'Borrar', 'Effacer', 'Löschen', 'Cancella'), resetCb);
  }
  loadScreen(root, 3);
}

// ---------------------------------------------------------------- Wizard

const YEAR_FIRST = 2020;
const YEAR_COUNT = 21;
const STEP_COUNT = 8;
const STEP_LANGUAGE = 0;
const STEP_WELCOME = 1;
// Parenting mode asked on the first baby's setup (reversible anytime in Settings)
const STEP_PARENT = 2;
// Country: vaccine schedule and Mother's/Father's Day (Portugal unless changed)
const STEP_COUNTRY = 3;
const STEP_GENDER = 4;
const STEP_NAME = 5;
const STEP_BIRTH = 6;
const STEP_BUZZER = 7;
const STEP_DONE = 8;
// After the birth date of a new baby: "Add another baby?" (asked again until "No")
const STEP_MORE = 9;
let wizardCreating = false;
let wizardEditing = false;
let wizardEditBackup = null;
const EDIT_STEPS = [STEP_GENDER, STEP_NAME, STEP_BIRTH];

let currentStep = STEP_LANGUAGE;
let nameInput = null;
let selDay = null;
let selMonth = null;
let selYear = null;
let errorLabel = null;

function backLabel() {
  return T('Back', 'Voltar', 'Atrás', 'Retour', 'Zurück', 'Indietro');
}

function backCb() {
  clickSound();
  if (wizardEditing) {
    if (currentStep === STEP_GENDER) {
      if (wizardEditBackup !== null) {
        Object.assign(config, wizardEditBackup);
        applyTheme();
      }
      wizardEditing = false;
      wizardEditBackup = null;
      keepAwake(false);
      go(SCREEN_SETTINGS);
      return;
    }
    showStep(currentStep - 1);
    return;
  }
  if (currentStep === STEP_MORE || currentStep === STEP_BUZZER && wizardCreating) {
    showStep(currentStep === STEP_MORE ? STEP_BIRTH : STEP_MORE);
    return;
  }
  if (currentStep > STEP_LANGUAGE) {
    showStep(currentStep - 1);
  }
}

const LANG_FLAGS = ['GB', 'PT', 'ES', 'FR', 'DE', 'IT'];

function wizardStepText() {
  if (wizardEditing) {
    const idx = Math.max(0, EDIT_STEPS.indexOf(currentStep)) + 1;
    const total = EDIT_STEPS.length;

    return T(`Step ${idx} of ${total}`, `Passo ${idx} de ${total}`, `Paso ${idx} de ${total}`, `Étape ${idx} sur ${total}`, `Schritt ${idx} von ${total}`, `Passo ${idx} di ${total}`);
  }
  if (currentStep === STEP_DONE) {
    return T('All set!', 'Tudo pronto!', '¡Todo listo!', 'Tout est prêt !', 'Alles bereit!', 'Tutto pronto!');
  }
  if (currentStep === STEP_MORE) {
    return T('Twins / siblings', 'Gémeos / irmãos', 'Gemelos / hermanos', 'Jumeaux / fratrie', 'Zwillinge', 'Gemelli');
  }
  const n = Math.min(currentStep + 1, STEP_COUNT);

  return T(`Step ${n} of ${STEP_COUNT}`, `Passo ${n} de ${STEP_COUNT}`, `Paso ${n} de ${STEP_COUNT}`, `Étape ${n} sur ${STEP_COUNT}`, `Schritt ${n} von ${STEP_COUNT}`, `Passo ${n} di ${STEP_COUNT}`);
}

function wizardHalo(parent, wide) {
  const halo = add(parent, el('div', 'wizard-halo' + (wide ? ' wide' : '')));

  maskIcon(halo, 'art_sparkle', 'halo-sparkle twinkle').style.cssText += 'left:-10px;top:6px';
  maskIcon(halo, 'art_sparkle', 'halo-sparkle twinkle').style.cssText += 'right:-10px;bottom:10px;animation-delay:0.8s';
  return halo;
}

function stepBase(title, withNext) {
  const root = screenRoot('wizard');

  // Soft pastel sky backdrop behind every setup step
  const sky = add(root, el('div', 'wizard-sky'));

  image(sky, 'art_cloud', 'art w-cloud-l bob-slow');
  image(sky, 'art_cloud', 'art w-cloud-r bob-slow');
  maskIcon(sky, 'art_sparkle', 'sparkle twinkle').style.cssText += 'left:22%;top:18px';
  maskIcon(sky, 'art_sparkle', 'sparkle twinkle').style.cssText += 'right:20%;top:12px;animation-delay:0.9s';

  const top = add(root, el('div', 'wizard-top'));

  add(top, el('span', 'wizard-step-pill', wizardStepText()));

  const body = add(root, el('div', 'wizard-body'));
  const panel = pop(add(body, el('div', 'wizard-card')), 20);

  if (title !== null) {
    label(panel, 'title center wizard-title', title);
  }

  const foot = add(root, el('div', 'wizard-foot'));
  const nextText = wizardEditing && currentStep === STEP_BIRTH
    ? T('Save', 'Guardar', 'Guardar', 'Valider', 'Speichern', 'Salva')
    : T('Next', 'Seguinte', 'Siguiente', 'Suivant', 'Weiter', 'Avanti');

  if (withNext) {
    if (wizardEditing || currentStep > STEP_LANGUAGE) {
      button(foot, 'soft foot-btn', backLabel(), backCb);
    } else {
      add(foot, el('div', 'foot-btn spacer'));
    }
    button(foot, 'primary foot-btn', nextText, nextCb);
  } else if ((wizardEditing || currentStep > STEP_LANGUAGE) && currentStep !== STEP_DONE) {
    button(foot, 'soft foot-btn', wizardEditing && currentStep === STEP_GENDER ? wordCancel() : backLabel(), backCb);
  }

  const dots = add(root, el('div', 'dots'));
  const totalDots = wizardEditing ? EDIT_STEPS.length : STEP_COUNT;
  const activeDot = wizardEditing
    ? Math.max(0, EDIT_STEPS.indexOf(currentStep))
    : (currentStep === STEP_MORE ? STEP_BIRTH : Math.min(currentStep, STEP_COUNT - 1));

  for (let i = 0; i < totalDots; i++) {
    const cls = i === activeDot ? 'dot now' : (i < activeDot ? 'dot on' : 'dot');

    add(dots, el('span', cls));
  }
  wizardMuteButton(root);
  return { root: root, body: panel };
}

// Corner switch on every setup page: silences the taps and tunes (and the sound alerts, the same
// setting the "Sound alerts?" page asks for)
function wizardMuteButton(root) {
  const muted = config.buzzer_on === 0;
  const node = button(root, 'soft round wizard-mute' + (muted ? ' muted' : ''), undefined, wizardMuteCb);

  node.appendChild(icon(muted ? 'mute' : 'bell'));
  node.setAttribute('aria-label', muted
    ? T(`Turn sounds on`, `Ligar os sons`, `Activar los sonidos`, `Activer les sons`, `Töne einschalten`, `Attiva i suoni`)
    : T(`Silence sounds`, `Silenciar os sons`, `Silenciar los sonidos`, `Couper les sons`, `Töne stumm schalten`, `Silenzia i suoni`));
  node.setAttribute('aria-pressed', muted ? 'true' : 'false');
}

function wizardMuteCb(event) {
  const muted = config.buzzer_on !== 0;

  config.buzzer_on = muted ? 0 : 1;
  buzzerStop();
  if (!muted) {
    clickSound();
  }

  const node = event.currentTarget;
  const root = node.parentNode;

  node.remove();
  wizardMuteButton(root);
  toast(muted
    ? T(`Sounds off`, `Sons desligados`, `Sonidos desactivados`, `Sons coupés`, `Töne aus`, `Suoni disattivati`)
    : T(`Sounds on`, `Sons ligados`, `Sonidos activados`, `Sons activés`, `Töne an`, `Suoni attivati`));
}

function languageCb(index) {
  return function () {
    config.language = index;
    config.lang_chosen = 1;
    clickSound();
    showStep(STEP_WELCOME);
  };
}

function buildLanguage() {
  const base = stepBase(null, false);

  add(base.body, el('span', 'wizard-brand', 'Baby Feed Care'));

  const halo = wizardHalo(base.body, true);

  image(halo, 'art_boy_happy', 'art face bob');
  image(halo, 'art_girl_happy', 'art face bob');
  label(base.body, 'title center wizard-title', 'Language · Idioma');
  label(base.body, 'small muted center wizard-sub', 'Choose your language · Escolhe o idioma');

  const grid = add(base.body, el('div', 'language-grid'));

  for (let i = 0; i < LANG_COUNT; i++) {
    const node = button(grid, (langCurrent() === i ? 'primary' : 'soft') + ' lang-btn', undefined, languageCb(i));

    node.insertAdjacentHTML('beforeend', flagSvg(LANG_FLAGS[i]));
    add(node, el('span', '', LANG_NAMES[i]));
  }
  loadScreen(base.root, -1);
}

function countryCb(code) {
  return function () {
    config.country = code;
    clickSound();
    showStep(STEP_GENDER);
  };
}

function countryTitle() {
  return T(`Where do you live?`, `Onde vivem?`, `¿Dónde vivís?`, `Où habitez-vous ?`, `Wo wohnt ihr?`, `Dove vivete?`);
}

function parentChoiceCb(dadOnly) {
  return function () {
    config.dad_only = dadOnly ? 1 : 0;
    if (dadOnly) {
      config.dad_messages = 1;
    }
    clickSound();
    showStep(STEP_COUNTRY);
  };
}

function buildParent() {
  const base = stepBase(
    T('Who is caring for the baby?', 'Quem vai cuidar do bebé?', '¿Quién cuidará del bebé?', 'Qui s\'occupe de bébé ?', 'Wer kümmert sich ums Baby?', 'Chi si prende cura del bebè?'),
    false
  );

  label(base.body, 'small muted center wizard-sub', T(
    'You can change or revert this anytime in Settings.',
    'Podes alterar ou reverter a qualquer momento nos Ajustes.',
    'Puedes cambiarlo o revertirlo en cualquier momento en Ajustes.',
    'Modifiable ou réversible à tout moment dans les Réglages.',
    'Jederzeit in den Optionen änder- oder umkehrbar.',
    'Modificabile o reversibile in qualsiasi momento nelle Opzioni.'
  ));

  const grid = add(base.body, el('div', 'gender-grid parent-grid'));
  const mumBtn = button(grid, (isDadOnly() ? 'soft' : 'primary') + ' parent-card', undefined, parentChoiceCb(false));

  add(mumBtn, el('span', 'parent-emoji', '💗'));
  add(mumBtn, el('span', 'body', T('Mum / Parents', 'Mãe / Pais', 'Mamá / Padres', 'Maman / Parents', 'Mama / Eltern', 'Mamma / Genitori')));
  add(mumBtn, el('span', 'hint', T('Breastfeeding, bottles & daily messages', 'Mamadas, biberões e mensagens anuais', 'Pecho, biberones y mensajes diarios', 'Allaitement, biberons et messages', 'Stillen, Fläschchen & Nachrichten', 'Allattamento, biberon e messaggi')));

  const dadBtn = button(grid, (isDadOnly() ? 'primary' : 'soft') + ' parent-card', undefined, parentChoiceCb(true));

  add(dadBtn, el('span', 'parent-emoji', '💙'));
  add(dadBtn, el('span', 'body', T('Single Dad', 'Pai solo', 'Papá solo', 'Papa solo', 'Alleinerziehender Papa', 'Papà single')));
  add(dadBtn, el('span', 'hint', T('No breastfeeding · messages for Dad', 'Sem mamadas · mensagens para o Pai', 'Sin lactancia · mensajes para Papá', 'Sans allaitement · messages pour Papa', 'Ohne Stillen · Nachrichten für Papa', 'Senza allattamento · messaggi per Papà')));

  loadScreen(base.root, -1);
}

function countryNote() {
  if (isDadOnly()) {
    return T(`For the vaccine calendar and Father's Day.`, `Para o calendário de vacinas e o Dia do Pai.`, `Para el calendario de vacunas y el Día del Padre.`, `Pour le calendrier des vaccins et la fête des pères.`, `Für den Impfkalender und den Vatertag.`, `Per il calendario vaccinale e la festa del papà.`);
  }
  return T(`For the vaccine calendar and Mother's / Father's Day.`, `Para o calendário de vacinas e o Dia da Mãe / Pai.`, `Para el calendario de vacunas y el Día de la Madre / Padre.`, `Pour le calendrier des vaccins et la fête des mères / pères.`, `Für den Impfkalender und den Mutter- / Vatertag.`, `Per il calendario vaccinale e la festa della mamma / papà.`);
}

function buildCountry() {
  const base = stepBase(countryTitle(), false);

  label(base.body, 'small muted center wizard-sub', countryNote());

  const grid = add(base.body, el('div', 'country-grid'));

  for (const code of COUNTRY_ORDER) {
    const node = button(grid, (config.country === code ? 'primary' : 'soft') + ' country-btn', undefined, countryCb(code));

    node.insertAdjacentHTML('beforeend', flagSvg(code));
    add(node, el('span', '', countryName(code)));
  }
  loadScreen(base.root, -1);
}

function genderCb(gender) {
  return function () {
    config.gender = gender;
    applyTheme();
    clickSound();
    showStep(STEP_NAME);
  };
}

function genderCard(parent, gender, art_name, text, background, color) {
  const node = button(parent, 'gender-card', undefined, genderCb(gender));

  node.style.background = background;
  image(node, art_name, 'art face');

  const caption = label(node, 'title', text);

  caption.style.color = color;
}

function buildGender() {
  const base = stepBase(T('Boy or girl?', 'É menino ou menina?', '¿Niño o niña?', 'Garçon ou fille ?', 'Junge oder Mädchen?', 'Maschio o femmina?'), false);

  label(base.body, 'small muted center wizard-sub', T('The colours adapt automatically — you can change them anytime.', 'As cores adaptam-se automaticamente — podes mudar quando quiseres.', 'Los colores se adaptan solos — puedes cambiarlos cuando quieras.', 'Les couleurs s\'adaptent — vous pourrez les changer à tout moment.', 'Die Farben passen sich an — jederzeit änderbar.', 'I colori si adattano da soli — puoi cambiarli quando vuoi.'));

  const grid = add(base.body, el('div', 'gender-grid'));

  genderCard(grid, GENDER_BOY, 'art_boy_happy', T('Boy', 'Menino', 'Niño', 'Garçon', 'Junge', 'Maschio'), '#D3E6FD', '#2D4563');
  genderCard(grid, GENDER_GIRL, 'art_girl_happy', T('Girl', 'Menina', 'Niña', 'Fille', 'Mädchen', 'Femmina'), '#FFD9E6', '#5A3345');
  loadScreen(base.root, -1);
}

function nameSubmit() {
  const value = nameInput.value.trim();

  if (value.length === 0) {
    nameInput.focus();
    return;
  }
  config.name = value.slice(0, NAME_MAX_LEN);
  clickSound();
  showStep(STEP_BIRTH);
}

function nameKeyCb(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    nameSubmit();
  }
}

function buildName() {
  const base = stepBase(null, false);
  const halo = wizardHalo(base.body, false);

  image(halo, config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy', 'art face bob');
  label(base.body, 'title center wizard-title', T('Baby\'s name?', 'Como se chama?', '¿Cómo se llama?', 'Son prénom ?', 'Wie heißt es?', 'Come si chiama?'));

  const preview = add(base.body, el('span', 'wizard-preview-pill', ''));

  function paintPreview() {
    const val = nameInput.value.trim();

    preview.textContent = val
      ? T(`Hello, ${val}!`, `Olá, ${val}!`, `¡Hola, ${val}!`, `Bonjour, ${val} !`, `Hallo, ${val}!`, `Ciao, ${val}!`)
      : T('Type the baby\'s name below', 'Escreve o nome aqui em baixo', 'Escribe el nombre abajo', 'Écrivez son prénom ci-dessous', 'Gib den Namen unten ein', 'Scrivi il nome qui sotto');
  }

  const field = add(base.body, el('div', 'name-field'));

  nameInput = add(field, el('input', 'text-input'));
  nameInput.type = 'text';
  nameInput.maxLength = NAME_MAX_LEN;
  nameInput.placeholder = T('Name', 'Nome', 'Nombre', 'Prénom', 'Name', 'Nome');
  nameInput.value = config.name;
  nameInput.autocomplete = 'off';
  nameInput.autocapitalize = 'words';
  nameInput.addEventListener('keydown', nameKeyCb);
  nameInput.addEventListener('input', paintPreview);
  button(field, 'primary round ok-btn', '✓', nameSubmit);
  paintPreview();
  loadScreen(base.root, -1);
  nameInput.focus();
}

function makeSelect(parent, options, selected, className) {
  const select = add(parent, el('select', 'roller ' + (className || '')));

  for (let i = 0; i < options.length; i++) {
    const option = add(select, el('option', '', options[i]));

    option.value = String(i);
  }
  select.selectedIndex = selected;
  return select;
}

function numberOptions(first, count, pad) {
  const list = [];

  for (let i = 0; i < count; i++) {
    list.push(pad ? pad2(first + i) : String(first + i));
  }
  return list;
}

function dateSelects(parent, year, month, day) {
  const colDay = add(parent, el('div', 'wizard-date-col'));
  const colMonth = add(parent, el('div', 'wizard-date-col'));
  const colYear = add(parent, el('div', 'wizard-date-col'));

  label(colDay, 'small muted', T('Day', 'Dia', 'Día', 'Jour', 'Tag', 'Giorno'));
  label(colMonth, 'small muted', T('Month', 'Mês', 'Mes', 'Mois', 'Monat', 'Mese'));
  label(colYear, 'small muted', T('Year', 'Ano', 'Año', 'Année', 'Jahr', 'Anno'));
  selDay = makeSelect(colDay, numberOptions(1, 31, true), day - 1, 'day');
  selMonth = makeSelect(colMonth, numberOptions(1, 12, true), month - 1, 'month');
  selYear = makeSelect(colYear, numberOptions(YEAR_FIRST, YEAR_COUNT, false), clamp(year - YEAR_FIRST, 0, YEAR_COUNT - 1), 'year');
}

function readDate() {
  const year = YEAR_FIRST + selYear.selectedIndex;
  const month = selMonth.selectedIndex + 1;
  const day = selDay.selectedIndex + 1;

  return { year: year, month: month, day: day, valid: day <= clockDaysInMonth(year, month) };
}

function buildBirth() {
  const article = langIsPt() ? (config.gender === GENDER_GIRL ? 'a ' : 'o ') : '';
  const who = config.name
    ? T(`When was ${config.name} born?`, `Quando nasceu ${article}${config.name}?`, `¿Cuándo nació ${config.name}?`, `Quand est né(e) ${config.name} ?`, `Wann wurde ${config.name} geboren?`, `Quando è nato/a ${config.name}?`)
    : T('Date of birth?', 'Quando nasceu?', '¿Cuándo nació?', 'Date de naissance ?', 'Geburtsdatum?', 'Data di nascita?');
  const base = stepBase(null, true);
  const halo = wizardHalo(base.body, false);

  image(halo, config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy', 'art face');
  label(base.body, 'title center wizard-title', who);

  const row = add(base.body, el('div', 'wizard-date-labels'));

  dateSelects(row, config.birth_year, config.birth_month, config.birth_day);

  const agePill = add(base.body, el('span', 'wizard-preview-pill', ''));

  errorLabel = label(base.body, 'small primary-text center', '');

  function updateAgePreview() {
    const d = readDate();

    errorLabel.textContent = '';
    if (!d.valid) {
      agePill.textContent = dayError();
      return;
    }
    agePill.textContent = clockFormatAge(d.year, d.month, d.day);
  }

  for (const s of [selDay, selMonth, selYear]) {
    s.addEventListener('change', updateAgePreview);
  }
  updateAgePreview();
  loadScreen(base.root, -1);
}

function buzzerChoiceCb(on) {
  return function () {
    config.buzzer_on = on;
    if (on !== 0) {
      buzzerPlay(MELODY_HAPPY);
    }
    showStep(STEP_DONE);
  };
}

function buildBuzzer() {
  const base = stepBase(null, false);
  const halo = wizardHalo(base.body, false);

  image(halo, 'art_note', 'art face bob');
  label(base.body, 'title center wizard-title', T('Sound alerts?', 'Avisos com som?', '¿Avisos con sonido?', 'Alertes sonores ?', 'Töne bei Hinweisen?', 'Avvisi sonori?'));
  label(base.body, 'small muted center wizard-sub', isDadOnly()
    ? T('To remind you of Milk time and daily care.', 'Para lembrar a Hora do Leite e os cuidados diários.', 'Para recordar la hora de la leche y el cuidado diario.', 'Pour rappeler l\'heure du lait et les soins.', 'Erinnert an Milchzeit und tägliche Pflege.', 'Per ricordare l\'ora del latte e le cure.')
    : T('To remind you of Milk time and switching breasts.', 'Para lembrar a Hora do Leite e a troca de mama.', 'Para recordar la hora de la leche y el cambio de pecho.', 'Pour rappeler l\'heure du lait et le changement de sein.', 'Erinnert an Milchzeit und Seitenwechsel.', 'Per ricordare l\'ora del latte e il cambio di seno.'));

  const grid = add(base.body, el('div', 'gender-grid buzzer-grid'));

  buttonIcon(grid, 'primary buzzer-card title', 'bell', T('On', 'Ativo', 'Activado', 'Activé', 'An', 'Attivo'), buzzerChoiceCb(1));
  buttonIcon(grid, 'soft buzzer-card title', 'mute', T('Off', 'Desativo', 'Desactivado', 'Désactivé', 'Aus', 'Disattivo'), buzzerChoiceCb(0));
  loadScreen(base.root, -1);
}

function finishCb() {
  // The mum's message follows every finished setup, also when only something was changed
  mumAfterWizard = true;
  config.setup_done = 1;
  storeSaveConfig();
  applyTheme();
  applyBrightness();
  keepAwake(false);
  go(SCREEN_HOME);
}

function buildDone() {
  const base = stepBase(null, false);
  const box = add(base.body, el('div', 'done-box'));
  const halo = wizardHalo(box, false);
  const faceBox = add(halo, el('div', 'done-face'));

  mascot(faceBox, MOOD_HAPPY);
  floatUp(faceBox, 'art_heart', 3, 'hearts');

  const girl = config.gender === GENDER_GIRL;
  const name = config.name;
  const names = babies.order.map(babyInfo).map(function (info, i) {
    return babies.order[i] === babies.active ? config.name : info.name;
  }).filter(Boolean);
  const welcome = names.length > 1
    ? T(`Welcome, ${names.join(' & ')}!`, `Bem-vindos, ${names.join(' e ')}!`, `¡Bienvenidos, ${names.join(' y ')}!`, `Bienvenue, ${names.join(' et ')} !`, `Willkommen, ${names.join(' und ')}!`, `Benvenuti, ${names.join(' e ')}!`)
    : girl ? T(`Welcome, ${name}!`, `Bem-vinda, ${name}!`, `¡Bienvenida, ${name}!`, `Bienvenue, ${name} !`, `Willkommen, ${name}!`, `Benvenuta, ${name}!`) : T(`Welcome, ${name}!`, `Bem-vindo, ${name}!`, `¡Bienvenido, ${name}!`, `Bienvenue, ${name} !`, `Willkommen, ${name}!`, `Benvenuto, ${name}!`);

  label(box, 'title center', welcome);
  label(box, 'body muted center wizard-sub', T('Everything is ready for your daily care.', 'Está tudo pronto para acompanhar o vosso dia a dia.', 'Todo listo para acompañar vuestro día a día.', 'Tout est prêt pour votre quotidien.', 'Alles ist bereit für euren Alltag.', 'Tutto è pronto per accompagnare le vostre giornate.'));

  const summary = add(box, el('div', 'done-summary'));

  add(summary, el('span', 'done-chip', `${pad2(config.birth_day)}/${pad2(config.birth_month)}/${config.birth_year}`));
  add(summary, el('span', 'done-chip', clockFormatAge(config.birth_year, config.birth_month, config.birth_day)));
  add(summary, el('span', 'done-chip', config.buzzer_on !== 0
    ? T('Sound on', 'Som ativo', 'Sonido activo', 'Son activé', 'Ton an', 'Suono attivo')
    : T('Silent', 'Silencioso', 'Silencio', 'Silencieux', 'Lautlos', 'Silenzioso')));

  button(box, 'primary title start-btn', T('Start', 'Começar', 'Empezar', 'Commencer', 'Starten', 'Inizia'), finishCb);
  loadScreen(base.root, -1);
  setTimeout(function () {
    if (box.isConnected) {
      confettiPop(box, 28);
    }
  }, 180);
}

function buildWelcome() {
  const base = stepBase(null, true);
  const box = add(base.body, el('div', 'welcome-box'));

  add(box, el('span', 'wizard-brand', 'Baby Feed Care'));

  const halo = wizardHalo(box, true);

  add(halo, el('div', 'mascot bob')).appendChild(image(halo, 'art_boy_happy', 'art face'));
  add(halo, el('div', 'mascot bob')).appendChild(image(halo, 'art_girl_happy', 'art face'));
  floatUp(halo, 'art_heart', 2, 'hearts');

  label(box, 'title center wizard-title', T('Hi! Shall we meet the baby?', 'Olá! Vamos conhecer o bebé?', '¡Hola! ¿Conocemos al bebé?', 'Bonjour ! On présente bébé ?', 'Hallo! Lernen wir das Baby kennen?', 'Ciao! Presentiamo il bebè?'));
  label(box, 'small muted center wizard-sub', T('It only takes 1 minute to personalise everything for you.', 'Só precisamos de 1 minuto para preparar tudo à vossa medida.', 'Solo tarda 1 minuto en prepararlo todo a vuestra medida.', 'Une petite minute suffit pour tout préparer pour vous.', 'In nur einer Minute ist alles für euch eingerichtet.', 'Basta 1 minuto per preparare tutto su misura per voi.'));

  const highlights = add(box, el('div', 'welcome-highlights'));
  const feats = [
    ['art_heart', T('Feeds & bottles', 'Mamadas e biberões', 'Tomas y biberones', 'Tétées et biberons', 'Stillen & Fläschchen', 'Poppate e biberon')],
    ['art_diaper', T('Diapers & sleep', 'Fraldas e sono', 'Pañales y sueño', 'Couches et sommeil', 'Windeln & Schlaf', 'Pannolini e sonno')],
    ['art_star', T('Reminders & PDFs', 'Lembretes e PDFs', 'Avisos e informes', 'Rappels et PDF', 'Hinweise & Berichte', 'Avvisi e resoconti')],
  ];

  for (const [art, text] of feats) {
    const feat = add(highlights, el('div', 'welcome-feat'));

    image(feat, art);
    add(feat, el('span', '', text));
  }
  loadScreen(base.root, -1);
}

function showStep(step) {
  currentStep = step;
  switch (step) {
    case STEP_LANGUAGE: {
      buildLanguage();
      break;
    }
    case STEP_WELCOME: {
      buildWelcome();
      break;
    }
    case STEP_PARENT: {
      buildParent();
      break;
    }
    case STEP_COUNTRY: {
      buildCountry();
      break;
    }
    case STEP_GENDER: {
      buildGender();
      break;
    }
    case STEP_NAME: {
      buildName();
      break;
    }
    case STEP_BIRTH: {
      buildBirth();
      break;
    }
    case STEP_BUZZER: {
      buildBuzzer();
      break;
    }
    case STEP_DONE: {
      buildDone();
      break;
    }
    case STEP_MORE: {
      buildMore();
      break;
    }
    default: {
      break;
    }
  }
}

function dayError() {
  return T('That day does not exist in that month.', 'Esse dia não existe nesse mês.', 'Ese día no existe en ese mes.', 'Ce jour n\'existe pas ce mois-ci.', 'Diesen Tag gibt es in dem Monat nicht.', 'Quel giorno non esiste in quel mese.');
}

function nextCb() {
  clickSound();

  if (currentStep === STEP_BIRTH) {
    const date = readDate();

    if (!date.valid) {
      errorLabel.textContent = dayError();
      return;
    }
    config.birth_year = date.year;
    config.birth_month = date.month;
    config.birth_day = date.day;
    if (wizardEditing) {
      wizardEditing = false;
      wizardEditBackup = null;
      storeSaveConfig();
      applyTheme();
      keepAwake(false);
      happySound();
      go(SCREEN_SETTINGS);
      toast(T(`Baby details saved ✓`, `Dados do bebé guardados ✓`, `Datos del bebé guardados ✓`, `Infos de bébé enregistrées ✓`, `Babydaten gespeichert ✓`, `Dati del bebè salvati ✓`));
      return;
    }
    if (wizardCreating) {
      showStep(STEP_MORE);
      return;
    }
  }
  showStep(currentStep + 1);
}

function moreBabyCb(yes) {
  return function () {
    clickSound();
    if (!yes) {
      showStep(STEP_BUZZER);
      return;
    }
    // This baby is complete: keep it, then the wizard asks about the next one
    config.setup_done = 1;
    persist();
    babyAdd();
    wizardCreating = true;
  };
}

function buildMore() {
  const base = stepBase(T(`Add another baby?`, `Adicionar outro bebé?`, `¿Añadir otro bebé?`, `Ajouter un autre bébé ?`, `Weiteres Baby hinzufügen?`, `Aggiungere un altro bebè?`), false);

  label(base.body, 'small muted center wizard-sub', T(`Twins or triplets? Each baby gets its own log and timer.`, `Gémeos ou trigémeos? Cada bebé tem os seus registos e o seu cronómetro.`, `¿Gemelos o trillizos? Cada bebé tiene su registro y su cronómetro.`, `Jumeaux ou triplés ? Chaque bébé a son journal et son minuteur.`, `Zwillinge oder Drillinge? Jedes Baby hat sein eigenes Protokoll.`, `Gemelli o trigemini? Ogni bebè ha il suo registro.`));

  const grid = add(base.body, el('div', 'gender-grid'));
  const yes = button(grid, 'gender-card', undefined, moreBabyCb(true));

  yes.style.background = '#E8DEFF';

  const faces = add(yes, el('div', 'more-faces'));

  image(faces, 'art_boy_happy', 'art face');
  image(faces, 'art_girl_happy', 'art face');
  label(yes, 'title', T(`Yes`, `Sim`, `Sí`, `Oui`, `Ja`, `Sì`)).style.color = '#4A3570';

  const no = button(grid, 'gender-card', undefined, moreBabyCb(false));

  no.style.background = config.gender === GENDER_GIRL ? '#FFD9E6' : '#D3E6FD';
  image(no, config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy', 'art face');
  label(no, 'title', T(`No`, `Não`, `No`, `Non`, `Nein`, `No`)).style.color = config.gender === GENDER_GIRL ? '#5A3345' : '#2D4563';
  loadScreen(base.root, -1);
}

function wizardStart(keepValues, editOnly) {
  wizardEditing = Boolean(editOnly);
  wizardCreating = !wizardEditing && config.setup_done === 0;
  wizardEditBackup = wizardEditing ? {
    gender: config.gender,
    name: config.name,
    birth_year: config.birth_year,
    birth_month: config.birth_month,
    birth_day: config.birth_day,
  } : null;
  setTick(null);
  if (!keepValues) {
    config.name = '';
  }
  keepAwake(true);
  showStep(wizardEditing ? STEP_GENDER : STEP_LANGUAGE);
}

// ---------------------------------------------------------------- Start

function pointerDownCb() {
  triggerActivity();
  audioReady();
}

function keyDownCb() {
  triggerActivity();
  if (wantAwake() && !wakeHeld()) {
    requestWakeLock();
  }
  if (asleep) {
    wake(true);
  }
}

function sleepPointerDownCb(event) {
  event.preventDefault();
  event.stopPropagation();
  wake(true);
}

function sleepPointerUpCb() {
  sleepRelease();
}

function visibilityCb() {
  if (document.visibilityState === 'visible') {
    refreshAfterResume();
  } else {
    if (typeof sseStop === 'function') {
      sseStop();
    }
    if (feedActive()) {
      feedTick();
      feedUpdateLive(true);
      persist();
      syncNow();
    } else {
      persist();
    }
    // No listening for the name while the app is not on screen
    hotwordStop();
  }
}

function pageHideCb() {
  persist();
}

// Back from another app, the lock screen or the back/forward cache
function refreshAfterResume() {
  pushCloseShown();
  triggerActivity();
  if (wantAwake()) {
    requestWakeLock();
  }
  if (feedActive()) {
    feedTick();
    feedUpdateLive(true);
  }
  if (typeof offlineCheckUpdate === 'function') {
    offlineCheckUpdate();
  }
  if (account !== null && !account.offline) {
    syncHoldFeedAlerts(5000);
    if (typeof sseStart === 'function') {
      sseStart();
    }
  }
  syncNow();
  if (isNight() !== nightNow) {
    applyTheme();
    refresh();
  }
  applyBrightness();
  tickCb();
}

function pageShowCb(event) {
  if (event.persisted) {
    refreshAfterResume();
  }
}

function touchEndCb(event) {
  audioUnlock();
  hotwordTouch();
  fullscreenTapCb(event);
  if (wantAwake() && !wakeHeld()) {
    requestWakeLock();
  }
}

function stopPropagationCb(event) {
  event.stopPropagation();
}

function fullscreenChangeCb() {
  if (extrasRefs !== null) {
    extrasTick();
  }
}

// Forgets a running feed (sign out, start over)
function feedReset() {
  session = makeSession();
  state.live_feed = null;
  feedSnoozeSet(0);
  feedAlertSet(0);
}

function onlineCb() {
  syncNow();
}

function appStart() {
  babiesLoad();
  storeInit();
  sharedSnapshot = sharedValues();
  accountLoad();
  feedAlertLoad();
  if (!feedActive()) {
    recomputeLastFeedAll();
  }
  buzzerSetVolume(config.volume);
  feedRestore();
  if (account !== null && !account.offline) {
    syncHoldFeedAlerts(5000);
    if (typeof sseStart === 'function') {
      sseStart();
    }
  }
  applyTheme();
  applyBrightness();

  document.addEventListener('pointerdown', pointerDownCb, true);
  document.addEventListener('pointerdown', fullscreenTextFieldCb, true);
  document.addEventListener('focusin', fullscreenTextFieldCb, true);
  document.addEventListener('keydown', keyDownCb, true);
  document.addEventListener('visibilitychange', visibilityCb);
  window.addEventListener('pagehide', pageHideCb);
  window.addEventListener('pageshow', pageShowCb);
  // An empty touchstart listener lets iOS Safari show :active on buttons
  document.addEventListener('touchstart', noop, { passive: true });
  document.addEventListener('touchend', touchEndCb, { passive: true, capture: true });
  document.addEventListener('click', touchEndCb, true);
  document.addEventListener('fullscreenchange', fullscreenChangeCb);
  document.addEventListener('webkitfullscreenchange', fullscreenChangeCb);
  sleepEl.addEventListener('pointerdown', sleepPointerDownCb);
  sleepEl.addEventListener('pointerup', sleepPointerUpCb);
  sleepEl.addEventListener('pointercancel', sleepPointerUpCb);
  sleepEl.addEventListener('click', stopPropagationCb);

  // The sign-in page starts in English until a language is picked; without sign-in, the phone's
  if (config.setup_done === 0 && !config.lang_chosen) {
    config.language = loginRequired() ? 0 : detectLanguage();
  }
  if (loginRequired()) {
    loginShow();
  } else if (config.setup_done === 0) {
    wizardStart(false);
  } else {
    go(feedActive() ? SCREEN_SESSION : SCREEN_HOME);
  }

  setInterval(tickCb, 1000);
  setInterval(sleepTimerCb, 500);
  setInterval(syncPeriodicCb, SYNC_PERIOD_MS);
  window.addEventListener('online', onlineCb);
  window.addEventListener('focus', syncPeriodicCb);
  updateWakeLock();
  accountsCheck().then(function (answer) {
    if (account !== null) {
      syncNow();
      pushRestore();
    }
    // A server without accounts: nobody can sign in, so the app opens as before
    if (answer === 'no' && loginOpen) {
      loginOpen = false;
      if (config.setup_done === 0) {
        wizardStart(false);
      } else {
        go(feedActive() ? SCREEN_SESSION : SCREEN_HOME);
      }
    }
  });

  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist();
  }
  offlineStart();
}

appStart();
