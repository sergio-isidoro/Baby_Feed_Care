'use strict';

// ---------------------------------------------------------------- Voice commands (hands busy while feeding)

const MIC_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const VOICE_LANGS = ['en-GB', 'pt-PT', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'];

// The app's language, with the accent of the country when it has its own (Brazil, United States)
function voiceLang() {
  const language = langCurrent();

  if (language === 1 && config.country === 'BR') {
    return 'pt-BR';
  }
  if (language === 0 && config.country === 'US') {
    return 'en-US';
  }
  return VOICE_LANGS[language] || 'en-GB';
}
let voiceRecognizer = null;
let voiceButton = null;
// Set while listening: does what was heard so far and stops (a second tap on the microphone)
let voiceFinishNow = null;
const VOICE_QUIET_MS = 900;
// Keyboard dictation: run the command this long after the last word typed in
const VOICE_TYPE_PAUSE_MS = 1500;
const VOICE_LIMIT_MS = 9000;

function voiceSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

// ---- Language packs: recognition on the phone itself (Chrome: no internet, more reliable)

// Languages offered as "already on this phone" (the app's six, with the Brazil / US accents)
const VOICE_PACK_LANGS = ['pt-PT', 'pt-BR', 'en-GB', 'en-US', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'];

// The browser's on-device API: `available` / `install` with `processLocally` (current spec), or the
// older `availableOnDevice` / `installOnDevice`. null = only the browser's own (online) service.
function voicePackApi() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!Recognition) {
    return null;
  }
  if (typeof Recognition.available === 'function' && typeof Recognition.install === 'function') {
    return {
      status: function (lang) {
        return Recognition.available({ langs: [lang], processLocally: true });
      },
      install: function (lang) {
        return Recognition.install({ langs: [lang], processLocally: true });
      },
    };
  }
  if (typeof Recognition.availableOnDevice === 'function' && typeof Recognition.installOnDevice === 'function') {
    return {
      status: function (lang) {
        return Recognition.availableOnDevice(lang);
      },
      install: function (lang) {
        return Recognition.installOnDevice(lang);
      },
    };
  }
  return null;
}

// 'available' | 'downloadable' | 'downloading' | 'unavailable' (any failure = unavailable)
function voicePackStatus(lang) {
  const api = voicePackApi();

  if (api === null) {
    return Promise.resolve('unavailable');
  }
  return Promise.resolve().then(function () {
    return api.status(lang);
  }).then(function (status) {
    return String(status);
  }, function () {
    return 'unavailable';
  });
}

// How this phone recognises the voice, per app voice language: { lang, mode } or null (not asked).
// mode: 'edge' = the voice downloaded for the phone (Vosk, see voiceEdgeListen), 'pack' = the
// browser's language pack, 'online' = the browser's online service, 'keyboard' = the keyboard's
// own dictation (Gboard / iPhone Dictation, with the phone's own packs).
// Older saves had { lang, local }.
function voicePackChoice() {
  const all = phoneGet('voice-pack');
  const saved = all !== null && typeof all === 'object' ? all[voiceLang()] : null;

  if (!saved || typeof saved !== 'object') {
    return null;
  }

  const mode = ['pack', 'online', 'keyboard', 'edge'].indexOf(saved.mode) >= 0 ? saved.mode
    : saved.local ? 'pack' : 'online';

  return { lang: saved.lang || voiceLang(), mode: mode, local: mode === 'pack' };
}

function voicePackSave(lang, mode) {
  const all = phoneGet('voice-pack');
  const next = all !== null && typeof all === 'object' ? all : {};

  next[voiceLang()] = { lang: lang, mode: mode };
  phoneSet('voice-pack', next);
}

// A language code in the app's language ("português (Portugal)")
function voiceLangName(lang) {
  try {
    const names = new Intl.DisplayNames([VOICE_LANGS[langCurrent()]], { type: 'language' });
    const name = names.of(lang);

    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch (error) {
    return lang;
  }
}

// Where the phone's own voice packs are downloaded (used by the keyboard's dictation)
function voicePhonePackHelp() {
  if (isAppleTouch()) {
    return T(`iPhone: Settings › General › Keyboard › Enable Dictation (and the language under Dictation Languages). It is downloaded by the iPhone.`, `iPhone: Definições › Geral › Teclado › Ativar ditado (e o idioma em Idiomas do ditado). O iPhone descarrega-o sozinho.`, `iPhone: Ajustes › General › Teclado › Activar Dictado (y el idioma en Idiomas del dictado). El iPhone lo descarga solo.`, `iPhone : Réglages › Général › Clavier › Activer la dictée (et la langue dans Langues de dictée). L'iPhone la télécharge.`, `iPhone: Einstellungen › Allgemein › Tastatur › Diktierfunktion aktivieren (und die Sprache unter Diktiersprachen). Das iPhone lädt sie selbst.`, `iPhone: Impostazioni › Generali › Tastiera › Abilita dettatura (e la lingua in Lingue dettatura). L'iPhone la scarica da solo.`);
  }
  return T(`Android: Gboard settings › Voice typing › Offline speech recognition (or "Faster voice typing") › download your language. Then the 🎤 on the keyboard works without the internet.`, `Android: definições do Gboard › Escrita por voz › Reconhecimento de voz offline (ou "Escrita por voz mais rápida") › descarrega o teu idioma. Depois o 🎤 do teclado funciona sem internet.`, `Android: ajustes de Gboard › Dictado por voz › Reconocimiento de voz sin conexión (o "Dictado por voz más rápido") › descarga tu idioma. Luego el 🎤 del teclado funciona sin internet.`, `Android : paramètres de Gboard › Saisie vocale › Reconnaissance vocale hors connexion (ou « Saisie vocale plus rapide ») › téléchargez votre langue. Le 🎤 du clavier marche alors sans internet.`, `Android: Gboard-Einstellungen › Spracheingabe › Offline-Spracherkennung (oder „Schnellere Spracheingabe“) › Sprache herunterladen. Dann geht das 🎤 der Tastatur ohne Internet.`, `Android: impostazioni di Gboard › Digitazione vocale › Riconoscimento vocale offline (o "Digitazione vocale più veloce") › scarica la tua lingua. Poi il 🎤 della tastiera funziona senza internet.`);
}

// Asks how to recognise the voice: the browser's language pack (download it, or one the browser
// already has), the browser's online service, or the keyboard's dictation (the phone's own packs).
// `then(choice)` runs after a choice ({ lang, mode, local }).
function voicePackShow(then) {
  const lang = voiceLang();
  const api = voicePackApi();
  const hasRecognizer = voiceSupported();
  const others = VOICE_PACK_LANGS.filter(function (code) {
    return code !== lang;
  });

  Promise.all([voicePackStatus(lang)].concat(others.map(voicePackStatus))).then(function (statuses) {
    const panel = modal('voice-pack');
    const current = voicePackChoice();

    function chooseCb(code, mode) {
      return function () {
        voicePackSave(code, mode);
        alertClose();
        if (then) {
          then({ lang: code, mode: mode, local: mode === 'pack' });
        }
      };
    }

    function chosen(code, mode) {
      return current !== null && current.mode === mode && (mode === 'keyboard' || current.lang === code) ? ' ✓' : '';
    }

    label(panel, 'title center', T(`Voice recognition`, `Reconhecimento de voz`, `Reconocimiento de voz`, `Reconnaissance vocale`, `Spracherkennung`, `Riconoscimento vocale`));
    label(panel, 'small muted center', T(`How should this phone understand the voice?`, `Como é que este telemóvel percebe a voz?`, `¿Cómo entiende la voz este móvil?`, `Comment ce téléphone comprend-il la voix ?`, `Wie soll dieses Handy die Stimme verstehen?`, `Come capisce la voce questo telefono?`));

    const list = add(panel, el('div', 'voice-packs'));
    const own = statuses[0];
    const ready = others.filter(function (code, index) {
      return statuses[index + 1] === 'available';
    });
    const edge = voiceEdgeSupported();

    // 0. The voice downloaded for the phone: works everywhere with a microphone, no internet
    if (edge) {
      const here = voiceEdgeReady(langCurrent());
      const mb = EDGE_MODELS[langCurrent()].mb + Math.round(EDGE_LIB_MB);

      button(list, 'primary', here ? voiceEdgeTitle() + chosen(lang, 'edge')
        : T(`Download the voice for the phone (${mb} MB)`, `Descarregar a voz para o telemóvel (${mb} MB)`, `Descargar la voz para el móvil (${mb} MB)`, `Télécharger la voix pour le téléphone (${mb} Mo)`, `Stimme fürs Handy laden (${mb} MB)`, `Scarica la voce per il telefono (${mb} MB)`),
        here ? chooseCb(lang, 'edge') : function voiceEdgeGetCb() {
          if (!window.isSecureContext) {
            voiceProblem('insecure');
            return;
          }
          voiceEdgeDownload(then);
        });
      label(list, 'small muted center', T(`Runs on the phone itself, without the internet, and listens only for the app's commands.`, `Corre no próprio telemóvel, sem internet, e só ouve os comandos da app.`, `Funciona en el propio móvil, sin internet, y solo escucha las órdenes de la app.`, `Fonctionne sur le téléphone lui-même, sans internet, et n'écoute que les commandes de l'app.`, `Läuft auf dem Handy selbst, ohne Internet, und hört nur auf die Befehle der App.`, `Funziona sul telefono stesso, senza internet, e ascolta solo i comandi dell'app.`));
    }

    // 1. The browser's own language packs
    if (own === 'available') {
      button(list, edge ? 'soft' : 'primary', T(`Use the ${voiceLangName(lang)} pack`, `Usar o pacote ${voiceLangName(lang)}`, `Usar el paquete ${voiceLangName(lang)}`, `Utiliser le pack ${voiceLangName(lang)}`, `Paket ${voiceLangName(lang)} nutzen`, `Usa il pacchetto ${voiceLangName(lang)}`) + chosen(lang, 'pack'), chooseCb(lang, 'pack'));
    } else if (own === 'downloadable' || own === 'downloading') {
      button(list, edge ? 'soft' : 'primary', T(`Download ${voiceLangName(lang)}`, `Descarregar ${voiceLangName(lang)}`, `Descargar ${voiceLangName(lang)}`, `Télécharger ${voiceLangName(lang)}`, `${voiceLangName(lang)} herunterladen`, `Scarica ${voiceLangName(lang)}`), function voicePackDownloadCb() {
        voicePackSave(lang, 'pack');
        alertClose();
        voicePackInstall(lang, then);
      });
    }
    if (ready.length > 0) {
      label(list, 'small muted center', T(`Packs already in the browser:`, `Pacotes já no browser:`, `Paquetes ya en el navegador:`, `Packs déjà dans le navigateur :`, `Pakete schon im Browser:`, `Pacchetti già nel browser:`));
      for (const code of ready) {
        button(list, 'soft', voiceLangName(code) + chosen(code, 'pack'), chooseCb(code, 'pack'));
      }
    }
    if (own !== 'available' && own !== 'downloadable' && own !== 'downloading' && ready.length === 0) {
      label(list, 'small muted center', api === null
        ? T(`This browser cannot download language packs.`, `Este browser não deixa descarregar pacotes de idioma.`, `Este navegador no permite descargar paquetes de idioma.`, `Ce navigateur ne permet pas de télécharger des packs de langue.`, `Dieser Browser kann keine Sprachpakete laden.`, `Questo browser non permette di scaricare pacchetti lingua.`)
        : T(`The browser has no language pack for this phone.`, `O browser não tem pacotes de idioma para este telemóvel.`, `El navegador no tiene paquetes de idioma para este móvil.`, `Le navigateur n'a pas de pack de langue pour ce téléphone.`, `Der Browser hat kein Sprachpaket für dieses Handy.`, `Il browser non ha pacchetti lingua per questo telefono.`));
    }

    // 2. The keyboard's dictation: the phone's own packs (works where the browser has none)
    button(list, edge || own === 'available' || own === 'downloadable' || own === 'downloading' ? 'soft' : 'primary',
      T(`Keyboard dictation (phone's packs)`, `Ditado do teclado (pacotes do telemóvel)`, `Dictado del teclado (paquetes del móvil)`, `Dictée du clavier (packs du téléphone)`, `Tastatur-Diktat (Pakete des Handys)`, `Dettatura della tastiera (pacchetti del telefono)`) + chosen(lang, 'keyboard'), chooseCb(lang, 'keyboard'));
    label(list, 'small muted center', voicePhonePackHelp());

    // 3. The browser's online service
    if (hasRecognizer) {
      button(list, 'surface', T(`Browser's online service`, `Serviço online do browser`, `Servicio en línea del navegador`, `Service en ligne du navigateur`, `Online-Dienst des Browsers`, `Servizio online del browser`) + chosen(lang, 'online'), chooseCb(lang, 'online'));
    }
    // Frees the space of the downloaded voice
    if (edge && voiceEdgeAny()) {
      button(list, 'surface small-text', T(`Erase the voice from the phone`, `Apagar a voz do telemóvel`, `Borrar la voz del móvil`, `Effacer la voix du téléphone`, `Stimme vom Handy löschen`, `Cancella la voce dal telefono`), function voiceEdgeEraseCb() {
        voiceEdgeErase();
        alertClose();
        refresh();
      });
    }
  });
}

// Downloads the pack (needs the tap that chose it), then listens; meanwhile the online service is used
function voicePackInstall(lang, then) {
  const api = voicePackApi();

  toast(T(`Downloading the language pack… it can take a minute.`, `A descarregar o pacote de idioma… pode demorar um minuto.`, `Descargando el paquete de idioma… puede tardar un minuto.`, `Téléchargement du pack de langue… cela peut prendre une minute.`, `Sprachpaket wird geladen… das kann eine Minute dauern.`, `Scarico il pacchetto lingua… può volerci un minuto.`));
  Promise.resolve().then(function () {
    return api.install(lang);
  }).then(function (ok) {
    if (ok === false) {
      throw new Error('refused');
    }
    toast(T(`Language pack ready.`, `Pacote de idioma pronto.`, `Paquete de idioma listo.`, `Pack de langue prêt.`, `Sprachpaket bereit.`, `Pacchetto lingua pronto.`));
    if (then) {
      then({ lang: lang, mode: 'pack', local: true });
    }
  }).catch(function () {
    voicePackSave(lang, 'online');
    toast(T(`The pack could not be downloaded: the online service will be used.`, `Não foi possível descarregar o pacote: vou usar o serviço online.`, `No se pudo descargar el paquete: se usará el servicio en línea.`, `Le pack n'a pas pu être téléchargé : le service en ligne sera utilisé.`, `Das Paket konnte nicht geladen werden: der Online-Dienst wird genutzt.`, `Impossibile scaricare il pacchetto: userò il servizio online.`));
  });
}

// The choice for this listen: a chosen pack only while it is really on the phone
function voicePackForListen() {
  const choice = voicePackChoice();

  if (choice === null || choice.mode !== 'pack') {
    return Promise.resolve({ lang: choice !== null ? choice.lang : voiceLang(), mode: 'online', local: false });
  }
  return voicePackStatus(choice.lang).then(function (status) {
    if (status === 'available') {
      return choice;
    }
    if (status === 'downloading') {
      toast(T(`The pack is still downloading: using the online service.`, `O pacote ainda está a descarregar: uso o serviço online.`, `El paquete aún se descarga: uso el servicio en línea.`, `Le pack se télécharge encore : service en ligne.`, `Das Paket lädt noch: Online-Dienst wird genutzt.`, `Il pacchetto si sta ancora scaricando: uso il servizio online.`));
    }
    return { lang: choice.lang, mode: 'online', local: false };
  });
}

// Settings › General: how the voice is recognised on this phone
function addVoicePackRow(list) {
  const choice = voicePackChoice();
  const control = addRow(list, T(`Voice recognition`, `Reconhecimento de voz`, `Reconocimiento de voz`, `Reconnaissance vocale`, `Spracherkennung`, `Riconoscimento vocale`));
  let text = T(`Choose`, `Escolher`, `Elegir`, `Choisir`, `Wählen`, `Scegli`);

  if (choice !== null && choice.mode === 'edge') {
    text = T(`On the phone`, `No telemóvel`, `En el móvil`, `Sur le téléphone`, `Auf dem Handy`, `Sul telefono`);
  } else if (choice !== null && choice.mode === 'pack') {
    text = voiceLangName(choice.lang);
  } else if (choice !== null && choice.mode === 'keyboard') {
    text = T(`Keyboard`, `Teclado`, `Teclado`, `Clavier`, `Tastatur`, `Tastiera`);
  } else if (choice !== null) {
    text = T(`Online`, `Online`, `En línea`, `En ligne`, `Online`, `Online`);
  }
  button(control, 'soft small-btn', text, function voicePackRowCb() {
    voicePackShow(function () {
      refresh();
    });
  });
}

// ---- Voice on the phone (edge): Vosk, Kaldi speech recognition in WebAssembly, downloaded once
// (library + one small model of the app's language) and kept in this phone's storage. It listens
// only for the command words (a grammar), works without the internet and without the browser's
// speech service. The model is stored extracted by the library itself (IndexedDB "/vosk").
const EDGE_LIB_URL = 'https://cdn.jsdelivr.net/npm/vosk-browser@0.0.8/dist/vosk.js';
const EDGE_LIB_MB = 5.8;
const EDGE_MODEL_BASE = 'https://ccoreilly.github.io/vosk-browser/models/';
// One small model per app language (en, pt, es, fr, de, it); mb = download size
const EDGE_MODELS = [
  { file: 'vosk-model-small-en-us-0.15.tar.gz', mb: 41 },
  { file: 'vosk-model-small-pt-0.3.tar.gz', mb: 32 },
  { file: 'vosk-model-small-es-0.3.tar.gz', mb: 34 },
  { file: 'vosk-model-small-fr-pguyot-0.3.tar.gz', mb: 46 },
  { file: 'vosk-model-small-de-0.15.tar.gz', mb: 46 },
  { file: 'vosk-model-small-it-0.4.tar.gz', mb: 34 },
];
const EDGE_DB = 'baby-feed-care-voice';
// The only words the engine listens for, as each language writes them (accents kept: they are the
// model's words). Each phrase matches a command in VOICE_WORDS; all were checked against the
// vocabulary of the model (words a model lacks, like Italian "cacca", are left out).
const VOICE_SAY = [
  'finish|finished|done|stop|end|that is it|pause|wait|hold on|hold|resume|continue|go on|carry on|keep going|switch|swap|change|other side|other breast|left|right|poop|poo|dirty|dirty diaper|dirty nappy|pee|wee|wet|wet diaper|wet nappy|woke|woke up|awake|wake up|is up|asleep|sleep|sleeping|nap|fell asleep|lullaby|song|music|sing|noise|white noise|sounds|shush',
  'terminar|termina|terminou|terminamos|acabar|acaba|acabou|acabamos|parar|fim|chega|já está|pausa|pausar|espera|esperar|continuar|continua|retomar|retoma|seguir|trocar|troca|troquei|mudar|muda|mudei|outra mama|outro lado|outra maminha|esquerda|esquerdo|direita|direito|direitinha|cocó|caca|fralda suja|xixi|chichi|fralda molhada|xixizinho|acordou|acordar|acordado|acordada|despertou|dormiu|dormir|dorme|adormeceu|adormecer|sesta|a dormir|canção|música|canta|cantar|embalar|ruído|ruído branco|sons|barulho',
  'terminar|termina|terminó|terminamos|acabar|acaba|acabó|parar|fin|basta|listo|ya está|pausa|pausar|espera|esperar|continuar|continúa|seguir|sigue|reanudar|reanuda|cambiar|cambia|cambio|otro pecho|otro lado|izquierda|izquierdo|derecha|derecho|caca|pañal sucio|sucio|pis|pipí|pañal mojado|mojado|despierto|despierta|despertó|se despertó|dormido|dormida|duerme|dormir|siesta|se durmió|canción|nana|música|canta|cantar|ruido|ruido blanco|sonidos',
  `terminer|terminé|terminée|fini|finie|finir|fin|arrêter|arrête|stop|c'est fini|pause|attends|attendre|attendez|reprendre|reprends|reprend|continuer|continue|changer|change|autre sein|autre côté|gauche|droite|droit|caca|selles|couche sale|pipi|couche mouillée|mouillée|réveillé|réveillée|réveil|s'est réveillé|dort|dormir|sieste|endormi|endormie|s'est endormi|berceuse|chanson|musique|chante|chanter|bruit|bruit blanc|sons`,
  'fertig|beenden|beende|ende|stopp|stop|aufhören|schluss|pause|pausieren|warte|warten|weiter|weitermachen|fortsetzen|fortfahren|wechseln|wechsel|wechsle|andere seite|andere brust|links|linke|linken|rechts|rechte|rechten|kaka|kacke|stuhl|volle windel|pipi|nass|nasse windel|pinkeln|aufgewacht|wach|aufgestanden|schläft|schlafen|eingeschlafen|schläfchen|nickerchen|schlaflied|lied|musik|singen|sing|rauschen|geräusche',
  `finito|finita|finire|fine|basta|stop|termina|terminare|terminato|ferma|abbiamo finito|pausa|aspetta|aspettare|riprendiamo|ricomincia|riprendere|continua|continuare|vai avanti|cambia|cambiare|cambio|altro seno|altro lato|sinistra|sinistro|destra|destro|pannolino sporco|sporco|pannolino bagnato|bagnato|sveglio|sveglia|svegliato|svegliata|si è svegliato|dorme|dormire|nanna|addormentato|addormentata|ninna nanna|canzone|musica|canta|cantare|rumore|rumore bianco|suoni`,
];
// Spoken numbers and measurement units so offline speech recognition detects "biberão 60 ml", "dormiu 30 minutos", etc.
const VOICE_NUMBERS = [
  'one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|twenty five|thirty|thirty five|forty|forty five|fifty|sixty|seventy|eighty|ninety|hundred|two hundred|ml|milliliters|millilitres|minute|minutes|hour|hours|half an hour|breast milk|formula',
  'um|uma|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|vinte e cinco|trinta|trinta e cinco|quarenta|quarenta e cinco|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzentos|trezentos|ml|mililitro|mililitros|minuto|minutos|hora|horas|meia hora|biberão de|leite materno|fórmula|dei|bebeu|tomou',
  'uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|ml|mililitros|minuto|minutos|hora|horas|media hora',
  'un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|trente|quarante|cinquante|soixante|soixante dix|quatre vingt|quatre vingt dix|cent|deux cents|ml|millilitres|minute|minutes|heure|heures|demi heure',
  'eins|eine|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|fünfzehn|zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig|hundert|zweihundert|ml|milliliter|minute|minuten|stunde|stunden|halbe stunde',
  'uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|quindici|venti|trenta|quaranta|cinquanta|sessanta|settanta|ottanta|novanta|cento|duecento|ml|millilitri|minuto|minuti|ora|ore|mezz ora',
];
// The later commands (stop the sound, next song, light, last feed, pages), same rules as VOICE_SAY
const VOICE_SAY_MORE = [
  `stop song|stop the song|stop music|stop the music|stop noise|stop the noise|stop sounds|music off|sound off|silence|be quiet|quiet|next song|another song|other song|change song|change the song|different song|next sound|another sound|other sound|change sound|night light|light on|turn on the light|light off|lights off|turn off the light|last feed|next feed|how long|summary|last breast|status|home|go home|go back|back|log|history|records|list|extras|settings|options|statistics|stats|charts|chart|growth|weight|height|milk|bottle|bottles|add bottle|formula|pump|pumping|reminders|vaccines|vaccine|vitamin|vitamin d|diary|photos|pictures|report|print|doctor|full history|pdf|add diaper|diaper|pee and poop|both|green|brown|yellow|liquid|soft|firm|hard|add sleep|burp|burped|snooze|fifteen more minutes|screen off|switch baby|other baby`,
  `parar canção|parar a canção|para a canção|parar música|parar a música|para a música|parar ruído|parar o ruído|parar sons|desligar o som|desliga o som|desligar a música|desliga a música|silêncio|cala|próxima canção|outra canção|canção seguinte|muda a canção|mudar a canção|próxima música|outra música|outro som|próximo som|mudar som|luz de presença|luz de noite|ligar a luz|liga a luz|acender a luz|acende a luz|luz|desligar a luz|desliga a luz|apagar a luz|apaga a luz|última mamada|próxima mamada|quanto tempo|resumo|última mama|quando mamou|ponto da situação|início|ecrã inicial|página inicial|casa|voltar|registo|registos|histórico|lista|extras|ajustes|definições|configurações|opções|estatísticas|gráficos|gráfico|crescimento|peso|altura|leite|biberão|biberões|adicionar biberão|fórmula|leite materno|bomba|tirar leite|lembretes|vacinas|vacina|vitamina|vitamina d|diário|fotos|fotografias|relatório|imprimir|médico|pediatra|história completa|histórico completo|pdf|está a dormir|já dorme|adicionar fralda|fralda|xixi e cocó|ambos|verde|castanho|amarelo|líquido|pastoso|firme|duro|adicionar sono|registar sono|arrotou|arroto|adiar|mais 15 minutos|apagar ecrã|trocar bebé|outro bebé|meia hora|uma hora|duas horas`,
  `parar canción|parar la canción|para la canción|parar música|parar la música|para la música|parar ruido|parar el ruido|apaga la música|apagar sonido|apaga el sonido|silencio|siguiente canción|otra canción|cambia la canción|cambiar canción|próxima canción|otro sonido|siguiente sonido|luz nocturna|encender la luz|enciende la luz|luz|apagar la luz|apaga la luz|última toma|próxima toma|cuánto tiempo|resumen|último pecho|inicio|pantalla inicial|casa|volver|atrás|registro|registros|historial|lista|extras|ajustes|configuración|opciones|estadísticas|gráficos|gráfico|crecimiento|peso|altura|leche|biberón|biberones|añadir biberón|fórmula|recordatorios|vacunas|vacuna|vitamina|vitamina d|diario|fotos|informe|imprimir|médico|pediatra|historial completo|pdf|añadir pañal|pañal|pis y caca|verde|líquido|pastoso|añadir sueño|eructó|posponer|15 minutos más|apagar pantalla|cambiar bebé`,
  `arrêter la chanson|arrête la chanson|arrêter la musique|arrête la musique|arrêter le bruit|arrête le bruit|coupe le son|couper le son|silence|chut|chanson suivante|autre chanson|change de chanson|changer de chanson|autre son|son suivant|veilleuse|allumer la lumière|allume la lumière|lumière|éteindre la lumière|éteins la lumière|éteins la veilleuse|combien de temps|résumé|dernier sein|accueil|maison|retour|journal|historique|liste|extras|réglages|paramètres|options|statistiques|graphique|croissance|poids|taille|lait|biberon|biberons|ajouter biberon|rappels|vaccins|vaccin|vitamine|vitamine d|carnet|photos|album|rapport|imprimer|médecin|pédiatre|historique complet|dernier repas|prochain repas|ajouter couche|couche|pipi et caca|rot|encore 15 minutes|éteindre écran|changer bébé`,
  `lied aus|musik aus|stopp musik|musik stopp|rauschen aus|ton aus|ruhe|leise|nächstes lied|anderes lied|lied wechseln|neues lied|anderes geräusch|nächstes geräusch|nachtlicht|licht an|licht|licht aus|nachtlicht aus|letztes stillen|nächstes stillen|wie lange|zusammenfassung|letzte seite|status|startseite|start|zuhause|zurück|protokoll|verlauf|liste|einträge|extras|einstellungen|optionen|statistik|statistiken|diagramm|grafik|wachstum|gewicht|größe|milch|flasche|fläschchen|erinnerungen|impfungen|impfung|vitamin|vitamin d|tagebuch|fotos|bilder|bericht|drucken|arzt|kinderarzt|ganzer verlauf|gesamter verlauf|pdf|nasse windel|volle windel|windel|bäuerchen|noch 15 minuten|bildschirm aus|baby wechseln`,
  `ferma la canzone|ferma la musica|ferma il rumore|silenzio|prossima canzone|altra canzone|cambia canzone|cambia la canzone|altro suono|suono successivo|luce notturna|luce|ultima poppata|prossima poppata|quanto tempo|riepilogo|ultimo seno|quando ha mangiato|home|inizio|schermata iniziale|casa|indietro|registro|cronologia|storico|lista|extra|impostazioni|opzioni|statistiche|grafici|grafico|crescita|peso|altezza|latte|biberon|aggiungi biberon|promemoria|vaccini|vaccino|vitamina|vitamina d|diario|foto|rapporto|resoconto|stampa|medico|pediatra|storico completo|cronologia completa|pdf|basta musica|aggiungi pannolino|pannolino|ruttino|altri 15 minuti|spegni schermo|cambia bebè`,
];
// Common words that are not commands (pronouns, "open", "show me", "go to"…), so other speech lands
// on them (or on "[unk]") instead of being pushed onto a command word ("she" heard as "shush",
// "open" as "over"); voiceMatch ignores them
const VOICE_FILLERS = [
  'she|he|it|the|a|baby|did|is|has|now|please|and|just|hello|good|morning|okay|yes|no|open|show|show me|me|go|to|play|put|turn|see|let|tell|what|when|was|my|on|of|can|you|want|i',
  'ela|ele|o|a|bebé|fez|está|agora|por|favor|e|de|sim|não|olá|bom|dia|mamã|papá|abrir|abre|abra|mostra|mostrar|mostre|ir|vai|vamos|ver|vê|põe|pôr|toca|tocar|quero|qual|foi|quando|me|os|as|ao|à|para|do|da|no|na',
  'ella|él|el|la|bebé|hizo|está|ahora|por|favor|y|de|sí|no|hola|buenos|días|abrir|abre|muestra|mostrar|ir|ve|vamos|ver|pon|poner|toca|quiero|cuál|fue|cuándo|me|lo|los|las|al|a|para|del|en',
  `elle|il|le|la|bébé|a|fait|est|maintenant|et|de|oui|non|bonjour|s'il|plaît|ouvrir|ouvre|montre|montrer|aller|va|allons|voir|mets|mettre|joue|veux|quelle|quand|était|me|moi|les|au|à|pour|du|des|en`,
  'sie|er|es|das|der|die|baby|hat|ist|jetzt|bitte|und|ja|nein|hallo|guten|morgen|öffne|öffnen|zeig|zeige|zeigen|gehe|geh|zu|zum|zur|mach|spiel|will|wann|war|was|mir|mich|den|dem|ein|eine|auf',
  'lei|lui|il|la|bambino|bambina|ha|fatto|è|adesso|per|favore|e|di|sì|no|ciao|buongiorno|apri|aprire|mostra|vai|andiamo|vedi|vedere|metti|suona|voglio|quale|quando|era|mi|i|le|al|alla|del|della|in',
];
// Loaded models, per language (a promise each; kept while the page is open)
const voiceEdgeModels = {};

function voiceEdgeSupported() {
  return typeof WebAssembly === 'object' && Boolean(window.indexedDB) && typeof Worker === 'function'
    && Boolean(window.AudioContext || window.webkitAudioContext) && typeof ReadableStream === 'function';
}

// This phone already downloaded the voice for this app language
function voiceEdgeReady(lang) {
  const done = phoneGet('voice-edge');

  return done !== null && typeof done === 'object' && done[lang] === EDGE_MODELS[lang].file;
}

function voiceEdgeAny() {
  const done = phoneGet('voice-edge');

  return done !== null && typeof done === 'object' && Object.keys(done).length > 0;
}

function voiceGrammar(lang) {
  return VOICE_SAY[lang].split('|').concat(VOICE_SAY_MORE[lang].split('|'), VOICE_NUMBERS[lang].split('|'), voiceLayerWords(lang), VOICE_FILLERS[lang].split('|'), ['[unk]']);
}

// The library file is kept in this phone's IndexedDB (works offline after the download)
function voiceEdgeDb() {
  return new Promise(function (resolve, reject) {
    const request = window.indexedDB.open(EDGE_DB, 1);

    request.onupgradeneeded = function () {
      request.result.createObjectStore('files');
    };
    request.onsuccess = function () {
      resolve(request.result);
    };
    request.onerror = function () {
      reject(request.error);
    };
  });
}

function voiceEdgeFile(key, value) {
  return voiceEdgeDb().then(function (db) {
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('files', value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('files');
      const request = value === undefined ? store.get(key) : store.put(value, key);

      request.onsuccess = function () {
        resolve(value === undefined ? request.result : value);
      };
      request.onerror = function () {
        reject(request.error);
      };
      tx.oncomplete = function () {
        db.close();
      };
    });
  });
}

// Reads a download in pieces, telling how many bytes came; `keep` returns them as a Blob
function voiceFetchProgress(url, onBytes, keep) {
  return fetch(url).then(function (response) {
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const reader = response.body.getReader();
    const parts = [];

    function pump() {
      return reader.read().then(function (step) {
        if (step.done) {
          return keep ? new Blob(parts, { type: 'application/javascript' }) : null;
        }
        if (keep) {
          parts.push(step.value);
        }
        onBytes(step.value.length);
        return pump();
      });
    }
    return pump();
  });
}

// Loads the library (from this phone, or from the internet when it is not here yet)
function voiceEdgeLib(onBytes) {
  if (window.Vosk && window.Vosk.Model) {
    return Promise.resolve(window.Vosk);
  }
  return voiceEdgeFile('vosk.js').catch(function () {
    return null;
  }).then(function (blob) {
    if (blob) {
      return blob;
    }
    return voiceFetchProgress(EDGE_LIB_URL, onBytes || noop, true).then(function (fresh) {
      return voiceEdgeFile('vosk.js', fresh).catch(function () {
        return fresh;
      });
    });
  }).then(function (blob) {
    return new Promise(function (resolve, reject) {
      const script = document.createElement('script');

      script.src = URL.createObjectURL(blob);
      script.onload = function () {
        if (window.Vosk && window.Vosk.Model) {
          resolve(window.Vosk);
        } else {
          reject(new Error('vosk'));
        }
      };
      script.onerror = function () {
        reject(new Error('vosk'));
      };
      document.head.appendChild(script);
    });
  });
}

// The model of a language, ready to listen (the first load extracts it into this phone's storage)
function voiceEdgeModel(lang) {
  if (!voiceEdgeModels[lang]) {
    voiceEdgeModels[lang] = voiceEdgeLib().then(function (Vosk) {
      return new Promise(function (resolve, reject) {
        const model = new Vosk.Model(EDGE_MODEL_BASE + EDGE_MODELS[lang].file, -1);
        const timer = setTimeout(function () {
          reject(new Error('timeout'));
        }, 180000);

        model.on('load', function (message) {
          clearTimeout(timer);
          if (message.result) {
            resolve(model);
          } else {
            reject(new Error('load'));
          }
        });
        model.on('error', function (message) {
          clearTimeout(timer);
          reject(new Error(message.error || 'error'));
        });
      });
    });
    voiceEdgeModels[lang].catch(function () {
      delete voiceEdgeModels[lang];
    });
  }
  return voiceEdgeModels[lang];
}

function voiceEdgeTitle() {
  return T(`Voice on the phone`, `Voz no telemóvel`, `Voz en el móvil`, `Voix sur le téléphone`, `Stimme auf dem Handy`, `Voce sul telefono`);
}

// Downloads the library and the model of the app's language, with a progress bar, then `then()`
function voiceEdgeDownload(then) {
  const lang = langCurrent();
  const total = (EDGE_LIB_MB + EDGE_MODELS[lang].mb) * 1048576;
  const panel = modal('voice-edge');
  let got = 0;

  label(panel, 'title center', voiceEdgeTitle());
  label(panel, 'small muted center', T(`Downloading the voice for this phone. Afterwards it works without the internet.`, `A descarregar a voz para este telemóvel. Depois funciona sem internet.`, `Descargando la voz para este móvil. Después funciona sin internet.`, `Téléchargement de la voix pour ce téléphone. Ensuite, elle marche sans internet.`, `Die Stimme wird für dieses Handy geladen. Danach geht es ohne Internet.`, `Scarico la voce per questo telefono. Dopo funziona senza internet.`));

  const bar = add(panel, el('div', 'edge-bar'));
  const fill = add(bar, el('div', 'edge-fill'));
  const status = label(panel, 'small center edge-status', '');
  const row = add(panel, el('div', 'modal-buttons'));

  function paint() {
    const share = Math.min(1, got / total);

    fill.style.width = `${Math.round(share * 100)}%`;
    status.textContent = `${(got / 1048576).toFixed(1)} / ${Math.round(total / 1048576)} MB`;
  }

  function bytes(count) {
    got += count;
    paint();
  }

  paint();
  if (navigator.storage && navigator.storage.persist) {
    // Ask the browser not to clear it when space runs low
    navigator.storage.persist().catch(noop);
  }
  voiceEdgeLib(bytes).then(function () {
    got = Math.max(got, EDGE_LIB_MB * 1048576);
    paint();
    // Fetched here for the progress bar; the engine then reads it from the browser's cache
    return voiceFetchProgress(EDGE_MODEL_BASE + EDGE_MODELS[lang].file, bytes, false);
  }).then(function () {
    got = total;
    paint();
    bar.classList.add('busy');
    status.textContent = T(`Getting it ready on the phone…`, `A preparar no telemóvel…`, `Preparándola en el móvil…`, `Préparation sur le téléphone…`, `Wird auf dem Handy vorbereitet…`, `La preparo sul telefono…`);
    return voiceEdgeModel(lang);
  }).then(function () {
    const done = phoneGet('voice-edge');
    const next = done !== null && typeof done === 'object' ? done : {};

    next[lang] = EDGE_MODELS[lang].file;
    phoneSet('voice-edge', next);
    voicePackSave(voiceLang(), 'edge');
    bar.classList.remove('busy');
    status.textContent = T(`Ready. Tap the microphone and say "left".`, `Pronto. Toca no microfone e diz "esquerda".`, `Listo. Toca el micrófono y di "izquierda".`, `Prêt. Touchez le micro et dites « gauche ».`, `Fertig. Tippe aufs Mikrofon und sag „links“.`, `Pronto. Tocca il microfono e di' "sinistra".`);
    button(row, 'primary', T(`OK`, `Ok`, `OK`, `OK`, `OK`, `OK`), function voiceEdgeDoneCb() {
      alertClose();
      if (then) {
        then({ lang: voiceLang(), mode: 'edge', local: false });
      }
    });
  }).catch(function (error) {
    bar.classList.remove('busy');
    status.textContent = T(`Could not download (${error.message}). Check the internet and try again.`, `Não foi possível descarregar (${error.message}). Vê a internet e tenta outra vez.`, `No se pudo descargar (${error.message}). Revisa internet y vuelve a intentarlo.`, `Téléchargement impossible (${error.message}). Vérifiez internet et réessayez.`, `Laden fehlgeschlagen (${error.message}). Prüfe das Internet und versuch es nochmal.`, `Download non riuscito (${error.message}). Controlla internet e riprova.`);
    button(row, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), alertClose);
  });
}

// Frees the space: the library, every model and the marks
function voiceEdgeErase() {
  hotwordStop();
  for (const key of Object.keys(voiceEdgeModels)) {
    voiceEdgeModels[key].then(function (model) {
      model.terminate();
    }, noop);
    delete voiceEdgeModels[key];
  }
  phoneSet('voice-edge', {});
  for (const name of [EDGE_DB, '/vosk']) {
    try {
      window.indexedDB.deleteDatabase(name);
    } catch (error) {
      // Nothing stored
    }
  }

  const all = phoneGet('voice-pack');

  if (all !== null && typeof all === 'object') {
    for (const key of Object.keys(all)) {
      if (all[key] && all[key].mode === 'edge') {
        delete all[key];
      }
    }
    phoneSet('voice-pack', all);
  }
  toast(T(`Voice on the phone erased.`, `Voz no telemóvel apagada.`, `Voz en el móvil borrada.`, `Voix sur le téléphone effacée.`, `Stimme auf dem Handy gelöscht.`, `Voce sul telefono cancellata.`));
}

// Listens with the voice on the phone: microphone → Web Audio → the engine (command words only)
function voiceEdgeListen(node) {
  if (voiceRecognizer !== null) {
    return;
  }
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    voiceProblem('insecure');
    return;
  }

  const lang = langCurrent();
  const AudioClass = window.AudioContext || window.webkitAudioContext;
  // Made inside the tap, so it may run on iPhone
  const context = new AudioClass();
  const trail = [];
  let stream = null;
  let recognizer = null;
  let processor = null;
  let source = null;
  let phrases = [];
  let handled = false;
  let micOpen = false;
  let quietTimer = 0;
  let limitTimer = 0;

  voiceButton = node && node.isConnected ? node : document.querySelector('.mic-btn');
  if (voiceButton !== null) {
    voiceButton.classList.add('listening');
  }

  function cleanup() {
    clearTimeout(quietTimer);
    clearTimeout(limitTimer);
    if (processor !== null) {
      processor.onaudioprocess = null;
      processor.disconnect();
    }
    if (source !== null) {
      source.disconnect();
    }
    if (stream !== null) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
    if (recognizer !== null) {
      try {
        recognizer.remove();
      } catch (error) {
        // Already gone
      }
      recognizer = null;
    }
    if (context.state !== 'closed') {
      context.close().catch(noop);
    }
  }

  const handle = {
    abort: cleanup,
  };

  function finish(problem) {
    if (handled) {
      return;
    }
    handled = true;
    if (voiceRecognizer === handle) {
      voiceFinishNow = null;
      voiceStop();
    }
    cleanup();
    if (phrases.length > 0) {
      voiceAction(phrases);
    } else if (problem === 'edge') {
      toast(T(`The voice on the phone did not start. Try again, or download it again in Settings › General.`, `A voz no telemóvel não arrancou. Tenta outra vez, ou volta a descarregá-la em Ajustes › Geral.`, `La voz en el móvil no arrancó. Inténtalo otra vez o vuelve a descargarla en Ajustes › General.`, `La voix sur le téléphone n'a pas démarré. Réessayez, ou retéléchargez-la dans Réglages › Général.`, `Die Stimme auf dem Handy startete nicht. Versuch es nochmal oder lade sie in Einstellungen › Allgemein neu.`, `La voce sul telefono non è partita. Riprova, o riscaricala in Impostazioni › Generali.`));
    } else if (problem && problem !== 'no-speech') {
      voiceProblem(problem);
    } else {
      voiceNothingHeard(micOpen, `${VOICE_LANGS[lang]} · ${voiceEdgeTitle()} · ${trail.join(' › ')}`, true);
    }
  }

  // The engine's text without "[unk]" (anything that is not a command word)
  function clean(text) {
    return String(text || '').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // The engine's last words for what it heard so far, then done (a tap, or the time limit)
  function wrapUp(why) {
    trail.push(why);
    clearTimeout(limitTimer);
    if (recognizer === null) {
      finish();
      return;
    }
    try {
      recognizer.retrieveFinalResult();
    } catch (error) {
      // Gone already
    }
    quietTimer = setTimeout(function () {
      finish(why === '9s' ? 'no-speech' : undefined);
    }, 600);
  }

  voiceRecognizer = handle;
  voiceFinishNow = function () {
    wrapUp('tap');
  };
  voiceCancelNow = function () {
    handled = true;
    if (voiceRecognizer === handle) {
      voiceFinishNow = null;
      voiceStop();
    }
    cleanup();
  };
  voiceAudioHold();
  voicePanelShow(voiceEdgeModels[lang] ? T(`Opening the microphone…`, `A abrir o microfone…`, `Abriendo el micrófono…`, `Ouverture du micro…`, `Mikrofon wird geöffnet…`, `Apro il microfono…`)
    : T(`Getting the voice ready…`, `A preparar a voz…`, `Preparando la voz…`, `Préparation de la voix…`, `Stimme wird vorbereitet…`, `Preparo la voce…`));
  Promise.all([
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }, video: false }),
    voiceEdgeModel(lang),
  ]).then(function (ready) {
    stream = ready[0];
    if (handled) {
      cleanup();
      return;
    }
    trail.push('mic');
    micOpen = true;
    recognizer = new ready[1].KaldiRecognizer(context.sampleRate, JSON.stringify(voiceGrammar(lang)));
    // Partial results only show that words come in: half-way through other speech they can be a
    // command word ("hello" → "hold"); the final result of each phrase decides
    recognizer.on('partialresult', function (message) {
      const text = clean(message.result && message.result.partial);

      if (text !== '' && !handled) {
        voicePanelHeard(text);
        if (trail.indexOf('partial') < 0) {
          trail.push('partial');
        }
      }
    });
    recognizer.on('result', function (message) {
      const text = clean(message.result && message.result.text);

      trail.push(text === '' ? 'result:-' : 'result');
      if (text === '' || handled) {
        // Only "[unk]": keep listening for a command
        return;
      }
      const combined = phrases.length > 0 ? `${phrases[0]} ${text}`.trim() : text;

      phrases = [combined];
      voicePanelHeard(combined);
      clearTimeout(quietTimer);
      if (voiceIsPrefixOnly(combined)) {
        quietTimer = setTimeout(function () {
          finish();
        }, 1600);
        return;
      }
      // A command, or words that are none (then "did not understand" names them)
      finish();
    });
    recognizer.on('error', function (message) {
      trail.push(`error:${message.error}`);
      finish('edge');
    });
    source = context.createMediaStreamSource(stream);
    processor = context.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = function (event) {
      if (recognizer !== null) {
        try {
          recognizer.acceptWaveform(event.inputBuffer);
        } catch (error) {
          // A chunk lost
        }
      }
    };
    source.connect(processor);
    // Chrome only runs the processor when it leads somewhere; it outputs silence
    processor.connect(context.destination);
    if (context.state === 'suspended') {
      context.resume().catch(noop);
    }
    voicePanelStatus(voiceListeningText());
    limitTimer = setTimeout(function () {
      wrapUp('9s');
    }, VOICE_LIMIT_MS);
  }).catch(function (error) {
    const name = error && error.name ? error.name : String(error && error.message ? error.message : error);

    trail.push(`fail:${name}`);
    finish(name === 'NotAllowedError' || name === 'SecurityError' ? 'not-allowed'
      : name === 'NotFoundError' ? 'audio-capture' : 'edge');
  });
}

// ---- Calling the baby by name (hands-free). With "Call by name" on (phone memory `hotword`), the
// voice on the phone keeps listening while the app is open and visible, but acts only after a
// baby's name: "Lia, pee" does it at once, "Lia" alone opens the panel for a command. With twins
// the name picks the baby. Words that are no name are ignored (ordinary talk does nothing).
// Each baby's name is also "taught" by voice (`hotword-words` = { babyId: [words the model heard
// for it] }), so names the model does not know still work through the words it hears instead.
let hotword = null;
let hotwordStarting = null;
let hotwordRetryAt = 0;

function hotwordOn() {
  return phoneGet('hotword') === true;
}

function hotwordWanted() {
  return hotwordOn() && config.setup_done !== 0 && !loginOpen && document.visibilityState === 'visible'
    && window.isSecureContext && Boolean(navigator.mediaDevices) && voiceEdgeSupported()
    && voiceEdgeReady(langCurrent());
}

// [{ id, name }] for every baby (the one on screen and the twins kept aside)
function hotwordBabies() {
  return babies.order.map(function (id) {
    const blob = babies.data[id];
    const name = id === babies.active ? config.name : (blob && blob.config ? blob.config.name : '');

    return { id: id, name: String(name || '').trim() };
  }).filter(function (baby) {
    return baby.name !== '';
  });
}

function hotwordLearned(id) {
  const all = phoneGet('hotword-words');

  return all !== null && typeof all === 'object' && Array.isArray(all[id]) ? all[id] : [];
}

// The words that wake it: { words: [as the model writes them], map: { plain word: baby id } }
function hotwordWords() {
  const words = [];
  const map = {};

  for (const baby of hotwordBabies()) {
    const own = baby.name.toLowerCase().split(/[\s,.;-]+/).concat(hotwordLearned(baby.id));

    for (const word of own) {
      const plain = plainText(word).replace(/[^a-z0-9]+/g, '');

      if (plain.length >= 2 && map[plain] === undefined) {
        map[plain] = baby.id;
        words.push(word);
      }
    }
  }
  return { words: words, map: map };
}

// A name in what was heard: { id, rest } (the words around the name), or null
function hotwordFind(text) {
  const map = hotwordWords().map;
  const tokens = String(text).split(/[\s,.;!?]+/).filter(Boolean);
  let id = null;
  const rest = [];

  for (const token of tokens) {
    const plain = plainText(token).replace(/[^a-z0-9]+/g, '');

    if (map[plain] !== undefined) {
      id = id === null ? map[plain] : id;
    } else {
      rest.push(token);
    }
  }
  return id === null ? null : { id: id, rest: rest.join(' ') };
}

function hotwordGrammar() {
  return JSON.stringify(voiceGrammar(hotword.lang).concat(hotwordWords().words));
}

// A recognizer for the current phase: the command words and the names, or anything (teaching)
function hotwordRecognizer(free) {
  if (hotword.recognizer !== null) {
    try {
      hotword.recognizer.remove();
    } catch (error) {
      // Gone already
    }
  }

  const grammar = free ? '' : hotwordGrammar();
  const recognizer = free ? new hotword.model.KaldiRecognizer(hotword.context.sampleRate)
    : new hotword.model.KaldiRecognizer(hotword.context.sampleRate, grammar);

  hotword.recognizer = recognizer;
  hotword.grammar = grammar;
  recognizer.on('partialresult', function (message) {
    if (hotword !== null && hotword.recognizer === recognizer && hotword.phase === 'command') {
      const found = hotwordFind(message.result && message.result.partial || '');
      const text = found !== null ? found.rest : String(message.result && message.result.partial || '').replace(/\[unk\]/g, ' ').trim();

      voicePanelHeard(text);
    }
  });
  recognizer.on('result', function (message) {
    if (hotword !== null && hotword.recognizer === recognizer) {
      hotwordResult(String(message.result && message.result.text || '').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim());
    }
  });
  return recognizer;
}

function hotwordResult(text) {
  if (hotword.phase === 'teach') {
    hotwordTeachHeard(text);
    return;
  }

  const found = hotwordFind(text);

  if (hotword.phase === 'command') {
    // The name may be said again: only the other words count
    const words = found !== null ? found.rest : text;

    if (words !== '') {
      hotwordCommandEnd(words);
    }
    return;
  }
  if (found === null) {
    // Ordinary talk, no name: nothing happens
    return;
  }
  // Called by name: the screen comes back from sleep (the app's black screen or bedside clock)
  wake(false);
  if (voiceMatch(found.rest) !== '') {
    hotwordFor(found.id);
    hotwordChime();
    voiceAction(found.rest);
  } else {
    hotwordCommand(found.id);
  }
}

function hotwordChime() {
  if (navigator.vibrate) {
    navigator.vibrate(40);
  }
  if (config.buzzer_on !== 0 && !buzzerIsPlaying()) {
    buzzerPlay(MELODY_CLICK);
  }
}

// The named baby comes on screen (twins)
function hotwordFor(id) {
  if (id !== babies.active && babies.order.indexOf(id) >= 0) {
    babySwitch(id);
  }
}

// Microphone on, engine loaded, listening for a name; resolves when listening
function hotwordStart() {
  if (hotword !== null) {
    return Promise.resolve(hotword);
  }
  if (hotwordStarting !== null) {
    return hotwordStarting;
  }
  if (!hotwordWanted()) {
    return Promise.reject(new Error('off'));
  }

  const AudioClass = window.AudioContext || window.webkitAudioContext;
  // Inside a tap it may run at once; otherwise the next tap resumes it (touchEndCb)
  const context = new AudioClass();
  const lang = langCurrent();

  if (context.state === 'suspended') {
    context.resume().catch(noop);
  }
  hotwordStarting = Promise.all([
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }, video: false }),
    voiceEdgeModel(lang),
  ]).then(function (ready) {
    hotwordStarting = null;
    if (!hotwordWanted() || lang !== langCurrent()) {
      for (const track of ready[0].getTracks()) {
        track.stop();
      }
      context.close().catch(noop);
      throw new Error('off');
    }
    hotword = { context: context, stream: ready[0], model: ready[1], lang: lang, phase: 'listen', recognizer: null, grammar: '', timer: 0, limit: 0, teach: null };
    hotword.source = context.createMediaStreamSource(hotword.stream);
    hotword.processor = context.createScriptProcessor(4096, 1, 1);
    hotword.processor.onaudioprocess = function (event) {
      if (hotword !== null && hotword.recognizer !== null) {
        try {
          hotword.recognizer.acceptWaveform(event.inputBuffer);
        } catch (error) {
          // A chunk lost
        }
      }
    };
    hotword.source.connect(hotword.processor);
    hotword.processor.connect(context.destination);
    hotwordRecognizer(false);
    hotwordPaint();
    return hotword;
  }, function (error) {
    hotwordStarting = null;
    context.close().catch(noop);
    // Not again for a minute (no prompt loop); a refused microphone is said once
    hotwordRetryAt = Date.now() + 60000;
    if (error && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
      voiceProblem('not-allowed');
    }
    throw error;
  });
  return hotwordStarting;
}

function hotwordStop() {
  if (hotword === null) {
    return;
  }

  const old = hotword;

  hotword = null;
  clearTimeout(old.timer);
  clearTimeout(old.limit);
  if (voiceRecognizer !== null && voiceRecognizer.hotword) {
    voiceFinishNow = null;
    voiceCancelNow = null;
    voiceStop();
  }
  old.processor.onaudioprocess = null;
  old.processor.disconnect();
  old.source.disconnect();
  for (const track of old.stream.getTracks()) {
    track.stop();
  }
  if (old.recognizer !== null) {
    try {
      old.recognizer.remove();
    } catch (error) {
      // Gone already
    }
  }
  old.context.close().catch(noop);
  hotwordPaint();
}

// Each second (with the screen's wake lock check): stop when it should not listen; start again
// when it should (a refused or failed start waits a minute)
function hotwordCheck() {
  if (hotword !== null) {
    if (!hotwordWanted() || hotword.lang !== langCurrent()) {
      hotwordStop();
    } else if (hotword.phase === 'listen' && hotword.grammar !== hotwordGrammar()) {
      // A name changed, a twin came or a name was taught
      hotwordRecognizer(false);
    }
  } else if (hotwordWanted() && hotwordStarting === null && Date.now() > hotwordRetryAt) {
    hotwordStart().catch(noop);
  }
}

// A tap: the browser may now run the audio it kept paused
function hotwordTouch() {
  if (hotword !== null && hotword.context.state === 'suspended') {
    hotword.context.resume().catch(noop);
  }
}

// The small green dot on the microphone buttons while it listens for a name
function hotwordPaint() {
  for (const node of document.querySelectorAll('.mic-btn')) {
    node.classList.toggle('hotword', hotword !== null);
  }
}

// "Lia" alone (or a tap on the microphone while it listens for names): the panel, then a command
function hotwordCommand(id) {
  hotwordFor(id);
  hotwordChime();
  hotword.phase = 'command';

  const handle = {
    hotword: true,
    abort: hotwordBackToListen,
  };

  voiceRecognizer = handle;
  voiceFinishNow = function () {
    try {
      hotword.recognizer.retrieveFinalResult();
    } catch (error) {
      // Gone already
    }
    clearTimeout(hotword.timer);
    hotword.timer = setTimeout(function () {
      hotwordCommandEnd('');
    }, 700);
  };
  voiceCancelNow = function () {
    hotwordCommandEnd(null);
  };
  for (const node of document.querySelectorAll('.mic-btn')) {
    node.classList.add('listening');
  }
  voicePanelShow(voiceListeningText());
  clearTimeout(hotword.limit);
  hotword.limit = setTimeout(function () {
    hotwordCommandEnd('');
  }, VOICE_LIMIT_MS);
}

function hotwordBackToListen() {
  if (hotword !== null) {
    clearTimeout(hotword.timer);
    clearTimeout(hotword.limit);
    hotword.phase = 'listen';
  }
}

// `text`: the command heard ('' = nothing, null = cancelled); back to listening for names
function hotwordCommandEnd(text) {
  hotwordBackToListen();
  if (voiceRecognizer !== null && voiceRecognizer.hotword) {
    voiceFinishNow = null;
    voiceCancelNow = null;
    voiceStop();
  }
  if (text === null) {
    return;
  }
  if (text !== '') {
    voiceAction([text]);
  } else {
    toast(T(`I heard nothing.`, `Não ouvi nada.`, `No oí nada.`, `Je n'ai rien entendu.`, `Nichts gehört.`, `Non ho sentito nulla.`));
  }
}

// ---- Teaching a name: the engine listens with no word list; what it writes for the name becomes
// that baby's wake words
function hotwordTeachShow(id) {
  const baby = hotwordBabies().find(function (one) {
    return one.id === id;
  });
  const name = baby ? baby.name : config.name;
  const panel = modal('hotword-teach');

  label(panel, 'title center', T(`Teach the name`, `Ensinar o nome`, `Enseñar el nombre`, `Apprendre le prénom`, `Namen beibringen`, `Insegnare il nome`));
  label(panel, 'body center', T(`Say "${name}" three times, with a short pause each time.`, `Diz «${name}» três vezes, com uma pequena pausa entre cada.`, `Di «${name}» tres veces, con una pausa entre cada una.`, `Dites « ${name} » trois fois, avec une petite pause à chaque fois.`, `Sag „${name}“ dreimal, jeweils mit einer kurzen Pause.`, `Di' «${name}» tre volte, con una breve pausa ogni volta.`));

  const dots = add(panel, el('div', 'teach-dots'));

  for (let i = 0; i < 3; i++) {
    add(dots, el('i'));
  }

  const status = label(panel, 'small muted center teach-status', T(`Opening the microphone…`, `A abrir o microfone…`, `Abriendo el micrófono…`, `Ouverture du micro…`, `Mikrofon wird geöffnet…`, `Apro il microfono…`));
  const row = add(panel, el('div', 'modal-buttons'));

  button(row, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), function hotwordTeachCloseCb() {
    hotwordTeachEnd(false);
    alertClose();
  });
  hotwordStart().then(function () {
    if (!panel.isConnected) {
      return;
    }
    hotwordTouch();
    hotword.phase = 'teach';
    hotword.teach = { id: id, name: name, heard: [], dots: dots, status: status, row: row, panel: panel };
    hotwordRecognizer(true);
    status.textContent = voiceListeningText();
    clearTimeout(hotword.limit);
    hotword.limit = setTimeout(function () {
      hotwordTeachEnd(true);
    }, 15000);
  }, function () {
    status.textContent = T(`The microphone did not open.`, `O microfone não abriu.`, `El micrófono no se abrió.`, `Le micro ne s'est pas ouvert.`, `Das Mikrofon ging nicht an.`, `Il microfono non si è aperto.`);
  });
}

// Words that can never be a name: commands and the common words
function hotwordUsable(word) {
  const plain = plainText(word).replace(/[^a-z0-9]+/g, '');
  const fillers = VOICE_FILLERS[hotword.lang].split('|').map(function (one) {
    return plainText(one);
  });

  return plain.length >= 2 && voiceMatch(word) === '' && fillers.indexOf(plain) < 0;
}

function hotwordTeachHeard(text) {
  const teach = hotword.teach;

  if (teach === null || text === '') {
    return;
  }

  const words = text.split(' ').filter(hotwordUsable);

  if (words.length === 0) {
    return;
  }
  teach.heard.push(words);
  for (let i = 0; i < teach.dots.children.length; i++) {
    teach.dots.children[i].classList.toggle('on', i < teach.heard.length);
  }
  teach.status.textContent = `«${words.join(' ')}»`;
  if (teach.heard.length >= 3) {
    hotwordTeachEnd(true);
  }
}

// Keeps what was heard (the most frequent words, up to three) and listens for names again
function hotwordTeachEnd(keep) {
  if (hotword === null || hotword.teach === null) {
    return;
  }

  const teach = hotword.teach;
  const count = {};

  hotword.teach = null;
  clearTimeout(hotword.limit);
  for (const words of teach.heard) {
    for (const word of words) {
      count[word] = (count[word] || 0) + 1;
    }
  }

  const best = Object.keys(count).sort(function (a, b) {
    return count[b] - count[a];
  }).slice(0, 3);

  hotword.phase = 'listen';
  if (keep && best.length > 0) {
    const all = phoneGet('hotword-words');
    const next = all !== null && typeof all === 'object' ? all : {};

    next[teach.id] = best;
    phoneSet('hotword-words', next);
  }
  hotwordRecognizer(false);
  if (!keep || !teach.panel.isConnected) {
    return;
  }
  teach.row.textContent = '';
  if (best.length > 0) {
    teach.status.textContent = T(`Done. It wakes up on: ${best.join(', ')}. Try "${teach.name}, pee".`, `Pronto. Acorda com: ${best.join(', ')}. Experimenta «${teach.name}, xixi».`, `Listo. Se activa con: ${best.join(', ')}. Prueba «${teach.name}, pis».`, `C'est fait. Il réagit à : ${best.join(', ')}. Essayez « ${teach.name}, pipi ».`, `Fertig. Reagiert auf: ${best.join(', ')}. Probier „${teach.name}, nasse Windel“.`, `Fatto. Si attiva con: ${best.join(', ')}. Prova «${teach.name}, pannolino bagnato».`);
    button(teach.row, 'primary', T(`OK`, `Ok`, `OK`, `OK`, `OK`, `OK`), alertClose);
  } else {
    teach.status.textContent = T(`I did not hear the name. Speak close to the phone and try again.`, `Não ouvi o nome. Fala perto do telemóvel e tenta outra vez.`, `No oí el nombre. Habla cerca del móvil e inténtalo otra vez.`, `Je n'ai pas entendu le prénom. Parlez près du téléphone et réessayez.`, `Ich habe den Namen nicht gehört. Sprich nah am Handy und versuch es nochmal.`, `Non ho sentito il nome. Parla vicino al telefono e riprova.`);
    button(teach.row, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), alertClose);
    button(teach.row, 'primary', T(`Try again`, `Tentar outra vez`, `Reintentar`, `Réessayer`, `Nochmal`, `Riprova`), function hotwordTeachAgainCb() {
      hotwordTeachShow(teach.id);
    });
  }
}

// Settings › General: the switch, what it does, and "Teach the name"
function addHotwordRow(list) {
  if (!voiceEdgeSupported()) {
    return;
  }

  const name = config.name || T(`Baby`, `Bebé`, `Bebé`, `Bébé`, `Baby`, `Bebè`);
  const input = addSwitch(list, T(`Call by name`, `Chamar pelo nome`, `Llamar por el nombre`, `Appeler par le prénom`, `Beim Namen rufen`, `Chiamare per nome`), hotwordOn(), hotwordSwitchCb);

  addRowNote(input, T(`Say "${name}, pee" without touching the phone. The microphone stays on while the app is open (more battery).`, `Diz «${name}, xixi» sem tocar no telemóvel. O microfone fica ligado enquanto a app está aberta (gasta mais bateria).`, `Di «${name}, pis» sin tocar el móvil. El micrófono queda encendido mientras la app está abierta (gasta más batería).`, `Dites « ${name}, pipi » sans toucher le téléphone. Le micro reste allumé tant que l'app est ouverte (plus de batterie).`, `Sag „${name}, nasse Windel“, ohne das Handy zu berühren. Das Mikrofon bleibt an, solange die App offen ist (mehr Akku).`, `Di' «${name}, pannolino bagnato» senza toccare il telefono. Il microfono resta acceso mentre l'app è aperta (più batteria).`));
  if (hotwordOn()) {
    for (const baby of hotwordBabies()) {
      const control = addRow(list, T(`Teach the name`, `Ensinar o nome`, `Enseñar el nombre`, `Apprendre le prénom`, `Namen beibringen`, `Insegnare il nome`) + (hotwordBabies().length > 1 ? ` · ${baby.name}` : ''));

      button(control, 'soft small-btn', hotwordLearned(baby.id).length > 0 ? hotwordLearned(baby.id).join(', ') : T(`Teach`, `Ensinar`, `Enseñar`, `Apprendre`, `Beibringen`, `Insegna`), function hotwordTeachCb() {
        hotwordTeachShow(baby.id);
      });
    }
  }
}

function hotwordSwitchCb(event) {
  const input = event.target;

  if (!input.checked) {
    phoneSet('hotword', false);
    hotwordStop();
    refresh();
    return;
  }
  if (!window.isSecureContext || !navigator.mediaDevices) {
    input.checked = false;
    voiceProblem('insecure');
    return;
  }
  phoneSet('hotword', true);
  hotwordRetryAt = 0;

  function ready() {
    hotwordStart().then(function () {
      refresh();
      if (hotwordLearned(babies.active).length === 0) {
        hotwordTeachShow(babies.active);
      }
    }, function () {
      refresh();
    });
  }

  if (!voiceEdgeReady(langCurrent())) {
    // The voice on the phone is needed first
    voiceEdgeDownload(ready);
    return;
  }
  ready();
}

function toast(text) {
  const old = document.querySelector('.toast');

  if (old !== null) {
    old.remove();
  }

  const node = add(document.body, el('div', 'toast', text));

  // Long messages (what went wrong, the command list) stay longer
  setTimeout(function () {
    node.remove();
  }, 2900 + Math.max(0, String(text).length - 40) * 45);
}

function plainText(text) {
  return String(text).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// The words for each command in each language (en, pt, es, fr, de, it), lower case and without
// accents. The app's language is tried first, then the others; the first command that matches wins,
// in this order (so "woke" comes before "nap", "wet" and "dirty" before the rest)
const VOICE_WORDS = [
  ['finish', [
    'finish|finished|done|stop|end|that is it',
    'terminar|termina|terminou|terminamos|acabar|acaba|acabou|acabamos|parar|fim|chega|ja esta',
    'terminar|termina|termino|terminamos|acabar|acaba|acabo|parar|fin|basta|listo|ya esta',
    'terminer|termine|terminee|fini|finie|finir|fin|arreter|arrete|stop|c est fini',
    'fertig|beenden|beende|ende|stopp|stop|aufhoren|schluss',
    'finito|finita|finire|fine|basta|stop|termina|terminare|terminato|ferma|abbiamo finito',
  ]],
  ['pause', [
    'pause|wait|hold on|hold',
    'pausa|pausar|espera|esperar',
    'pausa|pausar|espera|esperar',
    'pause|attends|attendre|attendez',
    'pause|pausieren|warte|warten',
    'pausa|aspetta|aspettare',
  ]],
  ['resume', [
    'resume|continue|go on|carry on|keep going',
    'continuar|continua|retomar|retoma|seguir',
    'continuar|continua|seguir|sigue|reanudar|reanuda',
    'reprendre|reprends|reprend|continuer|continue',
    'weiter|weitermachen|fortsetzen|fortfahren',
    'riprendi|riprendiamo|ricomincia|riprendere|continua|continuare|vai avanti',
  ]],
  ['swap', [
    'switch|swap|change|other side|other breast',
    'trocar|troca|troquei|mudar|muda|mudei|outra mama|outro lado|outra maminha',
    'cambiar|cambia|cambio|otro pecho|otro lado',
    'changer|change|autre sein|autre cote',
    'wechseln|wechsel|wechsle|andere seite|andere brust',
    'cambia|cambiare|cambio|altro seno|altro lato',
  ]],
  ['left', [
    'left',
    'esquerda|esquerdo|esquerdinha',
    'izquierda|izquierdo',
    'gauche',
    'links|linke|linken',
    'sinistra|sinistro',
  ]],
  ['right', [
    'right',
    'direita|direito|direitinha',
    'derecha|derecho',
    'droite|droit',
    'rechts|rechte|rechten',
    'destra|destro',
  ]],
  ['both_diaper', [
    'pee and poop|poop and pee|wet and dirty|dirty and wet|both diapers|full diaper',
    'xixi e coco|coco e xixi|fralda completa|fralda cheia|xixi com coco|coco com xixi',
    'pis y caca|caca y pis|pipi y caca|caca y pipi|panal completo',
    'pipi et caca|caca et pipi|pipi et selles|couche complete',
    'pipi und kacka|nass und voll|volle und nasse windel',
    'pipi e cacca|cacca e pipi|pannolino completo',
  ]],
  ['open_diaper', [
    'add diaper|new diaper|log diaper|open diaper|change diaper|diaper',
    'adicionar fralda|nova fralda|registar fralda|abrir fralda|mudar fralda|fralda',
    'anadir panal|nuevo panal|registrar panal|cambiar panal|panal',
    'ajouter couche|nouvelle couche|changer couche|couche',
    'windel eintragen|neue windel|windel wechseln|windel',
    'aggiungi pannolino|nuovo pannolino|cambia pannolino|pannolino',
  ]],
  ['dirty', [
    'poop|poo|pooh|dirty|dirty diaper|dirty nappy',
    'coco|caca|fralda suja|cocozinho',
    'caca|popo|panal sucio|sucio',
    'caca|selles|couche sale',
    'kacka|kaka|kacke|stuhl|volle windel|stinkewindel',
    'cacca|popo|pannolino sporco|sporco',
  ]],
  ['wet', [
    'pee|wee|wet|wet diaper|wet nappy',
    'xixi|chichi|fralda molhada|xixizinho',
    'pis|pipi|panal mojado|mojado',
    'pipi|couche mouillee|mouillee',
    'pipi|nass|nasse windel|pinkeln',
    'pipi|pannolino bagnato|bagnato',
  ]],
  ['open_bottle', [
    'add bottle|new bottle|log bottle|give bottle|bottle now',
    'adicionar biberao|novo biberao|registar biberao|dar biberao|dar o biberao',
    'anadir biberon|nuevo biberon|registrar biberon|dar biberon',
    'ajouter biberon|nouveau biberon|donner biberon',
    'flaschchen eintragen|neues flaschchen|flasche geben',
    'aggiungi biberon|nuovo biberon|dare biberon',
  ]],
  ['open_sleep', [
    'add sleep|log sleep|new sleep|add nap|log nap',
    'adicionar sono|registar sono|novo sono|adicionar sesta|registar sesta',
    'anadir sueno|registrar sueno|anadir siesta',
    'ajouter sommeil|ajouter sieste|noter sommeil',
    'schlaf eintragen|nickerchen eintragen',
    'aggiungi sonno|aggiungi nanna|registra sonno',
  ]],
  ['snooze', [
    'snooze|15 more minutes|fifteen more minutes|15 more min|later 15|delay feed',
    'adiar|mais 15 minutos|mais 15 min|mais 15|mais quinze minutos|mais quinze|daqui a 15 minutos',
    'posponer|15 minutos mas|15 min mas|quince minutos mas',
    'reporter|encore 15 minutes|encore 15 min|quinze minutes de plus',
    'schlummern|noch 15 minuten|noch 15 min|spater erinnern',
    'rimanda|altri 15 minuti|altri 15 min',
  ]],
  ['vitd', [
    'gave vitamin d|vitamin d given|vitamin d drops|take vitamin d',
    'dei vitamina d|vitamina d dada|dar vitamina d|gotas vitamina d|gotas de vitamina',
    'di vitamina d|vitamina d dada|gotas vitamina d',
    'vitamine d donnee|donne vitamine d|gouttes vitamine d',
    'vitamin d gegeben|vitamin d tropfen',
    'vitamina d data|gocce vitamina d',
  ]],
  ['burp', [
    'burp|burped|baby burped',
    'arrotou|arroto|fez arroto|ja arrotou',
    'eructo|hizo eructo|ya eructo',
    'rot|a fait son rot|fait son rot',
    'bauerchen|bauerchen gemacht',
    'ruttino|ha fatto il ruttino',
  ]],
  ['woke', [
    'woke|woke up|awake|wake up|is up',
    'acordou|acordar|acordado|acordada|despertou',
    'desperto|desperta|despierto|despierta|se desperto',
    'reveille|reveillee|reveil|s est reveille',
    'aufgewacht|wach|aufgestanden',
    'sveglio|sveglia|svegliato|svegliata|si e svegliato',
  ]],
  ['nap', [
    'asleep|sleep|sleeping|nap|fell asleep|slept',
    'dormiu|dormir|dorme|adormeceu|adormecer|sesta|soninho|sono|a dormir|esta a dormir|ja dorme',
    'dormido|dormida|duerme|dormir|siesta|se durmio|durmio',
    'dort|dormir|sieste|endormi|endormie|s est endormi|a dormi',
    'schlaft|schlafen|eingeschlafen|schlafchen|nickerchen|geschlafen',
    'dorme|dormire|nanna|addormentato|addormentata|pisolino|ha dormito',
  ]],
  ['lullaby', [
    'lullaby|song|music|sing',
    'cancao|musica|canta|cantar|cancaozinha|embalar',
    'cancion|nana|musica|canta|cantar',
    'berceuse|chanson|musique|chante|chanter',
    'schlaflied|lied|musik|singen|sing',
    'ninna nanna|ninnananna|canzone|musica|canta|cantare',
  ]],
  ['next_sound', [
    'next sound|another sound|other sound|change sound|change noise|another noise|next noise',
    'outro som|proximo som|som seguinte|mudar som|mudar o som|muda o som|outro ruido|proximo ruido',
    'otro sonido|siguiente sonido|cambiar sonido|cambia el sonido',
    'autre son|son suivant|changer de son|autre bruit',
    'anderes gerausch|nachstes gerausch|gerausch wechseln|anderes rauschen',
    'altro suono|suono successivo|cambia suono|altro rumore',
  ]],
  ['noise', [
    'noise|white noise|sounds|shush',
    'ruido|ruido branco|sons|barulho|sons para dormir',
    'ruido|ruido blanco|sonidos',
    'bruit|bruit blanc|sons',
    'rauschen|gerausche|weisses rauschen',
    'rumore|rumore bianco|suoni',
  ]],
  ['stop_sound', [
    'stop song|stop the song|stop music|stop the music|stop noise|stop the noise|stop sounds|stop the sounds|music off|sound off|silence|be quiet|quiet',
    'parar cancao|parar a cancao|para a cancao|parar musica|parar a musica|para a musica|parar ruido|parar o ruido|para o ruido|parar sons|parar os sons|desligar som|desligar o som|desliga o som|desligar musica|desligar a musica|desliga a musica|desligar cancao|desliga a cancao|desligar ruido|desliga o ruido|silencio|calar|cala',
    'parar cancion|parar la cancion|para la cancion|parar musica|parar la musica|para la musica|parar ruido|parar el ruido|para el ruido|apagar musica|apaga la musica|apagar sonido|apaga el sonido|silencio',
    'arreter chanson|arreter la chanson|arrete la chanson|arreter musique|arreter la musique|arrete la musique|arreter le bruit|arrete le bruit|coupe le son|couper le son|silence|chut',
    'lied aus|musik aus|stopp musik|musik stopp|lied stopp|rauschen aus|ton aus|gerausche aus|ruhe|leise',
    'ferma canzone|ferma la canzone|ferma musica|ferma la musica|ferma il rumore|ferma rumore|spegni musica|spegni la musica|spegni il rumore|basta musica|silenzio',
  ]],
  ['next_song', [
    'next song|another song|other song|change song|change the song|different song',
    'proxima cancao|outra cancao|cancao seguinte|muda a cancao|mudar a cancao|mudar cancao|troca a cancao|trocar cancao|proxima musica|outra musica',
    'siguiente cancion|otra cancion|cambia la cancion|cambiar cancion|cambiar la cancion|proxima cancion',
    'chanson suivante|autre chanson|change de chanson|changer de chanson|changer la chanson',
    'nachstes lied|anderes lied|lied wechseln|neues lied',
    'prossima canzone|altra canzone|cambia canzone|cambia la canzone|cambiare canzone',
  ]],
  ['screen_off', [
    'screen off|turn off screen|dark screen|bedside clock',
    'apagar ecra|apaga o ecra|desligar ecra|escurecer ecra|relogio de noite',
    'apagar pantalla|apaga la pantalla|oscurecer pantalla',
    'eteindre ecran|eteins l ecran|ecran noir',
    'bildschirm aus|display aus',
    'spegni schermo|schermo spento',
  ]],
  ['switch_baby', [
    'switch baby|other baby|next baby|change baby',
    'trocar bebe|outro bebe|proximo bebe|mudar de bebe',
    'cambiar bebe|otro bebe|siguiente bebe',
    'changer bebe|autre bebe|bebe suivant',
    'baby wechseln|anderes baby|nachstes baby',
    'cambia bebe|altro bebe',
  ]],
  ['light', [
    'night light|nightlight|light on|turn on the light',
    'luz de presenca|luz de noite|ligar a luz|liga a luz|acender a luz|acende a luz|luz',
    'luz nocturna|encender la luz|enciende la luz|luz',
    'veilleuse|allumer la lumiere|allume la lumiere|lumiere',
    'nachtlicht|licht an|licht',
    'luce notturna|accendi la luce|accendere la luce|luce',
  ]],
  ['light_off', [
    'light off|lights off|turn off the light|switch off the light',
    'desligar a luz|desliga a luz|apagar a luz|apaga a luz',
    'apagar la luz|apaga la luz',
    'eteindre la lumiere|eteins la lumiere|eteindre la veilleuse|eteins la veilleuse',
    'licht aus|nachtlicht aus',
    'spegni la luce|spegnere la luce',
  ]],
  ['info', [
    'last feed|next feed|when is the next|how long|summary|last breast|status|milk time',
    'ultima mamada|proxima mamada|hora do leite|quando e a proxima|quanto tempo|resumo|ultima mama|quando mamou|ponto da situacao',
    'ultima toma|proxima toma|hora de la leche|cuanto tiempo|resumen|ultimo pecho|cuando comio',
    'derniere tetee|prochaine tetee|heure du lait|dernier repas|prochain repas|combien de temps|resume|dernier sein',
    'letztes stillen|nachstes stillen|milchzeit|wie lange|zusammenfassung|letzte seite|status',
    'ultima poppata|prossima poppata|ora del latte|quanto tempo|riepilogo|ultimo seno|quando ha mangiato',
  ]],
  // Pages: the four tabs, then the pages of Extras (page_<id>)
  ['go_home', [
    'home|home screen|main screen|go home|go back|back|start screen',
    'inicio|ecra inicial|pagina inicial|casa|voltar|voltar atras|principal',
    'inicio|pantalla inicial|pagina principal|casa|volver|atras',
    'accueil|ecran d accueil|page d accueil|maison|retour',
    'startseite|start|zuhause|zuruck|hauptseite',
    'home|inizio|schermata iniziale|pagina iniziale|casa|indietro',
  ]],
  ['go_log', [
    'log|history|records|list',
    'registo|registos|historico|lista|lista de mamadas',
    'registro|registros|historial|lista',
    'journal|historique|liste',
    'protokoll|verlauf|liste|eintrage',
    'registro|cronologia|storico|lista',
  ]],
  ['go_extras', [
    'extras|extra',
    'extras',
    'extras',
    'extras',
    'extras',
    'extra|extras',
  ]],
  ['go_settings', [
    'settings|options|preferences|setup',
    'ajustes|definicoes|configuracoes|configuracao|opcoes',
    'ajustes|configuracion|opciones|preferencias',
    'reglages|parametres|options|preferences',
    'einstellungen|optionen',
    'impostazioni|opzioni',
  ]],
  ['page_stats', [
    'statistics|stats|charts|chart|graphs',
    'estatisticas|graficos|grafico',
    'estadisticas|graficos|grafico',
    'statistiques|graphiques|graphique',
    'statistik|statistiken|diagramm|grafik',
    'statistiche|grafici|grafico',
  ]],
  ['page_growth', [
    'growth|weight|height|percentiles|percentile',
    'crescimento|peso|altura|percentis|percentil',
    'crecimiento|peso|altura|percentiles',
    'croissance|poids|taille|percentiles',
    'wachstum|gewicht|grosse|perzentile',
    'crescita|peso|altezza|percentili',
  ]],
  ['page_milk', [
    'milk|bottle|bottles|pump|pumping|breast milk',
    'leite|biberao|biberoes|bomba|extracao|tirar leite|leite materno',
    'leche|biberon|biberones|sacaleches|extraccion',
    'lait|biberon|biberons|tire lait|tirelait',
    'milch|flasche|flaschchen|abpumpen|pumpe',
    'latte|biberon|tiralatte|pompa',
  ]],
  ['page_reminders', [
    'reminders|reminder|vaccines|vaccine|vitamin|vitamin d',
    'lembretes|lembrete|vacinas|vacina|vitamina|vitamina d',
    'recordatorios|recordatorio|vacunas|vacuna|vitamina',
    'rappels|rappel|vaccins|vaccin|vitamine',
    'erinnerungen|erinnerung|impfungen|impfung|vitamin',
    'promemoria|vaccini|vaccino|vitamina',
  ]],
  ['page_diary', [
    'diary|photos|pictures|photo',
    'diario|fotos|fotografias|foto',
    'diario|fotos|foto',
    'carnet|photos|album|photo',
    'tagebuch|fotos|bilder|foto',
    'diario|foto|fotografie',
  ]],
  ['page_report', [
    'report|print|doctor',
    'relatorio|imprimir|medico|pediatra',
    'informe|imprimir|medico|pediatra',
    'rapport|imprimer|medecin|pediatre',
    'bericht|drucken|arzt|kinderarzt',
    'rapporto|resoconto|stampa|medico|pediatra',
  ]],
  ['page_history', [
    'full history|whole history|pdf|export',
    'historia completa|historico completo|pdf|exportar',
    'historial completo|pdf|exportar',
    'historique complet|pdf|exporter',
    'ganzer verlauf|gesamter verlauf|pdf|exportieren',
    'storico completo|cronologia completa|pdf|esportare',
  ]],
];

// What the listening panel shows, in the app's language: [title, phrases] per group. Each phrase
// is a command (tapping it does it too)
function voiceHelp() {
  return [
    [T(`Feed`, `Mamada`, `Toma`, `Tétée`, `Stillen`, `Poppata`),
      T(`left|right|switch|pause|continue|finish|burped|15 more min`, `esquerda|direita|trocar|pausa|continuar|terminar|arrotou|mais 15 min`, `izquierda|derecha|cambiar|pausa|continuar|terminar|eructó|15 min más`, `gauche|droite|changer|pause|reprendre|terminer|rot|encore 15 min`, `links|rechts|wechseln|Pause|weiter|fertig|Bäuerchen|noch 15 Min.`, `sinistra|destra|cambia|pausa|continua|fine|ruttino|altri 15 min`)],
    [T(`Bottle & Diaper`, `Biberão e Fralda`, `Biberón y Pañal`, `Biberon et Couche`, `Fläschchen & Windel`, `Biberon e Pannolino`),
      T(`bottle 60 ml|bottle 90 ml|add bottle|pee|poop|pee and poop|add diaper`, `biberão 60 ml|biberão 90 ml|adicionar biberão|xixi|cocó|xixi e cocó|adicionar fralda`, `biberón 60 ml|biberón 90 ml|añadir biberón|pis|caca|pis y caca|añadir pañal`, `biberon 60 ml|biberon 90 ml|ajouter biberon|pipi|caca|pipi et caca|ajouter couche`, `Fläschchen 60 ml|Fläschchen 90 ml|nasse Windel|volle Windel|Windel`, `biberon 60 ml|biberon 90 ml|aggiungi biberon|pipì|cacca|pipì e cacca|aggiungi pannolino`)],
    [T(`Sleep & Care`, `Sono e Cuidados`, `Sueño y Cuidados`, `Sommeil et Soins`, `Schlaf & Pflege`, `Sonno e Cura`),
      T(`asleep|woke up|slept 30 min|add sleep|gave vitamin d`, `adormeceu|acordou|dormiu 30 min|adicionar sono|dei vitamina d`, `dormido|despertó|durmió 30 min|añadir sueño|di vitamina d`, `endormi|réveillé|a dormi 30 min|ajouter sommeil|vitamine d donnée`, `schläft|wach|30 Min. geschlafen|Schlaf eintragen|Vitamin D gegeben`, `dorme|sveglio|ha dormito 30 min|aggiungi sonno|vitamina d data`)],
    [T(`Sounds & Light`, `Sons e Luz`, `Sonidos y Luz`, `Sons et Lumière`, `Töne & Licht`, `Suoni e Luce`),
      T(`song|next song|white noise|next sound|stop music|night light`, `canção|outra canção|ruído branco|outro som|parar canção|luz de presença`, `canción|otra canción|ruido blanco|otro sonido|parar música|luz nocturna`, `berceuse|autre chanson|bruit blanc|autre son|arrête la musique|veilleuse`, `Schlaflied|anderes Lied|Rauschen|anderes Geräusch|Musik aus|Nachtlicht`, `ninna nanna|altra canzone|rumore bianco|altro suono|ferma la musica|luce notturna`)],
    [T(`Go to`, `Ir para`, `Ir a`, `Aller à`, `Gehe zu`, `Vai a`),
      T(`home|log|extras|settings|statistics|growth|milk|reminders|diary|report`, `início|registo|extras|ajustes|estatísticas|crescimento|leite|lembretes|diário|relatório`, `inicio|registro|extras|ajustes|estadísticas|crecimiento|leche|recordatorios|diario|informe`, `accueil|journal|extras|réglages|statistiques|croissance|lait|rappels|carnet|rapport`, `Start|Protokoll|Extras|Einstellungen|Statistik|Wachstum|Milch|Erinnerungen|Tagebuch|Bericht`, `home|registro|extra|impostazioni|statistiche|crescita|latte|promemoria|diario|rapporto`)],
    [T(`Ask`, `Saber`, `Saber`, `Savoir`, `Fragen`, `Sapere`),
      T(`summary|last feed|next feed`, `resumo|última mamada|hora do leite`, `resumen|última toma|hora de la leche`, `résumé|dernier repas|heure du lait`, `Zusammenfassung|letztes Stillen|Milchzeit`, `riepilogo|ultima poppata|ora del latte`)],
  ].map(function (group) {
    return { title: group[0], items: group[1].split('|') };
  });
}

// Spoken feedback (TTS) for voice commands, off during quiet night or when muted in the voice panel
function voiceSpeakEnabled() {
  const saved = phoneGet('voice-speak');

  return saved === null ? true : Boolean(saved);
}

function voiceSpeak(text) {
  if (!text || !voiceSpeakEnabled() || config.buzzer_on === 0 || (isNight() && config.quiet_night !== 0)) {
    return;
  }
  if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
    return;
  }
  try {
    window.speechSynthesis.cancel();

    const utter = new window.SpeechSynthesisUtterance(String(text).replace(/·/g, ', '));

    utter.lang = VOICE_LANGS[langCurrent()] || 'pt-PT';
    utter.rate = 1.02;
    utter.volume = [0.45, 0.75, 1][config.volume] || 0.8;
    window.speechSynthesis.speak(utter);
  } catch (error) {
    // Unsupported browser speech engine
  }
}

// General spoken-number & unit normalizer so "biberão 60 ml", "60ml", "biberão sessenta mililitros",
// "biberão cento e vinte", "biberão 6 0 m l" and "meia hora" all become clean digits + units
function voiceNormalizeNumbers(text) {
  let out = ` ${plainText(text)
    .replace(/(\d+)\s*[.,]\s*0+\b/g, '$1')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

  // Normalize spoken/split units first
  const unitMap = [
    ['meia hora', '30 min'], ['half an hour', '30 min'], ['half hour', '30 min'], ['media hora', '30 min'], ['demi heure', '30 min'], ['halbe stunde', '30 min'], ['mezz ora', '30 min'],
    ['uma hora', '1 hora'], ['one hour', '1 hour'], ['una hora', '1 hora'], ['une heure', '1 heure'], ['eine stunde', '1 stunde'], ['un ora', '1 ora'],
    ['duas horas', '2 horas'], ['two hours', '2 hours'], ['dos horas', '2 horas'], ['deux heures', '2 heures'], ['zwei stunden', '2 stunden'], ['due ore', '2 ore'],
    ['tres horas', '3 horas'], ['three hours', '3 hours'],
    ['m l', 'ml'], ['eme ele', 'ml'], ['em ele', 'ml'], ['mililitros', 'ml'], ['mililitro', 'ml'], ['milliliters', 'ml'], ['milliliter', 'ml'], ['millilitres', 'ml'], ['millilitre', 'ml'], ['millilitri', 'ml'],
  ];

  for (const [words, rep] of unitMap) {
    out = out.split(` ${words} `).join(` ${rep} `);
  }

  // Convert arbitrary spoken numbers (units, tens, hundreds, e.g. "cento e vinte e cinco" -> "125")
  const numTokens = {
    zero: 0,
    um: 1, uma: 1, one: 1, uno: 1, un: 1, une: 1, eins: 1, eine: 1,
    dois: 2, duas: 2, two: 2, dos: 2, deux: 2, zwei: 2, due: 2,
    tres: 3, three: 3, trois: 3, drei: 3, tre: 3,
    quatro: 4, four: 4, cuatro: 4, quatre: 4, vier: 4, quattro: 4,
    cinco: 5, five: 5, cinq: 5, funf: 5, cinque: 5,
    seis: 6, six: 6, sechs: 6, sei: 6,
    sete: 7, seven: 7, siete: 7, sept: 7, sieben: 7, sette: 7,
    oito: 8, eight: 8, ocho: 8, huit: 8, acht: 8, otto: 8,
    nove: 9, nine: 9, nueve: 9, neuf: 9, neun: 9,
    dez: 10, ten: 10, diez: 10, dix: 10, zehn: 10, dieci: 10,
    onze: 11, eleven: 11, once: 11, elf: 11, undici: 11,
    doze: 12, twelve: 12, doce: 12, douze: 12, zwolf: 12, dodici: 12,
    treze: 13, thirteen: 13, trece: 13, treize: 13,
    catorze: 14, quatorze: 14, fourteen: 14,
    quinze: 15, fifteen: 15, quince: 15, funfzehn: 15, quindici: 15,
    dezasseis: 16, dezesseis: 16, sixteen: 16,
    dezassete: 17, dezessete: 17, seventeen: 17,
    dezoito: 18, eighteen: 18,
    dezanove: 19, dezenove: 19, nineteen: 19,
    vinte: 20, twenty: 20, veinte: 20, vingt: 20, zwanzig: 20, venti: 20,
    trinta: 30, thirty: 30, treinta: 30, trente: 30, dreissig: 30, trenta: 30,
    quarenta: 40, forty: 40, cuarenta: 40, quarante: 40, vierzig: 40, quaranta: 40,
    cinquenta: 50, fifty: 50, cincuenta: 50, cinquante: 50, funfzig: 50, cinquanta: 50,
    sessenta: 60, sixty: 60, sesenta: 60, soixante: 60, sechzig: 60, sessanta: 60,
    setenta: 70, seventy: 70, setenta_es: 70, siebzig: 70, settanta: 70,
    oitenta: 80, eighty: 80, ochenta: 80, achtzig: 80, ottanta: 80,
    noventa: 90, ninety: 90, noventa_es: 90, neunzig: 90, novanta: 90,
    cem: 100, cento: 100, hundred: 100, cien: 100, ciento: 100, cent: 100, hundert: 100,
    duzentos: 200, doscientos: 200, duecento: 200,
    trezentos: 300, trescientos: 300, trecento: 300,
    quatrocentos: 400,
  };
  const connectors = { e: true, and: true, y: true, et: true, und: true };
  const parts = out.trim().split(' ').filter(Boolean);
  const rebuilt = [];

  for (let i = 0; i < parts.length; i++) {
    const w = parts[i];

    // French 70/80/90 idioms
    if (w === 'quatre' && parts[i + 1] === 'vingt') {
      let val = 80;
      let j = i + 2;

      if (parts[j] && numTokens[parts[j]] !== undefined && numTokens[parts[j]] < 20) {
        val += numTokens[parts[j]];
        j++;
      }
      rebuilt.push(String(val));
      i = j - 1;
      continue;
    }
    if (numTokens[w] !== undefined) {
      let total = 0;
      let j = i;

      while (j < parts.length) {
        const cur = parts[j];

        if (connectors[cur] && j + 1 < parts.length && numTokens[parts[j + 1]] !== undefined) {
          j++;
          continue;
        }
        const v = numTokens[cur];

        if (v === undefined) {
          break;
        }
        if (v === 100 && total > 0 && total < 10) {
          total *= 100;
        } else {
          total += v;
        }
        j++;
      }
      rebuilt.push(String(total));
      i = j - 1;
    } else {
      rebuilt.push(w);
    }
  }

  // Merge ASR-split single digits right before "ml" (e.g. "6 0 ml" -> "60 ml", "1 2 0 ml" -> "120 ml")
  out = ` ${rebuilt.join(' ')} `
    .replace(/\b(\d)\s+(\d)\s+(\d)\s+ml\b/g, '$1$2$3 ml')
    .replace(/\b(\d)\s+(\d)\s+ml\b/g, '$1$2 ml');

  return out;
}

// Extracts a bottle ml amount and kind from a spoken phrase (e.g. "biberão 60 ml", "60ml fórmula", "leite 90")
function voiceParseBottle(phrase) {
  const norm = voiceNormalizeNumbers(phrase);
  const hasBottle = /\b(bottle|bottles|biberao|biberoes|biberon|biberones|beberao|beberon|viberao|viberon|biberam|biberom|mamadeira|mamadera|flasche|flaschchen|formula|leite|milk|leche|lait|milch|latte)\b/.test(norm);
  const hasExplicitMl = /\b(\d{1,3})\s*ml\b/.test(norm);
  const isSleepOrDiaper = /\b(dormiu|dormir|sono|sesta|sleep|slept|nap|fralda|xixi|coco|diaper|pee|poop)\b/.test(norm);

  if (!hasBottle && !(hasExplicitMl && !isSleepOrDiaper)) {
    return null;
  }

  // Prefer a number explicitly paired with "ml", else a 2-3 digit number in a bottle phrase
  const mlMatch = /\b(\d{1,3})\s*ml\b/.exec(norm) || (hasBottle ? /\b(\d{2,3})\b/.exec(norm) : null);

  if (!mlMatch) {
    return null;
  }

  const ml = Number(mlMatch[1]);

  if (ml < 5 || ml > 500) {
    return null;
  }

  const isFormula = /\b(formula|artificial|artificiale|infantile|pre|po)\b/.test(norm);
  const isBreast = /\b(materno|materna|maternel|breast|muttermilch)\b/.test(norm);

  return { ml: ml, kind: isFormula ? 'formula' : (isBreast ? 'breast' : bottleKind) };
}

// True when the user has only spoken a bare prefix word (e.g. "biberão") and is probably about to say "60 ml"
function voiceIsPrefixOnly(phrase) {
  const clean = plainText(phrase).replace(/[^a-z0-9]+/g, ' ').trim();

  return /^(biberao|biberon|beberao|bottle|flasche|flaschchen|leite|milk|formula|dormiu|sono|sleep|slept|fralda|diaper)$/.test(clean);
}

// Extracts sleep duration from phrases like "dormiu 45 minutos", "sono 1 hora e 30"
function voiceParseSleepDuration(phrase) {
  const norm = voiceNormalizeNumbers(phrase);
  const hasSleep = /\b(sleep|slept|nap|asleep|dormiu|dormir|sono|sesta|soninho|durmio|siesta|dormi|sieste|geschlafen|schlaf|dormito|nanna)\b/.test(norm);

  if (!hasSleep) {
    return 0;
  }

  let totalSec = 0;
  const hm = /\b(\d{1,2})\s*(h|hora|horas|hour|hours|heure|heures|stunde|stunden|ora|ore)\b(?:\s*(?:e|and|y|et|und)?\s*(\d{1,2}))?/.exec(norm);

  if (hm) {
    totalSec += Number(hm[1]) * 3600;
    if (hm[3]) {
      totalSec += Number(hm[3]) * 60;
    }
  } else {
    const mm = /\b(\d{1,3})\s*(min|m|minuto|minutos|minute|minutes|minuten|minuti)\b/.exec(norm);

    if (mm) {
      totalSec += Number(mm[1]) * 60;
    }
  }
  return totalSec >= APP_MIN_NAP_S && totalSec <= 18 * 3600 ? totalSec : 0;
}

// Extracts optional diaper characteristics (pee/poop colour, consistency, amount) from a spoken phrase
function voiceParseDiaper(phrase, wet, dirty) {
  const norm = ` ${plainText(phrase).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const record = { start: clockNow(), wet: wet ? 1 : 0, dirty: dirty ? 1 : 0 };

  if (wet) {
    record.peeAmount = /\b(pouco|light|poco|peu|wenig)\b/.test(norm) ? 'light'
      : (/\b(muito|muita|heavy|mucho|beaucoup|viel|tanto|cheia)\b/.test(norm) ? 'heavy' : 'normal');
    record.peeColor = /\b(vermelho|red|rojo|rouge|rot|rosso)\b/.test(norm) ? 'red'
      : (/\b(rosado|rosa|pink|alaranjado)\b/.test(norm) ? 'pink'
        : (/\b(escuro|dark|oscuro|fonce|dunkel|scuro)\b/.test(norm) ? 'dark' : ''));
  }
  if (dirty) {
    record.poopColor = /\b(verde|green|vert|grun)\b/.test(norm) ? 'green'
      : (/\b(castanho|marrom|marron|brown|braun|marrone)\b/.test(norm) ? 'brown'
        : (/\b(laranja|orange|naranja|arancione)\b/.test(norm) ? 'orange'
          : (/\b(preto|black|negro|noir|schwarz|nero)\b/.test(norm) ? 'black'
            : (/\b(vermelho|red|rojo|rouge|rot|rosso)\b/.test(norm) ? 'red'
              : (/\b(branco|cinzento|white|grey|gray|blanco|gris|blanc|weiss|bianco)\b/.test(norm) ? 'white' : '')))));
    record.poopTexture = /\b(liquido|liquida|diarreia|liquid|watery|liquide|flussig)\b/.test(norm) ? 'liquid'
      : (/\b(firme|firm|ferme|fest|solido)\b/.test(norm) ? 'firm'
        : (/\b(duro|dura|bolinhas|hard|dur|hart)\b/.test(norm) ? 'hard' : 'soft'));
    record.poopAmount = /\b(pouco|pequeno|small|poco|peu|wenig)\b/.test(norm) ? 'small'
      : (/\b(muito|grande|large|mucho|beaucoup|viel|tanto|cheia)\b/.test(norm) ? 'large' : 'normal');
  }
  return record;
}

// The command a phrase asks for: the app's language first, then the others
function voiceMatch(heard) {
  if (voiceParseBottle(heard) !== null) {
    return 'bottle_log';
  }
  if (voiceParseSleepDuration(heard) > 0) {
    return 'sleep_log';
  }

  const text = ` ${plainText(heard).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const order = [langCurrent()];

  for (let i = 0; i < LANG_COUNT; i++) {
    if (order.indexOf(i) < 0) {
      order.push(i);
    }
  }
  // The longest phrase heard wins ("parar canção" over "parar"); on a tie, the first command
  for (const language of order) {
    let best = '';
    let bestWords = 0;

    for (const [name, lists] of VOICE_WORDS) {
      for (const word of lists[language].split('|')) {
        const words = word.split(' ').length;

        if (words > bestWords && text.indexOf(` ${word} `) >= 0) {
          best = name;
          bestWords = words;
        }
      }
    }
    // Each page's own title ("Relatório História Completa" is the history, not the report)
    if (language === langCurrent()) {
      for (const id of PAGE_ORDER) {
        const title = plainText(PAGES[id].title()).replace(/[^a-z0-9]+/g, ' ').trim();
        const words = title.split(' ').length;

        if (title !== '' && words > bestWords && text.indexOf(` ${title} `) >= 0) {
          best = 'page_' + id;
          bestWords = words;
        }
      }
    }
    if (best !== '') {
      return best;
    }
  }
  return '';
}

// ---- Windows on top: the alerts and cards (feed done, editors), the report, the mum's message,
// the night light and the pages. Their buttons can be said by their own words ("Fechar",
// "Arrotou", "Guardar", "Imprimir"); the generic words below close or confirm them.
const VOICE_CLOSE = [
  'close|exit|cancel|dismiss|no thanks|never mind|go back|back',
  'fechar|fecha|sair|sai|cancelar|cancela|voltar|não obrigada|não obrigado|esquece',
  'cerrar|cierra|salir|sal|cancelar|cancela|volver',
  'fermer|ferme|sortir|sors|annuler|annule|retour',
  'schließen|schließe|abbrechen|beenden|zurück',
  'chiudi|chiudere|esci|uscire|annulla|indietro',
];
const VOICE_OK = [
  'ok|okay|yes|confirm|save|accept',
  'ok|sim|confirmar|confirma|guardar|guarda|gravar|aceitar',
  'ok|vale|sí|confirmar|guardar|aceptar',
  `ok|oui|confirmer|enregistrer|accepter|d'accord`,
  'ok|ja|bestätigen|speichern|akzeptieren',
  'ok|sì|conferma|salva|accetta',
];

function voicePlain(text) {
  return plainText(text).replace(/[^a-z0-9]+/g, ' ').trim();
}

// The window on top, if any: { kind, root }
function voiceLayer() {
  const mum = document.querySelector('.mum');
  const report = document.querySelector('.report');
  const light = document.querySelector('.light');

  if (mum !== null) {
    return { kind: 'mum', root: mum };
  }
  if (report !== null) {
    return { kind: 'report', root: report };
  }
  if (alertBox !== null) {
    return { kind: 'alert', root: alertBox };
  }
  if (light !== null) {
    return { kind: 'light', root: light };
  }
  if (currentScreen === SCREEN_PAGE) {
    return { kind: 'page', root: screenEl };
  }
  return null;
}

// What a button says: its text, or its label when it shows only a sign ("‹" = "Back")
function voiceButtonLabel(node) {
  const text = String(node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();

  return /[a-z]/.test(voicePlain(text)) ? text : String(node.getAttribute('aria-label') || '').trim();
}

function voiceLayerButtons(layer) {
  return Array.prototype.filter.call(layer.root.querySelectorAll('button'), function (node) {
    if (node.disabled || node.closest('.voice-panel') !== null || node.classList.contains('mic-btn')
      || node.getClientRects().length === 0) {
      return false;
    }
    return voicePlain(voiceButtonLabel(node)).length >= 2;
  });
}

// Presses the button the phrase asks for in the window on top; returns its words ('' = none)
function voiceLayerPress(text) {
  const layer = voiceLayer();

  if (layer === null) {
    return '';
  }

  const heard = ` ${voicePlain(text)} `;
  const buttons = voiceLayerButtons(layer);
  let best = null;
  let bestWords = 0;

  // 1. A button said by its words: the longest wins
  for (const node of buttons) {
    const words = voicePlain(voiceButtonLabel(node));

    if (heard.indexOf(` ${words} `) >= 0 && words.split(' ').length > bestWords) {
      best = node;
      bestWords = words.split(' ').length;
    }
  }
  // A longer name said in part ("imprimir" for "Imprimir / PDF"), when only one button has it
  if (best === null && layer.kind !== 'page') {
    const hits = buttons.filter(function (node) {
      return voicePlain(voiceButtonLabel(node)).split(' ').some(function (word) {
        return word.length >= 4 && heard.indexOf(` ${word} `) >= 0;
      });
    });

    if (hits.length === 1) {
      best = hits[0];
    }
  }
  if (best !== null) {
    const words = voiceButtonLabel(best);

    best.click();
    return words;
  }

  // 2. "Close" or "OK" words, unless the phrase is another command (going to a page is not)
  const command = voiceMatch(text);
  const lang = langCurrent();

  function says(list) {
    return list.split('|').some(function (word) {
      return heard.indexOf(` ${voicePlain(word)} `) >= 0;
    });
  }

  if (command !== '' && command.indexOf('go_') !== 0 && command.indexOf('page_') !== 0) {
    return '';
  }
  if (says(VOICE_CLOSE[lang])) {
    return voiceLayerClose(layer, buttons);
  }
  if (says(VOICE_OK[lang]) && layer.kind !== 'page') {
    const primary = buttons.find(function (node) {
      return node.classList.contains('primary');
    }) || (buttons.length === 1 ? buttons[0] : null);

    if (primary) {
      const words = voiceButtonLabel(primary);

      primary.click();
      return words;
    }
  }
  return '';
}

function voiceLayerClose(layer, buttons) {
  const closeWords = VOICE_CLOSE[langCurrent()].split('|').map(voicePlain);
  const named = buttons.find(function (node) {
    return closeWords.indexOf(voicePlain(voiceButtonLabel(node))) >= 0;
  });

  if (named !== undefined) {
    const words = voiceButtonLabel(named);

    named.click();
    return words;
  }
  if (layer.kind === 'alert') {
    alertDismiss();
  } else if (layer.kind === 'report') {
    layer.root.remove();
  } else if (layer.kind === 'light') {
    lightExitCb();
  } else if (layer.kind === 'page') {
    pageBackCb();
  } else if (buttons.length > 0) {
    // The mum's message: its one button
    buttons[buttons.length - 1].click();
  }
  return T(`Closed`, `Fechado`, `Cerrado`, `Fermé`, `Geschlossen`, `Chiuso`);
}

// Going somewhere by voice closes what is open on top first
function voiceCloseLayers() {
  alertClose();

  const report = document.querySelector('.report');

  if (report !== null) {
    report.remove();
  }
}

// The words of the window on top and of the pages, for the on-phone engine's word list
function voiceLayerWords(lang) {
  const words = VOICE_CLOSE[lang].split('|').concat(VOICE_OK[lang].split('|'));
  const layer = voiceLayer();

  function spoken(text) {
    return String(text).toLowerCase().replace(/[^\p{L}\s']+/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  if (lang === langCurrent()) {
    for (const id of PAGE_ORDER) {
      words.push(spoken(PAGES[id].title()));
    }
    if (layer !== null) {
      for (const node of voiceLayerButtons(layer)) {
        words.push(spoken(voiceButtonLabel(node)));
      }
    }
  }
  return words.filter(Boolean);
}

// The floating microphone: on the Log, Extras, Settings and pages, and above any window on top
// (an alert, the report, the mum's message, the night light), where the screen's own is covered
function micFloatSync() {
  const layer = voiceLayer();
  const over = layer !== null && layer.kind !== 'page';
  const want = config.setup_done !== 0 && !loginOpen
    && (over || [SCREEN_HISTORY, SCREEN_EXTRAS, SCREEN_SETTINGS, SCREEN_PAGE].indexOf(currentScreen) >= 0);
  let node = document.querySelector('.mic-float');

  if (want && node === null) {
    node = micButton(document.body, 'mic-float');
  } else if (!want && node !== null) {
    node.remove();
    node = null;
  }
  if (node !== null) {
    node.classList.toggle('over', over);
  }
}

// Stops the lullaby and the sleep sound; says what happened
function voiceSoundStop() {
  const was = lullabyPlaying() || soundPlaying();

  if (lullabyPlaying()) {
    buzzerStop();
  }
  soundStop();
  refresh();
  return was ? T(`Sound stopped`, `Som parado`, `Sonido parado`, `Son arrêté`, `Ton aus`, `Suono fermato`)
    : T(`Nothing is playing`, `Nada a tocar`, `No suena nada`, `Rien ne joue`, `Es läuft nichts`, `Non suona niente`);
}

// "Last feed?": when it ended, the side, the next one, bottles, sleep and today's totals
function voiceInfoText() {
  const now = clockNow();
  const parts = [];
  const today = appToday();
  const todayDay = todayNumber();
  const todayBottles = moreList('bottles').filter(function (record) {
    return clockDayNumber(record.start) === todayDay;
  });
  const todayBottleMl = todayBottles.reduce(function (sum, record) {
    return sum + record.ml;
  }, 0);

  const remoteFeed = !feedActive() ? feedRemoteLive() : null;

  if (feedActive()) {
    const time = clockFormatDuration(feedTotalSeconds());

    parts.push(T(`Feeding now, ${time} (${sideName(feedCurrentSide())})`, `A mamar agora, ${time} (${sideName(feedCurrentSide())})`, `Tomando ahora, ${time} (${sideName(feedCurrentSide())})`, `Tétée en cours, ${time} (${sideName(feedCurrentSide())})`, `Wird gerade gestillt, ${time} (${sideName(feedCurrentSide())})`, `Poppata in corso, ${time} (${sideName(feedCurrentSide())})`));
  } else if (remoteFeed !== null) {
    const time = feedRemoteElapsedText(remoteFeed);

    parts.push(remoteFeed.paused
      ? T(`Feeding paused on another device, ${time} (${sideName(remoteFeed.side)})`, `Mamada em pausa noutro telemóvel, ${time} (${sideName(remoteFeed.side)})`, `Toma en pausa en otro móvil, ${time} (${sideName(remoteFeed.side)})`, `Tétée en pause sur un autre appareil, ${time} (${sideName(remoteFeed.side)})`, `Stillen pausiert auf anderem Gerät, ${time} (${sideName(remoteFeed.side)})`, `Poppata in pausa su altro dispositivo, ${time} (${sideName(remoteFeed.side)})`)
      : T(`Feeding on another device, ${time} (${sideName(remoteFeed.side)})`, `A mamar noutro telemóvel, ${time} (${sideName(remoteFeed.side)})`, `Tomando en otro móvil, ${time} (${sideName(remoteFeed.side)})`, `Tétée sur un autre appareil, ${time} (${sideName(remoteFeed.side)})`, `Wird auf anderem Gerät gestillt, ${time} (${sideName(remoteFeed.side)})`, `Poppata su altro dispositivo, ${time} (${sideName(remoteFeed.side)})`));
  } else if (state.last_feed_end === 0) {
    parts.push(T(`No feeds yet`, `Ainda sem mamadas`, `Aún sin tomas`, `Pas encore de tétée`, `Noch kein Stillen`, `Ancora nessuna poppata`));
  } else {
    const ago = clockFormatDuration(Math.max(0, now - state.last_feed_end));
    const newestFeed = history[0] ? (history[0].end || history[0].start + history[0].left + history[0].right) : 0;
    const newestBottle = more.bottles && more.bottles[0] ? more.bottles[0].start : 0;
    const wasBottle = newestBottle > newestFeed;
    const side = !wasBottle && state.last_side !== SIDE_NONE ? ` (${sideName(state.last_side)})` : '';
    const remaining = feedSecondsToNext();
    const next = remaining > 0 ? clockFormatDuration(remaining) : '';
    const overdue = Math.max(0, -remaining);
    const passed = overdue >= 60 ? clockFormatDuration(overdue) : '';

    if (wasBottle) {
      parts.push(T(`Last bottle ${ago} ago (${more.bottles[0].ml} ml)`, `Último biberão há ${ago} (${more.bottles[0].ml} ml)`, `Último biberón hace ${ago} (${more.bottles[0].ml} ml)`, `Dernier biberon il y a ${ago} (${more.bottles[0].ml} ml)`, `Letztes Fläschchen vor ${ago} (${more.bottles[0].ml} ml)`, `Ultimo biberon ${ago} fa (${more.bottles[0].ml} ml)`));
    } else {
      parts.push(T(`Last feed ended ${ago} ago${side}`, `A última mamada terminou há ${ago}${side}`, `La última toma terminó hace ${ago}${side}`, `Dernière tétée finie il y a ${ago}${side}`, `Letztes Stillen vor ${ago} beendet${side}`, `Ultima poppata finita ${ago} fa${side}`));
    }
    parts.push(next !== ''
      ? T(`milk time in ${next}`, `Hora do Leite em ${next}`, `hora de la leche en ${next}`, `heure du lait dans ${next}`, `Milchzeit in ${next}`, `ora del latte tra ${next}`)
      : (passed !== ''
        ? T(`milk time passed ${passed} ago`, `passou da hora do leite há ${passed}`, `pasó la hora de la leche hace ${passed}`, `heure du lait dépassée depuis ${passed}`, `Milchzeit seit ${passed} vorbei`, `ora del latte passata da ${passed}`)
        : T(`ready for milk`, `na Hora do Leite`, `hora de la leche`, `prêt pour le lait`, `bereit für Milch`, `ora del latte`)));
  }
  if (state.nap_start !== 0) {
    const nap = clockFormatDuration(Math.max(0, now - state.nap_start));

    parts.push(T(`asleep for ${nap}`, `a dormir há ${nap}`, `dormido hace ${nap}`, `endormi depuis ${nap}`, `schläft seit ${nap}`, `dorme da ${nap}`));
  } else if (today.sleepSeconds > 0) {
    parts.push(T(`sleep ${clockFormatDuration(today.sleepSeconds)}`, `sono ${clockFormatDuration(today.sleepSeconds)}`, `sueño ${clockFormatDuration(today.sleepSeconds)}`, `sommeil ${clockFormatDuration(today.sleepSeconds)}`, `Schlaf ${clockFormatDuration(today.sleepSeconds)}`, `sonno ${clockFormatDuration(today.sleepSeconds)}`));
  }

  const bottleBit = today.bottles > 0 ? `, ${today.bottles} ${T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)} (${today.bottleMl} ml)` : '';

  parts.push(T(`today: ${today.breastFeeds} feeds${bottleBit}, ${today.wet} wet, ${today.dirty} dirty`, `hoje: ${today.breastFeeds} mamadas${bottleBit}, ${today.wet} xixis, ${today.dirty} cocós`, `hoy: ${today.breastFeeds} tomas${bottleBit}, ${today.wet} pis, ${today.dirty} cacas`, `aujourd'hui : ${today.breastFeeds} tétées${bottleBit}, ${today.wet} pipis, ${today.dirty} cacas`, `heute: ${today.breastFeeds}× gestillt${bottleBit}, ${today.wet} nass, ${today.dirty} voll`, `oggi: ${today.breastFeeds} poppate${bottleBit}, ${today.wet} pipì, ${today.dirty} cacche`));
  return parts.join(' · ');
}

// Runs the command; returns what was done ('' = nothing understood)
function voiceRun(action, phrase) {
  const said = phrase || '';

  // Navigation: the four tabs and the pages of Extras
  const tabs = { go_home: 0, go_log: 1, go_extras: 2, go_settings: 3 };

  if (tabs[action] !== undefined) {
    const screen = NAV_SCREENS[tabs[action]];

    voiceCloseLayers();
    go(screen);
    return navLabels()[tabs[action]];
  }
  if (action.indexOf('page_') === 0 && PAGES[action.slice(5)]) {
    voiceCloseLayers();
    openPage(action.slice(5));
    return PAGES[action.slice(5)].title();
  }
  if (action === 'info') {
    return voiceInfoText();
  }
  if (action === 'bottle_log') {
    const parsed = voiceParseBottle(said);

    if (parsed !== null) {
      bottleMl = parsed.ml;
      bottleKind = parsed.kind;
      moreSave('bottles', { start: clockNow(), ml: parsed.ml, kind: parsed.kind });
      bottleChanged();
      happySound();
      refresh();
      const kindText = parsed.kind === 'formula' ? T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`) : T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`);

      return T(`Bottle saved: ${parsed.ml} ml (${kindText})`, `Biberão guardado: ${parsed.ml} ml (${kindText})`, `Biberón guardado: ${parsed.ml} ml (${kindText})`, `Biberon enregistré : ${parsed.ml} ml (${kindText})`, `Fläschchen gespeichert: ${parsed.ml} ml (${kindText})`, `Biberon salvato: ${parsed.ml} ml (${kindText})`);
    }
  }
  if (action === 'open_bottle') {
    voiceCloseLayers();
    bottleHomeEditor();
    return T(`Add a bottle`, `Adicionar biberão`, `Añadir biberón`, `Ajouter un biberon`, `Fläschchen eintragen`, `Aggiungi biberon`);
  }
  if (action === 'open_diaper') {
    voiceCloseLayers();
    diaperHomeEditor(null);
    return T(`Add a diaper`, `Adicionar fralda`, `Añadir pañal`, `Ajouter une couche`, `Windel eintragen`, `Aggiungi pannolino`);
  }
  if (action === 'open_sleep') {
    voiceCloseLayers();
    sleepHomeEditor();
    return T(`Add sleep`, `Adicionar sono`, `Añadir sueño`, `Ajouter un sommeil`, `Schlaf eintragen`, `Aggiungi sonno`);
  }
  if (action === 'sleep_log') {
    const seconds = voiceParseSleepDuration(said);

    if (seconds > 0) {
      const now = clockNow();

      storeInsertNap({ start: now - seconds, seconds: seconds });
      happySound();
      refresh();
      const dur = clockFormatDuration(seconds);

      return T(`Sleep saved: ${dur}`, `Sono guardado: ${dur}`, `Sueño guardado: ${dur}`, `Sommeil enregistré : ${dur}`, `Schlaf gespeichert: ${dur}`, `Sonno salvato: ${dur}`);
    }
  }
  if (action === 'snooze') {
    buzzerStop();
    alertClose();
    feedSnooze(FEED_SNOOZE_S);
    return T(`Snoozed 15 min`, `Adiado 15 min`, `Pospuesto 15 min`, `Reporté de 15 min`, `Um 15 Min. verschoben`, `Rimandato di 15 min`);
  }
  if (action === 'vitd') {
    const today = todayNumber();

    if (vitdGiven(today)) {
      return T(`Vitamin D already logged today`, `Vitamina D já registada hoje`, `Vitamina D ya anotada hoy`, `Vitamine D déjà notée aujourd'hui`, `Vitamin D heute schon eingetragen`, `Vitamina D già segnata oggi`);
    }
    vitdSave(clockNow(), null);
    happySound();
    refresh();
    return T(`Vitamin D given today ✓`, `Vitamina D dada hoje ✓`, `Vitamina D dada hoy ✓`, `Vitamine D donnée aujourd'hui ✓`, `Vitamin D heute gegeben ✓`, `Vitamina D data oggi ✓`);
  }
  if (action === 'burp') {
    if (history.length > 0) {
      history[0].burp = 1;
      history[0].mt = Date.now();
      persist();
      happySound();
      refresh();
      return T(`Burp logged ✓`, `Arroto registado ✓`, `Eructo anotado ✓`, `Rot noté ✓`, `Bäuerchen notiert ✓`, `Ruttino segnato ✓`);
    }
    return T(`No feeds yet`, `Ainda sem mamadas`, `Aún sin tomas`, `Pas encore de tétée`, `Noch kein Stillen`, `Ancora nessuna poppata`);
  }
  if (action === 'stop_sound' || (action === 'finish' && !feedActive() && (lullabyPlaying() || soundPlaying()))) {
    return voiceSoundStop();
  }
  if (action === 'next_song') {
    const playing = lullabyPlaying();

    lullabyStep(1);
    if (!playing) {
      appLullabyPlay(config.lullaby_min);
      lullabyUpdate();
    }
    return songName(config.lullaby_song);
  }
  if (action === 'next_sound') {
    const playing = soundPlaying();

    soundsStep(1);
    if (!playing) {
      soundStart(config.sound_min);
      soundsUpdate();
    }
    return soundNames()[config.sound_id];
  }
  if (action === 'screen_off') {
    voiceCloseLayers();
    sleepNow();
    return T(`Screen off`, `Ecrã apagado`, `Pantalla apagada`, `Écran éteint`, `Bildschirm aus`, `Schermo spento`);
  }
  if (action === 'switch_baby') {
    if (babies.order.length < 2) {
      return T(`Only one baby`, `Apenas um bebé`, `Solo un bebé`, `Un seul bébé`, `Nur ein Baby`, `Solo un bebè`);
    }
    const nextIdx = (babies.order.indexOf(babies.active) + 1) % babies.order.length;
    const nextId = babies.order[nextIdx];

    babySwitch(nextId);
    return babyInfo(nextId).name || '…';
  }
  if (action === 'light') {
    go(SCREEN_LIGHT);
    return T(`Night light`, `Luz de presença`, `Luz nocturna`, `Veilleuse`, `Nachtlicht`, `Luce notturna`);
  }
  if (action === 'light_off') {
    if (currentScreen === SCREEN_LIGHT) {
      go(SCREEN_EXTRAS);
    }
    return T(`Light off`, `Luz desligada`, `Luz apagada`, `Lumière éteinte`, `Licht aus`, `Luce spenta`);
  }
  if (action === 'finish' && feedActive()) {
    appFeedFinish();
    return T(`Feed finished`, `Mamada terminada`, `Toma terminada`, `Tétée terminée`, `Mahlzeit beendet`, `Poppata finita`);
  }
  if ((action === 'pause' && feedActive() && !feedPaused()) || (action === 'resume' && feedActive() && feedPaused())) {
    feedTogglePause();
    refresh();
    return feedPaused() ? T(`Paused`, `Em pausa`, `En pausa`, `En pause`, `Pausiert`, `In pausa`) : T(`Going on`, `A continuar`, `Continuando`, `On continue`, `Weiter`, `Si continua`);
  }
  if (action === 'swap' && feedActive()) {
    feedSwap();
    refresh();
    return sideName(feedCurrentSide());
  }
  if (action === 'left' || action === 'right') {
    const side = action === 'left' ? SIDE_LEFT : SIDE_RIGHT;

    if (feedActive()) {
      if (feedCurrentSide() !== side) {
        feedSwap();
        refresh();
      }
    } else if (!appFeedStart(side)) {
      return '';
    }
    return sideName(side);
  }
  if (action === 'wet' || action === 'dirty' || action === 'both_diaper') {
    const wet = action === 'wet' || action === 'both_diaper';
    const dirty = action === 'dirty' || action === 'both_diaper';
    const record = voiceParseDiaper(said, wet, dirty);

    moreSave('diapers', record);
    diaperSyncDay(clockDayNumber(record.start));
    persist();
    markSet('diaper_at', record.start);
    happySound();
    refresh();
    if (wet && dirty) {
      return T(`Pee & poop saved`, `Xixi e cocó guardados`, `Pis y caca guardados`, `Pipi et caca enregistrés`, `Windel gespeichert`, `Pipì e cacca salvati`);
    }
    if (dirty) {
      const detail = record.poopColor ? ` (${poopColorName(record.poopColor)})` : '';

      return T(`Poop +1${detail}`, `Cocó +1${detail}`, `Caca +1${detail}`, `Selles +1${detail}`, `Stuhl +1${detail}`, `Cacca +1${detail}`);
    }
    return T(`Pee +1`, `Xixi +1`, `Pis +1`, `Pipi +1`, `Nass +1`, `Pipì +1`);
  }
  if ((action === 'nap' && state.nap_start === 0) || (action === 'woke' && state.nap_start !== 0)) {
    appNapToggle();
    refresh();
    return state.nap_start !== 0 ? T(`Nap started`, `Soninho a contar`, `Siesta empezada`, `Sieste commencée`, `Schläfchen läuft`, `Nanna iniziata`) : T(`Woke up`, `Acordou`, `Despertó`, `Réveillé`, `Aufgewacht`, `Sveglio`);
  }
  if (action === 'nap' || action === 'woke') {
    return state.nap_start !== 0 ? T(`Already asleep`, `Já está a dormir`, `Ya duerme`, `Dort déjà`, `Schläft schon`, `Dorme già`) : T(`Already awake`, `Já está acordado`, `Ya está despierto`, `Déjà réveillé`, `Schon wach`, `Già sveglio`);
  }
  if (action === 'lullaby') {
    appLullabyPlay(config.lullaby_min);
    return songName(config.lullaby_song);
  }
  if (action === 'noise') {
    soundStart(config.sound_min);
    return soundNames()[config.sound_id];
  }
  if (action !== '') {
    return T(`No feed running`, `Não há mamada a decorrer`, `No hay toma en curso`, `Pas de tétée en cours`, `Keine Mahlzeit läuft`, `Nessuna poppata in corso`);
  }
  return '';
}

function voiceActionScore(action, phrase) {
  if (!action) {
    return 0;
  }
  if (action === 'bottle_log' || action === 'sleep_log') {
    return 100;
  }
  if (action === 'both_diaper') {
    return 80;
  }
  if (action.indexOf('page_') === 0) {
    return 10 + String(phrase || '').trim().split(/\s+/).length;
  }
  return 40 + String(phrase || '').trim().split(/\s+/).length;
}

// `heard` is one phrase or the list of what the browser thinks it heard (best first)
function voiceAction(heard) {
  const phrases = Array.isArray(heard) ? heard : [heard];
  let action = '';
  let said = phrases[0] || '';
  let bestScore = 0;

  // A voice command is activity: the screen sleep starts counting again
  triggerActivity();
  // A window on top: its own buttons first ("Fechar", "Arrotou")
  for (const phrase of phrases) {
    const pressed = voiceLayerPress(phrase);

    if (pressed !== '') {
      toast(`«${phrase}» → ${pressed}`);
      voiceSpeak(pressed);
      micFloatSync();
      return;
    }
  }

  // Score all alternatives so "biberão 60 ml" always beats a truncated "biberão" alternative
  for (const phrase of phrases) {
    const candidate = voiceMatch(phrase);
    const score = voiceActionScore(candidate, phrase);

    if (score > bestScore) {
      bestScore = score;
      action = candidate;
      said = phrase;
    }
  }

  const done = voiceRun(action, said);

  if (done) {
    toast(`«${said}» → ${done}`);
    // Speak back answers unless a lullaby/sleep sound was just started
    if (action !== 'lullaby' && action !== 'noise' && action !== 'next_song' && action !== 'next_sound') {
      voiceSpeak(done);
    }
  } else {
    toast(T(`Did not understand: «${said}»`, `Não percebi: «${said}»`, `No entendí: «${said}»`, `Pas compris : «${said}»`, `Nicht verstanden: «${said}»`, `Non ho capito: «${said}»`));
  }
}

// ---- The small panel while listening: what is happening, what was heard, and what can be said
// (tapping a phrase does it). Closed by voiceStop.
let voicePanel = null;
// Set while listening: stops without doing anything (the panel's ×, or a tapped phrase)
let voiceCancelNow = null;

function voiceListeningText() {
  return T(`Listening… speak now`, `A ouvir… fala agora`, `Escuchando… habla ahora`, `J'écoute… parlez`, `Ich höre… sprich jetzt`, `Ascolto… parla ora`);
}

// The phrases of voiceHelp() as small buttons, by group; `run(phrase)` on a tap
function voiceHelpChips(parent, run) {
  const help = add(parent, el('div', 'voice-help'));

  for (const group of voiceHelp()) {
    const row = add(help, el('div', 'voice-group'));

    add(row, el('span', 'voice-group-title', group.title));
    for (const phrase of group.items) {
      const chip = add(row, el('button', 'voice-chip', phrase));

      chip.type = 'button';
      chip.addEventListener('click', function voiceChipCb() {
        run(phrase);
      });
    }
  }
  return help;
}

function voicePanelShow(status) {
  voicePanelClose();

  const root = add(document.body, el('div', 'voice-panel'));
  const head = add(root, el('div', 'voice-panel-head'));

  add(head, el('span', 'voice-dot'));

  const statusEl = add(head, el('span', 'voice-status', status));

  // Toggle spoken voice answers (TTS)
  const speakBtn = add(head, el('button', 'voice-tool' + (voiceSpeakEnabled() ? ' on' : ''), voiceSpeakEnabled() ? '🔊' : '🔇'));

  speakBtn.type = 'button';
  speakBtn.setAttribute('aria-label', T(`Spoken feedback`, `Resposta falada`, `Respuesta hablada`, `Réponse vocale`, `Sprachausgabe`, `Risposta vocale`));
  speakBtn.addEventListener('click', function () {
    const next = !voiceSpeakEnabled();

    phoneSet('voice-speak', next);
    speakBtn.classList.toggle('on', next);
    speakBtn.textContent = next ? '🔊' : '🔇';
    clickSound();
  });

  // Switch to keyboard dictation / typing anytime
  const typeBtn = add(head, el('button', 'voice-tool', '⌨'));

  typeBtn.type = 'button';
  typeBtn.setAttribute('aria-label', T(`Type command`, `Escrever comando`, `Escribir comando`, `Écrire commande`, `Befehl tippen`, `Scrivi comando`));
  typeBtn.addEventListener('click', function () {
    voiceCancel();
    voiceTypeShow();
  });

  const close = add(head, el('button', 'voice-close', '×'));

  close.type = 'button';
  close.setAttribute('aria-label', wordCancel());
  close.addEventListener('click', voiceCancel);

  const heard = add(root, el('div', 'voice-heard', ''));

  heard.hidden = true;

  // A window on top: its buttons (only those, so the panel stays small); a page: then the rest
  const layer = voiceLayer();
  const seen = {};
  // Each name once (two pickers both have "Next")
  const pressable = (layer !== null ? voiceLayerButtons(layer) : []).filter(function (node) {
    const words = voicePlain(voiceButtonLabel(node));
    const fresh = seen[words] === undefined;

    seen[words] = true;
    return fresh;
  }).slice(0, 8);

  if (pressable.length > 0) {
    const row = add(add(root, el('div', 'voice-help')), el('div', 'voice-group'));

    add(row, el('span', 'voice-group-title', layer.kind === 'page' ? T(`This page`, `Nesta página`, `En esta página`, `Sur cette page`, `Diese Seite`, `In questa pagina`)
      : T(`This window`, `Nesta janela`, `En esta ventana`, `Dans cette fenêtre`, `Dieses Fenster`, `In questa finestra`)));
    for (const node of pressable) {
      const chip = add(row, el('button', 'voice-chip', voiceButtonLabel(node)));

      chip.type = 'button';
      chip.addEventListener('click', function voiceLayerChipCb() {
        voiceCancel();
        node.click();
        micFloatSync();
      });
    }
  }
  if (layer === null || layer.kind === 'page') {
    voiceHelpChips(root, function (phrase) {
      voiceCancel();
      voiceAction(phrase);
    });
  }
  voicePanel = { root: root, status: statusEl, heard: heard };
}

function voicePanelStatus(text) {
  if (voicePanel !== null) {
    voicePanel.status.textContent = text;
  }
}

// What the recognizer hears so far (shown only: the final words decide)
function voicePanelHeard(text) {
  if (voicePanel !== null && text) {
    voicePanel.heard.hidden = false;
    voicePanel.heard.textContent = `«${text}»`;
  }
}

function voicePanelClose() {
  if (voicePanel !== null) {
    voicePanel.root.remove();
    voicePanel = null;
  }
}

function voiceCancel() {
  if (voiceCancelNow !== null) {
    voiceCancelNow();
  } else {
    voiceStop();
  }
}

function voiceStop() {
  if (voiceRecognizer !== null) {
    const old = voiceRecognizer;

    voiceRecognizer = null;
    try {
      old.abort();
    } catch (error) {
      // Already stopped
    }
  }
  voiceFinishNow = null;
  voiceCancelNow = null;
  voicePanelClose();
  voiceAudioRelease();
  // The screen may have been rebuilt while listening: clear every microphone button
  for (const node of document.querySelectorAll('.mic-btn.listening')) {
    node.classList.remove('listening');
  }
  voiceButton = null;
}

// While listening, the app plays nothing: on iPhone the silent "keep awake" video and Web Audio hold
// the audio session, and the recognizer then gets no sound at all ("heard nothing")
let voiceAudioHeld = false;

function voiceAudioHold() {
  voiceAudioHeld = true;
  awakeVideoStop();
  if (audioContext !== null && audioContext.state === 'running') {
    audioContext.suspend().catch(noop);
  }
}

function voiceAudioRelease() {
  if (!voiceAudioHeld) {
    return;
  }
  voiceAudioHeld = false;
  if (audioContext !== null && audioContext.state === 'suspended') {
    audioContext.resume().catch(noop);
  }
  if (wantAwake() && !wakeHeld()) {
    requestWakeLock();
  }
}

// Fallback that always works: the keyboard's own dictation (🎤 on the iPhone / Android keyboard)
// into a text field, then the same words as the voice commands
function voiceTypeShow() {
  const panel = modal('voice-type');

  label(panel, 'title center', T(`Voice commands`, `Comandos de voz`, `Comandos de voz`, `Commandes vocales`, `Sprachbefehle`, `Comandi vocali`));
  label(panel, 'small muted center', T(`Tap 🎤 on the keyboard, say the command, then OK. You can also type it.`, `Toca no 🎤 do teclado, diz o comando e depois Ok. Também o podes escrever.`, `Toca 🎤 en el teclado, di la orden y luego OK. También puedes escribirla.`, `Touchez 🎤 sur le clavier, dites la commande, puis OK. Vous pouvez aussi l'écrire.`, `Tippe auf 🎤 der Tastatur, sag den Befehl, dann OK. Du kannst ihn auch tippen.`, `Tocca 🎤 sulla tastiera, di' il comando, poi OK. Puoi anche scriverlo.`));

  const form = add(panel, el('form', 'account-form'));
  const input = add(form, el('input', 'text-input'));
  const row = add(form, el('div', 'modal-buttons'));

  input.type = 'text';
  input.autocomplete = 'off';
  input.setAttribute('autocorrect', 'off');
  input.maxLength = 80;
  input.placeholder = T(`e.g. bottle 60 ml, pee and poop, slept 30 min`, `ex.: biberão 60 ml, xixi e cocó, dormiu 30 min`, `ej.: biberón 60 ml, pis y caca, durmió 30 min`, `ex. : biberon 60 ml, pipi et caca, a dormi 30 min`, `z. B. Fläschchen 60 ml, Pipi, 30 Min. geschlafen`, `es.: biberon 60 ml, pipì e cacca, ha dormito 30 min`);
  button(row, 'soft', wordCancel(), alertClose);

  const ok = add(row, el('button', 'btn primary', T(`OK`, `Ok`, `OK`, `OK`, `OK`, `OK`)));

  ok.type = 'submit';
  input.enterKeyHint = 'go';

  let autoTimer = 0;

  function run() {
    const text = input.value.trim();

    clearTimeout(autoTimer);
    if (text === '') {
      input.focus();
      return;
    }
    input.blur();
    alertClose();
    voiceAction(text);
  }

  form.addEventListener('submit', function voiceTypeSubmitCb(event) {
    event.preventDefault();
    run();
  });
  // Dictation types the words in: wait longer if only a bare prefix like "biberão" was dictated
  input.addEventListener('input', function voiceTypeInputCb() {
    clearTimeout(autoTimer);
    if (voiceMatch(input.value) !== '' && !voiceIsPrefixOnly(input.value)) {
      autoTimer = setTimeout(function () {
        if (input.isConnected) {
          run();
        }
      }, VOICE_TYPE_PAUSE_MS);
    }
  });
  voiceHelpChips(panel, function (phrase) {
    clearTimeout(autoTimer);
    alertClose();
    voiceAction(phrase);
  });
  // Inside the tap that opened it, so the keyboard opens on iPhone too
  input.focus();
}

// Nothing came back from the recognizer: say how far it got and offer the keyboard's dictation
function voiceNothingHeard(soundSeen, details, onPhone) {
  let text;

  if (!soundSeen && isAppleTouch()) {
    text = runningStandalone()
      ? T(`The microphone did not open. In the Home Screen app the iPhone often keeps it from the page: use the keyboard's dictation, or open the app in Safari.`, `O microfone não abriu. Na app do ecrã principal o iPhone muitas vezes não o dá à página: usa o ditado do teclado ou abre a app no Safari.`, `El micrófono no se abrió. En la app de la pantalla de inicio el iPhone a menudo no lo da a la página: usa el dictado del teclado o abre la app en Safari.`, `Le micro ne s'est pas ouvert. Dans l'app de l'écran d'accueil, l'iPhone le refuse souvent à la page : utilisez la dictée du clavier ou ouvrez l'app dans Safari.`, `Das Mikrofon ging nicht an. In der Home-Bildschirm-App gibt das iPhone es der Seite oft nicht: nutze das Diktieren der Tastatur oder öffne die App in Safari.`, `Il microfono non si è aperto. Nell'app della schermata Home l'iPhone spesso non lo dà alla pagina: usa la dettatura della tastiera o apri l'app in Safari.`)
      : T(`The microphone did not open. Check that Siri or Dictation is on (Settings › General › Keyboard) and that Safari may use the microphone, or use the keyboard's dictation.`, `O microfone não abriu. Vê se a Siri ou o Ditado estão ligados (Definições › Geral › Teclado) e se o Safari pode usar o microfone, ou usa o ditado do teclado.`, `El micrófono no se abrió. Mira que Siri o el Dictado estén activados (Ajustes › General › Teclado) y que Safari pueda usar el micrófono, o usa el dictado del teclado.`, `Le micro ne s'est pas ouvert. Vérifiez que Siri ou la Dictée sont activés (Réglages › Général › Clavier) et que Safari peut utiliser le micro, ou utilisez la dictée du clavier.`, `Das Mikrofon ging nicht an. Prüfe, ob Siri oder Diktieren an ist (Einstellungen › Allgemein › Tastatur) und Safari das Mikrofon nutzen darf, oder nutze das Diktieren der Tastatur.`, `Il microfono non si è aperto. Controlla che Siri o la Dettatura siano attivi (Impostazioni › Generali › Tastiera) e che Safari possa usare il microfono, o usa la dettatura della tastiera.`);
  } else if (!soundSeen) {
    text = T(`The microphone did not open. Allow it for this site in the browser, or use the keyboard's dictation.`, `O microfone não abriu. Permite-o a este site no browser, ou usa o ditado do teclado.`, `El micrófono no se abrió. Permítelo a este sitio en el navegador, o usa el dictado del teclado.`, `Le micro ne s'est pas ouvert. Autorisez-le pour ce site dans le navigateur, ou utilisez la dictée du clavier.`, `Das Mikrofon ging nicht an. Erlaube es dieser Seite im Browser oder nutze das Diktieren der Tastatur.`, `Il microfono non si è aperto. Consentilo a questo sito nel browser, o usa la dettatura della tastiera.`);
  } else {
    text = T(`The microphone was on but no words came back. Speak close to the phone after "Listening…", or use the keyboard's dictation.`, `O microfone abriu mas não chegaram palavras. Fala perto do telemóvel depois de aparecer "A ouvir…", ou usa o ditado do teclado.`, `El micrófono se abrió pero no llegaron palabras. Habla cerca del móvil después de "Escuchando…", o usa el dictado del teclado.`, `Le micro était ouvert mais aucun mot n'est revenu. Parlez près du téléphone après « J'écoute… », ou utilisez la dictée du clavier.`, `Das Mikrofon war an, aber es kamen keine Wörter. Sprich nah am Handy, nachdem „Ich höre…“ erscheint, oder nutze das Diktieren der Tastatur.`, `Il microfono era aperto ma non sono arrivate parole. Parla vicino al telefono dopo "Ascolto…", o usa la dettatura della tastiera.`);
  }
  if (!isAppleTouch() && !onPhone) {
    // Chrome on Android hands the voice to the phone's speech service
    text += ' ' + T(`On Android the phone's speech service must be Google (Settings › Apps › Default apps › voice input) with your language.`, `No Android o serviço de voz do telemóvel tem de ser o Google (Definições › Apps › Apps predefinidas › entrada de voz) com o teu idioma.`, `En Android el servicio de voz del móvil debe ser Google (Ajustes › Aplicaciones › Aplicaciones predeterminadas › entrada de voz) con tu idioma.`, `Sur Android, le service vocal du téléphone doit être Google (Paramètres › Applis › Applis par défaut › saisie vocale) avec votre langue.`, `Unter Android muss der Sprachdienst des Handys Google sein (Einstellungen › Apps › Standard-Apps › Spracheingabe), mit deiner Sprache.`, `Su Android il servizio vocale del telefono deve essere Google (Impostazioni › App › App predefinite › input vocale) con la tua lingua.`);
  }
  text += ' ' + T(`You can choose the keyboard's dictation for good in Settings › General › Voice recognition.`, `Podes escolher sempre o ditado do teclado em Ajustes › Geral › Reconhecimento de voz.`, `Puedes elegir siempre el dictado del teclado en Ajustes › General › Reconocimiento de voz.`, `Vous pouvez choisir la dictée du clavier pour de bon dans Réglages › Général › Reconnaissance vocale.`, `Du kannst das Tastatur-Diktat dauerhaft in Einstellungen › Allgemein › Spracherkennung wählen.`, `Puoi scegliere sempre la dettatura della tastiera in Impostazioni › Generali › Riconoscimento vocale.`);
  alertShow(MOOD_NORMAL, T(`I heard nothing`, `Não ouvi nada`, `No oí nada`, `Je n'ai rien entendu`, `Nichts gehört`, `Non ho sentito nulla`), text,
    T(`Dictate`, `Ditar`, `Dictar`, `Dicter`, `Diktieren`, `Dettare`), voiceTypeShow,
    T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), alertDismiss);
  // What the recognizer did (language · pack/online · events), to tell why on this phone
  if (details && alertBox !== null) {
    const card = alertBox.querySelector('.modal');
    const buttons = card !== null ? card.querySelector('.modal-buttons') : null;

    if (buttons !== null) {
      card.insertBefore(el('div', 'small muted center voice-details', details), buttons);
    }
  }
}

// Why the microphone could not listen, in words a parent understands
function voiceProblem(code) {
  if (code === 'insecure') {
    alertShow(MOOD_NORMAL, T(`Voice commands`, `Comandos de voz`, `Comandos de voz`, `Commandes vocales`, `Sprachbefehle`, `Comandi vocali`),
      T(`The browser only lets the microphone work on the secure page (https). Or choose the keyboard's dictation in Settings › General › Voice recognition.`, `O browser só deixa usar o microfone na página segura (https). Ou escolhe o ditado do teclado em Ajustes › Geral › Reconhecimento de voz.`, `El navegador solo deja usar el micrófono en la página segura (https). O elige el dictado del teclado en Ajustes › General › Reconocimiento de voz.`, `Le navigateur n'autorise le micro que sur la page sécurisée (https). Ou choisissez la dictée du clavier dans Réglages › Général › Reconnaissance vocale.`, `Der Browser erlaubt das Mikrofon nur auf der sicheren Seite (https). Oder wähle das Tastatur-Diktat in Einstellungen › Allgemein › Spracherkennung.`, `Il browser consente il microfono solo sulla pagina sicura (https). Oppure scegli la dettatura della tastiera in Impostazioni › Generali › Riconoscimento vocale.`),
      secureAvailable() ? T(`How?`, `Como?`, `¿Cómo?`, `Comment ?`, `Wie?`, `Come?`) : T(`OK`, `Ok`, `Vale`, `OK`, `OK`, `OK`),
      secureAvailable() ? function () {
        alertClose();
        secureGuide();
      } : alertDismiss,
      secureAvailable() ? T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`) : null, null);
    return;
  }

  const texts = {
    'not-allowed': T(`Allow the microphone for this site in the browser settings.`, `Permite o microfone a este site nas definições do browser.`, `Permite el micrófono a este sitio en los ajustes del navegador.`, `Autorisez le micro pour ce site dans les réglages du navigateur.`, `Erlaube das Mikrofon für diese Seite in den Browser-Einstellungen.`, `Consenti il microfono a questo sito nelle impostazioni del browser.`),
    'service-not-allowed': isAppleTouch()
      ? T(`On iPhone, turn on Settings › Siri › "Listen for…" or Dictation (Settings › General › Keyboard), and use Safari (not the Home Screen app).`, `No iPhone, ativa a Siri ou o Ditado (Definições › Geral › Teclado › Ativar ditado) e usa o Safari (não a app no ecrã principal).`, `En iPhone, activa Siri o el Dictado (Ajustes › General › Teclado) y usa Safari (no la app de la pantalla de inicio).`, `Sur iPhone, activez Siri ou la Dictée (Réglages › Général › Clavier) et utilisez Safari (pas l'app de l'écran d'accueil).`, `Am iPhone Siri oder Diktieren einschalten (Einstellungen › Allgemein › Tastatur) und Safari nutzen (nicht die Home-Bildschirm-App).`, `Su iPhone attiva Siri o la Dettatura (Impostazioni › Generali › Tastiera) e usa Safari (non l'app nella schermata Home).`)
      : T(`This browser has no voice service here. Try Chrome or Safari.`, `Este browser não tem serviço de voz aqui. Experimenta o Chrome ou o Safari.`, `Este navegador no tiene servicio de voz aquí. Prueba Chrome o Safari.`, `Ce navigateur n'a pas de service vocal ici. Essayez Chrome ou Safari.`, `Dieser Browser hat hier keinen Sprachdienst. Versuch Chrome oder Safari.`, `Questo browser non ha il servizio vocale qui. Prova Chrome o Safari.`),
    'no-speech': T(`I heard nothing. Tap the microphone and speak right away.`, `Não ouvi nada. Toca no microfone e fala logo a seguir.`, `No oí nada. Toca el micrófono y habla enseguida.`, `Je n'ai rien entendu. Touchez le micro et parlez tout de suite.`, `Nichts gehört. Tippe aufs Mikrofon und sprich gleich.`, `Non ho sentito nulla. Tocca il microfono e parla subito.`),
    'audio-capture': T(`No microphone found.`, `Não encontrei o microfone.`, `No encuentro el micrófono.`, `Micro introuvable.`, `Kein Mikrofon gefunden.`, `Microfono non trovato.`),
    'network': T(`Voice recognition needs the internet.`, `O reconhecimento de voz precisa de internet.`, `El reconocimiento de voz necesita internet.`, `La reconnaissance vocale a besoin d'internet.`, `Die Spracherkennung braucht Internet.`, `Il riconoscimento vocale ha bisogno di internet.`),
    'language-not-supported': T(`This browser cannot listen in this language.`, `Este browser não reconhece voz neste idioma.`, `Este navegador no reconoce voz en este idioma.`, `Ce navigateur ne reconnaît pas cette langue.`, `Dieser Browser erkennt diese Sprache nicht.`, `Questo browser non riconosce questa lingua.`),
  };

  if (texts[code]) {
    toast(texts[code]);
  }
}

function voiceListenCb(event) {
  // A second tap while listening: do what was heard so far
  if (voiceRecognizer !== null) {
    if (voiceFinishNow !== null) {
      voiceFinishNow();
    } else {
      voiceStop();
    }
    return;
  }
  // Already listening for the baby's name: the same microphone now waits for a command
  if (hotword !== null && hotword.phase === 'listen') {
    hotwordTouch();
    hotwordCommand(babies.active);
    return;
  }
  const node = event.currentTarget;
  const choice = voicePackChoice();

  // The voice downloaded for the phone (asks again when this language was not downloaded)
  if (choice !== null && choice.mode === 'edge') {
    if (voiceEdgeReady(langCurrent())) {
      voiceEdgeListen(node);
    } else {
      voicePackShow(function (picked) {
        voicePicked(node, picked);
      });
    }
    return;
  }
  // The keyboard's dictation (also the only way without a recognizer, e.g. Firefox)
  if ((choice !== null && choice.mode === 'keyboard') || !voiceSupported()) {
    voiceTypeShow();
    return;
  }
  // Chrome and Safari give the microphone only to secure pages
  if (!window.isSecureContext) {
    voiceProblem('insecure');
    return;
  }
  // The browser's online service: listen now, inside the tap
  if (choice !== null && choice.mode === 'online') {
    voiceListenStart(node, choice);
    return;
  }
  if (choice !== null) {
    voicePackForListen().then(function (now) {
      voiceListenStart(node, now);
    });
    return;
  }
  // First time on this phone (for this language): the browser's pack is used when it is there;
  // otherwise ask (download a pack, one the browser has, the keyboard's dictation, or online)
  const lang = voiceLang();

  voicePackStatus(lang).then(function (status) {
    if (status === 'available') {
      voicePackSave(lang, 'pack');
      voiceListenStart(node, { lang: lang, mode: 'pack', local: true });
      return;
    }
    voicePackShow(function (picked) {
      voicePicked(node, picked);
    });
  });
}

// Listens the way just chosen (called from the tap on the choice)
function voicePicked(node, picked) {
  if (picked.mode === 'keyboard') {
    voiceTypeShow();
  } else if (picked.mode === 'edge') {
    voiceEdgeListen(node);
  } else if (voiceSupported()) {
    voiceListenStart(node, picked);
  }
}

// Listens once with `choice` = { lang, local } (local = the language pack on the phone)
function voiceListenStart(node, choice) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (voiceRecognizer !== null) {
    return;
  }
  voiceButton = node && node.isConnected ? node : document.querySelector('.mic-btn');
  if (voiceButton !== null) {
    voiceButton.classList.add('listening');
  }

  const recognizer = new Recognition();
  let phrases = [];
  let handled = false;
  let quietTimer = 0;
  let limitTimer = 0;
  // The microphone really opened (audiostart): tells "no microphone" from "no words"
  let soundSeen = false;
  // What the recognizer did, shown when nothing was heard (to find out why on a given phone)
  const trail = [];

  // Runs once: the command heard (or "nothing heard"), then the microphone is released
  function finish(problem) {
    clearTimeout(quietTimer);
    clearTimeout(limitTimer);
    if (handled) {
      return;
    }
    handled = true;
    if (recognizer === voiceRecognizer) {
      voiceFinishNow = null;
      voiceStop();
    }
    if (phrases.length > 0) {
      voiceAction(phrases);
    } else if (choice.local && problem && ['no-speech', 'not-allowed', 'audio-capture'].indexOf(problem) < 0) {
      // The pack did not work here: back to the online service on this phone
      voicePackSave(choice.lang, 'online');
      toast(T(`The language pack did not work: the online service will be used. Tap the microphone again.`, `O pacote de idioma não funcionou: vou usar o serviço online. Toca outra vez no microfone.`, `El paquete de idioma no funcionó: se usará el servicio en línea. Toca otra vez el micrófono.`, `Le pack de langue n'a pas marché : le service en ligne sera utilisé. Touchez à nouveau le micro.`, `Das Sprachpaket ging nicht: der Online-Dienst wird genutzt. Tippe nochmal aufs Mikrofon.`, `Il pacchetto lingua non ha funzionato: userò il servizio online. Tocca di nuovo il microfono.`));
    } else if (problem && problem !== 'no-speech') {
      voiceProblem(problem);
    } else {
      voiceNothingHeard(soundSeen, `${choice.lang} · ${choice.local ? 'pack' : 'online'} · ${trail.join(' › ')}`);
    }
  }

  recognizer.lang = choice.lang;
  if (choice.local) {
    // Current spec: processLocally; older Chrome: mode
    if ('processLocally' in recognizer) {
      recognizer.processLocally = true;
    } else {
      recognizer.mode = 'ondevice-only';
    }
  }
  recognizer.continuous = false;
  // Safari (iPhone) often never ends and never marks a result "final": the latest guess is used
  // after a short pause, or as soon as it is final
  recognizer.interimResults = true;
  recognizer.maxAlternatives = 5;
  recognizer.onresult = function (result) {
    const list = result.results;
    const last = list[list.length - 1];

    trail.push('result');
    if (!last || handled) {
      return;
    }
    // Every phrase heard so far, then each alternative of the last one
    let before = '';

    for (let i = 0; i < list.length - 1; i++) {
      if (list[i][0] && list[i][0].transcript) {
        before += list[i][0].transcript + ' ';
      }
    }
    phrases = [];
    for (let i = 0; i < last.length; i++) {
      if (last[i] && last[i].transcript) {
        phrases.push((before + last[i].transcript).trim());
      }
    }
    if (phrases.length === 0) {
      return;
    }
    voicePanelHeard(phrases[0]);
    clearTimeout(quietTimer);
    if (last.isFinal) {
      finish();
      return;
    }
    // Wait longer if only a bare prefix ("biberão") was heard so the user can finish saying "60 ml"
    const onlyPrefix = phrases.every(voiceIsPrefixOnly);
    const hasMatch = !onlyPrefix && phrases.some(function (phrase) {
      return voiceMatch(phrase) !== '';
    });

    quietTimer = setTimeout(finish, hasMatch ? VOICE_QUIET_MS : (onlyPrefix ? Math.round(VOICE_QUIET_MS * 2.5) : VOICE_QUIET_MS * 2));
  };
  recognizer.onerror = function (problem) {
    trail.push(`error:${problem.error}`);
    if (problem.error === 'aborted') {
      finish();
      return;
    }
    finish(problem.error);
  };
  recognizer.onend = function () {
    trail.push('end');
    finish();
  };
  // Speak only once the microphone is really open
  recognizer.onaudiostart = function () {
    trail.push('audio');
    if (!handled) {
      soundSeen = true;
      voicePanelStatus(voiceListeningText());
    }
  };
  recognizer.onsoundstart = function () {
    trail.push('sound');
    soundSeen = true;
  };
  recognizer.onspeechstart = function () {
    trail.push('speech');
    soundSeen = true;
  };
  recognizer.onnomatch = function () {
    trail.push('nomatch');
  };
  voiceRecognizer = recognizer;
  voiceFinishNow = function () {
    trail.push('tap');
    finish();
  };
  voiceCancelNow = function () {
    handled = true;
    clearTimeout(quietTimer);
    clearTimeout(limitTimer);
    if (recognizer === voiceRecognizer) {
      voiceFinishNow = null;
      voiceStop();
    }
  };
  // Never listen forever (Safari keeps the microphone open)
  limitTimer = setTimeout(function () {
    trail.push('9s');
    finish('no-speech');
  }, VOICE_LIMIT_MS);
  voicePanelShow(T(`Opening the microphone…`, `A abrir o microfone…`, `Abriendo el micrófono…`, `Ouverture du micro…`, `Mikrofon wird geöffnet…`, `Apro il microfono…`));
  voiceAudioHold();
  try {
    recognizer.start();
    trail.push('start');
  } catch (error) {
    trail.push(`start:${error.name || error}`);
    finish('service-not-allowed');
  }
}

// Without a recognizer in the browser the button opens the keyboard's dictation
function micButton(parent, className) {
  const node = button(parent, 'soft mic-btn ' + (className || ''), undefined, voiceListenCb);

  node.insertAdjacentHTML('beforeend', MIC_SVG);
  node.setAttribute('aria-label', T(`Voice commands`, `Comandos de voz`, `Comandos de voz`, `Commandes vocales`, `Sprachbefehle`, `Comandi vocali`));
  // Still listening after the screen was rebuilt (a tick, a sync)
  if (voiceRecognizer !== null) {
    node.classList.add('listening');
    voiceButton = node;
  }
  node.classList.toggle('hotword', hotword !== null);
  return node;
}
