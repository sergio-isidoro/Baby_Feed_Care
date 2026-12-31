'use strict';

// ---------------------------------------------------------------- Report for the paediatrician (print / PDF, CSV)

let reportDays = 14;

function reportRows(days) {
  return days.map(function (day) {
    const feeds = isDadOnly() ? [] : history.filter(function (record) {
      return clockDayNumber(record.start) === day;
    });
    const dCounts = diaperCountsForDay(day);
    const bottles = moreList('bottles').filter(function (record) {
      return clockDayNumber(record.start) === day;
    }).sort(function (a, b) {
      return a.start - b.start;
    });
    const bottleEach = bottles.map(function (record) {
      return record.ml;
    });
    const moodEntries = moreList('mood').filter(function (record) {
      return clockDayNumber(record.start) === day;
    });
    const moodTagSet = [];
    let moodWarn = false;

    for (const entry of moodEntries) {
      if (moodIsWarn(entry)) {
        moodWarn = true;
      }
      for (const id of moodTagsList(entry)) {
        if (moodTagSet.indexOf(id) < 0) {
          moodTagSet.push(id);
        }
      }
    }

    return {
      day: day,
      feeds: feeds.length + bottles.length,
      breastFeeds: feeds.length,
      bottleCount: bottles.length,
      bottleEach: bottleEach,
      bottleBreastMl: bottles.reduce(function (sum, record) {
        return sum + (record.kind === 'formula' ? 0 : record.ml);
      }, 0),
      bottleFormulaMl: bottles.reduce(function (sum, record) {
        return sum + (record.kind === 'formula' ? record.ml : 0);
      }, 0),
      minutes: Math.round(feeds.reduce(function (sum, record) {
        return sum + record.left + record.right;
      }, 0) / 60),
      left: Math.round(feeds.reduce(function (sum, record) {
        return sum + record.left;
      }, 0) / 60),
      right: Math.round(feeds.reduce(function (sum, record) {
        return sum + record.right;
      }, 0) / 60),
      sleep: Math.round(naps.filter(function (record) {
        return clockDayNumber(record.start) === day;
      }).reduce(function (sum, record) {
        return sum + record.seconds;
      }, 0) / 60),
      wet: dCounts.wet,
      dirty: dCounts.dirty,
      // null: no dirty diaper that day (no colour)
      poop: dCounts.dirty > 0 ? dCounts.poop : null,
      bottles: bottles.reduce(function (sum, record) {
        return sum + record.ml;
      }, 0),
      moodCount: moodEntries.length,
      moodText: moodTagSet.map(moodTagName).join(', '),
      moodWarn: moodWarn,
      vitd: vitdGiven(day) ? 1 : 0,
      vitdTime: vitdTimeForDay(day),
    };
  });
}

// The colour of a day in the report: a dot and its name, highlighted when worth asking about
function reportPoopCell(row) {
  if (row.poop === null) {
    return '';
  }

  const warn = poopWarn(row.poop, row.day);

  return `<span class="poop-dot${warn ? ' warn' : ''}" style="background:${poopColor(row.poop).hex}"></span> ${warn ? '<b>' : ''}${escapeHtml(poopColorName(row.poop))}${warn ? '</b>' : ''}`;
}

// The colours of the period: how many days each, and the days worth showing the doctor
function reportPoopSummary(rows) {
  const counts = {};
  const warnDays = [];

  for (const row of rows) {
    if (row.poop === null) {
      continue;
    }
    counts[row.poop] = (counts[row.poop] || 0) + 1;
    if (poopWarn(row.poop, row.day)) {
      warnDays.push(row);
    }
  }

  const parts = POOP_COLORS.filter(function (color) {
    return counts[color.id];
  }).map(function (color) {
    return `${color.name[langCurrent()]} ${counts[color.id]} ${wordDay(counts[color.id])}`;
  });

  return { text: parts.join(' · '), warnDays: warnDays };
}

function reportPeeSummary(entries) {
  const counts = {};
  const warnDates = [];

  for (const record of entries) {
    if (!record.wet) {
      continue;
    }

    const id = record.peeColor || '';

    counts[id] = (counts[id] || 0) + 1;
    if (peeColor(id).warn) {
      warnDates.push(`${peeColorName(id)} ${dmyOf(record.start)}`);
    }
  }

  const parts = PEE_COLORS.filter(function (color) {
    return counts[color.id];
  }).map(function (color) {
    return `${color.name[langCurrent()]} (${counts[color.id]})`;
  });

  return { text: parts.join(' · '), warnDates: warnDates };
}

function reportMoodSummary(entries) {
  const tagCounts = {};
  const intCounts = { mild: 0, moderate: 0, intense: 0 };
  const warnItems = [];

  for (const record of entries) {
    const tags = moodTagsList(record);

    for (const id of tags) {
      tagCounts[id] = (tagCounts[id] || 0) + 1;
    }
    if (record.intensity && intCounts[record.intensity] !== undefined) {
      intCounts[record.intensity]++;
    }
    if (moodIsWarn(record)) {
      warnItems.push(`${dmyOf(record.start)} ${timeOf(record.start)} (${moodRecordText(record)})`);
    }
  }

  const tagParts = MOOD_TAGS.filter(function (tag) {
    return tagCounts[tag.id];
  }).map(function (tag) {
    return `${tag.name[langCurrent()]} ${tagCounts[tag.id]}`;
  });
  const intParts = MOOD_INTENSITIES.filter(function (item) {
    return intCounts[item.id] > 0;
  }).map(function (item) {
    return `${item.name[langCurrent()]} ${intCounts[item.id]}`;
  });

  return {
    text: tagParts.join(' · '),
    intensityText: intParts.join(' · '),
    intenseCount: intCounts.intense,
    feverCount: tagCounts.fever || 0,
    warnItems: warnItems,
  };
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function reportBottleDayText(row) {
  if (row.bottleCount === 0) {
    return '0';
  }
  const counts = new Map();

  for (const ml of row.bottleEach) {
    counts.set(ml, (counts.get(ml) || 0) + 1);
  }
  return Array.from(counts.entries()).map(function (entry) {
    return `${entry[1]}x ${entry[0]}ml`;
  }).join(', ');
}

function reportHeaders() {
  if (isDadOnly()) {
    return [
      T(`Day`, `Dia`, `Día`, `Jour`, `Tag`, `Giorno`),
      T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`),
      T(`Sleep (min)`, `Sono (min)`, `Sueño (min)`, `Sommeil (min)`, `Schlaf (min)`, `Sonno (min)`),
      T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`),
      T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
      T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`),
      T(`Mood`, `Disposição`, `Ánimo`, `Humeur`, `Befinden`, `Umore`),
      T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`),
    ];
  }
  return [
    T(`Day`, `Dia`, `Día`, `Jour`, `Tag`, `Giorno`),
    T(`Breastfeeds`, `Mamadas`, `Tomas pecho`, `Tétées`, `Stillen`, `Poppate`),
    T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`),
    T(`Min`, `Min`, `Min`, `Min`, `Min`, `Min`),
    T(`Sleep (min)`, `Sono (min)`, `Sueño (min)`, `Sommeil (min)`, `Schlaf (min)`, `Sonno (min)`),
    T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`),
    T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
    T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`),
    T(`Mood`, `Disposição`, `Ánimo`, `Humeur`, `Befinden`, `Umore`),
    T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`),
  ];
}

function reportCsvCb(rows) {
  return function () {
    const dadMode = isDadOnly();
    const csvDailyHeaders = dadMode
      ? [
        T(`Day`, `Dia`, `Día`, `Jour`, `Tag`, `Giorno`),
        T(`Bottles (count)`, `Biberões (n.º)`, `Biberones (n.º)`, `Biberons (nb)`, `Fläschchen (Anz.)`, `Biberon (n.)`),
        T(`Bottles (ml each)`, `Biberões (ml cada)`, `Biberones (ml cada)`, `Biberons (ml chacun)`, `Fläschchen (ml einzeln)`, `Biberon (ml ciascuno)`),
        T(`Bottles (total ml)`, `Biberões (total ml)`, `Biberones (total ml)`, `Biberons (total ml)`, `Fläschchen (gesamt ml)`, `Biberon (totale ml)`),
        T(`Sleep (min)`, `Sono (min)`, `Sueño (min)`, `Sommeil (min)`, `Schlaf (min)`, `Sonno (min)`),
        T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`),
        T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
        T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`),
        T(`Mood (count)`, `Disposição (n.º)`, `Ánimo (n.º)`, `Humeur (nb)`, `Befinden (Anz.)`, `Umore (n.)`),
        T(`Mood (summary)`, `Disposição (resumo)`, `Ánimo (resumen)`, `Humeur (résumé)`, `Befinden (Übersicht)`, `Umore (riepilogo)`),
        T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`),
      ]
      : [
        T(`Day`, `Dia`, `Día`, `Jour`, `Tag`, `Giorno`),
        T(`Total feedings`, `Total alimentações`, `Total tomas`, `Total repas`, `Mahlzeiten gesamt`, `Pasti totali`),
        T(`Breastfeeds`, `Mamadas`, `Tomas pecho`, `Tétées`, `Stillen`, `Poppate`),
        T(`Bottles (count)`, `Biberões (n.º)`, `Biberones (n.º)`, `Biberons (nb)`, `Fläschchen (Anz.)`, `Biberon (n.)`),
        T(`Bottles (ml each)`, `Biberões (ml cada)`, `Biberones (ml cada)`, `Biberons (ml chacun)`, `Fläschchen (ml einzeln)`, `Biberon (ml ciascuno)`),
        T(`Bottles (total ml)`, `Biberões (total ml)`, `Biberones (total ml)`, `Biberons (total ml)`, `Fläschchen (gesamt ml)`, `Biberon (totale ml)`),
        T(`Min`, `Min`, `Min`, `Min`, `Min`, `Min`),
        T(`Sleep (min)`, `Sono (min)`, `Sueño (min)`, `Sommeil (min)`, `Schlaf (min)`, `Sonno (min)`),
        T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`),
        T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
        T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`),
        T(`Mood (count)`, `Disposição (n.º)`, `Ánimo (n.º)`, `Humeur (nb)`, `Befinden (Anz.)`, `Umore (n.)`),
        T(`Mood (summary)`, `Disposição (resumo)`, `Ánimo (resumen)`, `Humeur (résumé)`, `Befinden (Übersicht)`, `Umore (riepilogo)`),
        T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`),
      ];
    const lines = [csvDailyHeaders.join(';')];

    for (const row of rows) {
      if (dadMode) {
        lines.push([dmy(row.day), row.bottleCount, row.bottleCount ? reportBottleDayText(row) : '', row.bottles, row.sleep, row.wet, row.dirty, row.poop === null ? '' : poopColorName(row.poop), row.moodCount, row.moodText, row.vitd ? (row.vitdTime ? timeOf(row.vitdTime) : '✓') : ''].join(';'));
      } else {
        lines.push([dmy(row.day), row.feeds, row.breastFeeds, row.bottleCount, row.bottleCount ? reportBottleDayText(row) : '', row.bottles, row.minutes, row.sleep, row.wet, row.dirty, row.poop === null ? '' : poopColorName(row.poop), row.moodCount, row.moodText, row.vitd ? (row.vitdTime ? timeOf(row.vitdTime) : '✓') : ''].join(';'));
      }
    }
    lines.push('');
    lines.push((dadMode
      ? [
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
        'ml',
      ]
      : [
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
        `${sideName(SIDE_LEFT)} (min)`,
        `${sideName(SIDE_RIGHT)} (min)`,
        'ml',
        T(`Burp`, `Arroto`, `Eructo`, `Rot`, `Bäuerchen`, `Ruttino`),
      ]).join(';'));

    const firstDay = rows[0].day;
    const csvEntries = (dadMode ? [] : history.filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).map(function (record) {
      return {
        start: record.start,
        type: T(`Breastfeed`, `Mamada`, `Toma pecho`, `Tétée`, `Stillen`, `Poppata`),
        left: Math.round(record.left / 60),
        right: Math.round(record.right / 60),
        ml: '',
        burp: record.burp ? 1 : 0,
      };
    })).concat(moreList('bottles').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).map(function (record) {
      const kindText = record.kind === 'formula'
        ? T(`Bottle (formula)`, `Biberão (fórmula)`, `Biberón (fórmula)`, `Biberon (lait inf.)`, `Fläschchen (Pre)`, `Biberon (artificiale)`)
        : T(`Bottle (breast milk)`, `Biberão (leite materno)`, `Biberón (leche materna)`, `Biberon (lait maternel)`, `Fläschchen (Muttermilch)`, `Biberon (latte materno)`);

      return { start: record.start, type: kindText, left: '', right: '', ml: record.ml, burp: '' };
    })).sort(function (a, b) {
      return a.start - b.start;
    });

    for (const entry of csvEntries) {
      if (dadMode) {
        lines.push([`${dmyOf(entry.start)} ${timeOf(entry.start)}`, entry.type, entry.ml].join(';'));
      } else {
        lines.push([`${dmyOf(entry.start)} ${timeOf(entry.start)}`, entry.type, entry.left, entry.right, entry.ml, entry.burp].join(';'));
      }
    }

    const csvDiapers = moreList('diapers').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) {
      return a.start - b.start;
    });

    if (csvDiapers.length > 0) {
      lines.push('');
      lines.push([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Diaper type`, `Tipo de fralda`, `Tipo de pañal`, `Type de couche`, `Windeltyp`, `Tipo pannolino`),
        T(`Pee amount`, `Xixi quantidade`, `Pis cantidad`, `Pipi quantité`, `Pipi Menge`, `Pipì quantità`),
        T(`Pee colour`, `Xixi cor`, `Pis color`, `Pipi couleur`, `Pipi Farbe`, `Pipì colore`),
        T(`Poop colour`, `Cocó cor`, `Caca color`, `Selles couleur`, `Stuhl Farbe`, `Cacca colore`),
        T(`Poop consistency`, `Cocó consistência`, `Caca consistencia`, `Selles consistance`, `Stuhl Konsistenz`, `Cacca consistenza`),
        T(`Poop amount`, `Cocó quantidade`, `Caca cantidad`, `Selles quantité`, `Stuhl Menge`, `Cacca quantità`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ].join(';'));
      for (const d of csvDiapers) {
        const type = d.wet && d.dirty
          ? `${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)} + ${T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)}`
          : (d.dirty ? T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`) : T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`));

        lines.push([
          `${dmyOf(d.start)} ${timeOf(d.start)}`,
          type,
          d.wet ? optionLabel(peeAmountOptions(), d.peeAmount) : '',
          d.wet ? peeColorName(d.peeColor) : '',
          d.dirty ? poopColorName(d.poopColor) : '',
          d.dirty ? optionLabel(poopTextureOptions(), d.poopTexture) : '',
          d.dirty ? optionLabel(poopAmountOptions(), d.poopAmount) : '',
          (d.note || '').replace(/;/g, ','),
        ].join(';'));
      }
    }

    const csvMood = moreList('mood').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) {
      return a.start - b.start;
    });

    if (csvMood.length > 0) {
      lines.push('');
      lines.push([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`),
        T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ].join(';'));
      for (const m of csvMood) {
        lines.push([
          `${dmyOf(m.start)} ${timeOf(m.start)}`,
          moodTagsList(m).map(moodTagName).join(', '),
          m.intensity ? moodIntensityName(m.intensity) : '',
          (m.note || '').replace(/;/g, ','),
        ].join(';'));
      }
    }

    const csvVitd = vitdAllEntries().filter(function (item) {
      return item.day >= firstDay;
    }).sort(function (a, b) {
      return a.day - b.day;
    });

    if (csvVitd.length > 0) {
      lines.push('');
      lines.push([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`),
      ].join(';'));
      for (const v of csvVitd) {
        lines.push([
          v.start ? `${dmy(v.day)} ${timeOf(v.start)}` : dmy(v.day),
          T(`Vitamin D given`, `Vitamina D dada`, `Vitamina D dada`, `Vitamine D donnée`, `Vitamin D gegeben`, `Vitamina D data`),
        ].join(';'));
      }
    }

    const csvTemp = moreList('temp').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) {
      return a.start - b.start;
    });

    if (csvTemp.length > 0) {
      lines.push('');
      lines.push([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Temperature`, `Temperatura`, `Temperatura`, `Température`, `Temperatur`, `Temperatura`),
        T(`Site`, `Local`, `Zona`, `Zone`, `Messort`, `Sede`),
        T(`Fever`, `Febre`, `Fiebre`, `Fièvre`, `Fieber`, `Febbre`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ].join(';'));
      for (const t of csvTemp) {
        lines.push([
          `${dmyOf(t.start)} ${timeOf(t.start)}`,
          typeof tempFormat === 'function' ? tempFormat(t.tempC) : `${t.tempC} °C`,
          typeof tempMethodName === 'function' ? tempMethodName(t.method) : (t.method || ''),
          typeof tempIsFever === 'function' && tempIsFever(t.tempC) ? '1' : '0',
          (t.note || '').replace(/;/g, ','),
        ].join(';'));
      }
    }

    const csvMeds = moreList('meds').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) {
      return a.start - b.start;
    });

    if (csvMeds.length > 0) {
      lines.push('');
      lines.push([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Medication`, `Medicamento`, `Medicamento`, `Médicament`, `Medikament`, `Farmaco`),
        T(`Dose`, `Dose`, `Dosis`, `Dose`, `Dosis`, `Dose`),
        T(`Interval (h)`, `Intervalo (h)`, `Intervalo (h)`, `Intervalle (h)`, `Abstand (h)`, `Intervallo (h)`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ].join(';'));
      for (const m of csvMeds) {
        lines.push([
          `${dmyOf(m.start)} ${timeOf(m.start)}`,
          (m.name || '').replace(/;/g, ','),
          (m.dose || '').replace(/;/g, ','),
          m.intervalH ? String(m.intervalH) : '',
          (m.note || '').replace(/;/g, ','),
        ].join(';'));
      }
    }

    const csvSolids = moreList('solids').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) {
      return a.start - b.start;
    });

    if (csvSolids.length > 0) {
      lines.push('');
      lines.push([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Food`, `Alimento`, `Alimento`, `Aliment`, `Lebensmittel`, `Alimento`),
        T(`Reaction`, `Reação`, `Reacción`, `Réaction`, `Reaktion`, `Reazione`),
        T(`Allergens`, `Alergénios`, `Alérgenos`, `Allergènes`, `Allergene`, `Allergeni`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ].join(';'));
      for (const s of csvSolids) {
        const algText = Array.isArray(s.allergens) && typeof solidAllergenName === 'function' ? s.allergens.map(solidAllergenName).join(', ') : '';

        lines.push([
          `${dmyOf(s.start)} ${timeOf(s.start)}`,
          (s.food || '').replace(/;/g, ','),
          typeof solidReactionObj === 'function' ? solidReactionObj(s.reaction).name[langCurrent()] : (s.reaction || ''),
          algText,
          [s.allergyWarn ? 'ALLERGY' : '', s.allergyNote || '', s.note || ''].filter(Boolean).join(' ').replace(/;/g, ','),
        ].join(';'));
      }
    }

    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');

    link.href = URL.createObjectURL(blob);
    link.download = `${reportFileBase()}.csv`;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      URL.revokeObjectURL(link.href);
      link.remove();
    }, 1000);
  };
}

function reportFileBase() {
  const prefix = T('doctor-report', 'relatorio-pediatra', 'informe-pediatra', 'rapport-pediatre', 'kinderarzt-bericht', 'resoconto-pediatra');

  return `${prefix}-${fileSafe(config.name)}-${dmyFile(todayNumber())}`;
}

function doctorReportPdf(days, rows) {
  const dadMode = isDadOnly();
  const sum = function (key) {
    return rows.reduce(function (total, row) {
      return total + row[key];
    }, 0);
  };
  const totalFeedings = sum('feeds');
  const totalBreast = sum('breastFeeds');
  const totalBottleCount = sum('bottleCount');
  const totalBottleMl = sum('bottles');
  const totalBreastMl = sum('bottleBreastMl');
  const totalFormulaMl = sum('bottleFormulaMl');
  const firstDay = days[0];
  const growth = moreList('growth')[0];
  const done = vaccines().filter(vaccineDone).length;
  const ageMonths = Math.max(0, Math.floor(ageMonthsAt(clockNow())));
  const poops = reportPoopSummary(rows);
  const periodMood = moreList('mood').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) {
    return b.start - a.start;
  });
  const periodMoodSum = reportMoodSummary(periodMood);
  const detailEntries = (dadMode ? [] : history.filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).map(function (record) {
    return { start: record.start, kind: 'breast', record: record };
  })).concat(moreList('bottles').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).map(function (record) {
    return { start: record.start, kind: 'bottle', record: record };
  })).sort(function (a, b) {
    return b.start - a.start;
  });
  const periodDiapers = moreList('diapers').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) {
    return b.start - a.start;
  });
  const periodVitd = vitdAllEntries().filter(function (item) {
    return item.day >= firstDay;
  });

  function renderAt(scale) {
    const margin = Math.round(24 * Math.max(0.65, scale));
    const width = PDF_W - 2 * margin;
    const headerH = Math.round(42 * scale);
    const titleSize = 14 * scale;
    const subSize = 7.8 * scale;
    const hSize = 8.6 * scale;
    const bodySize = 6.9 * scale;
    const lineH = 9.2 * scale;
    const padX = 3;
    const padY = Math.max(0.8, 2.2 * scale);
    const doc = new PdfDoc();
    let page = 0;
    let y = 0;

    function newPage() {
      doc.addPage();
      page++;
      doc.rect(0, 0, PDF_W, headerH, '#ffe3ee');
      doc.text(margin, headerH * 0.48, `${config.name} - ${T(`Report for the doctor`, `Relatório para o pediatra`, `Informe para el pediatra`, `Rapport pour le pédiatre`, `Bericht für den Kinderarzt`, `Resoconto per il pediatra`)}`, titleSize, { bold: true, color: '#e0507f' });
      doc.text(margin, headerH * 0.80, `${T(`Born`, `Nascimento`, `Nacimiento`, `Naissance`, `Geboren`, `Nascita`)}: ${dmy(babyBornDay())} · ${clockFormatAge(config.birth_year, config.birth_month, config.birth_day)} · ${T(`Period`, `Período`, `Periodo`, `Période`, `Zeitraum`, `Periodo`)}: ${dmy(days[0])} -> ${dmy(days[days.length - 1])} (${days.length} ${wordDay(days.length)})`, subSize, { color: '#7a4d61' });
      doc.text(margin, PDF_H - 16, 'Baby Feed Care', 7, { color: '#aaaaaa' });
      doc.text(PDF_W - margin, PDF_H - 16, String(page), 7, { color: '#aaaaaa', align: 'right' });
      y = headerH + 10 * scale;
    }

    function ensure(height) {
      if (y + height > PDF_H - 26) {
        newPage();
      }
    }

    function heading(text) {
      ensure(hSize + 18);
      y += 6 * scale;
      doc.text(margin, y + hSize, text, hSize, { bold: true, color: '#e0507f' });
      y += hSize + 3.5 * scale;
    }

    function table(headers, tableRows, ratios, aligns, fontSize) {
      const fs = fontSize || bodySize;
      const lh = fs * (scale < 0.7 ? 1.18 : 1.28);
      const cols = ratios.map(function (r) {
        return width * r;
      });
      const drawHeader = function () {
        if (!headers) {
          return;
        }
        const hLines = headers.map(function (cell, i) {
          return pdfWrap(cell, cols[i] - padX * 2, fs, true);
        });
        const rowH = Math.max(1, ...hLines.map(function (l) { return l.length; })) * lh + padY * 2;

        doc.rect(margin, y, width, rowH, '#fff1f6');
        let x = margin;

        headers.forEach(function (cell, i) {
          const ax = aligns && aligns[i] === 'r' ? x + cols[i] - padX : x + padX;
          const opts = { bold: true, color: '#8a3a5c', align: aligns && aligns[i] === 'r' ? 'right' : 'left' };

          hLines[i].forEach(function (ln, li) {
            doc.text(ax, y + padY + fs + li * lh, ln, fs, opts);
          });
          x += cols[i];
        });
        y += rowH;
      };

      ensure(lh * 2 + 8);
      drawHeader();
      tableRows.forEach(function (r, ri) {
        const wrapped = r.map(function (cell, i) {
          return pdfWrap(cell, cols[i] - padX * 2, fs, false);
        });
        const rowH = Math.max(1, ...wrapped.map(function (l) { return l.length; })) * lh + padY * 2;

        if (y + rowH > PDF_H - 26) {
          newPage();
          drawHeader();
        }
        if (ri % 2 === 1) {
          doc.rect(margin, y, width, rowH, '#faf8f9');
        }
        let x = margin;

        wrapped.forEach(function (linesList, i) {
          const ax = aligns && aligns[i] === 'r' ? x + cols[i] - padX : x + padX;
          const opts = { color: '#2b2b2b', align: aligns && aligns[i] === 'r' ? 'right' : 'left' };

          linesList.forEach(function (ln, li) {
            doc.text(ax, y + padY + fs + li * lh, ln, fs, opts);
          });
          x += cols[i];
        });
        doc.line(margin, y + rowH, margin + width, y + rowH, '#ececec', 0.4);
        y += rowH;
      });
      y += 3 * scale;
    }

    newPage();

    // Summary
    heading(T(`Summary`, `Resumo`, `Resumen`, `Résumé`, `Zusammenfassung`, `Riepilogo`));
    const bottleBreakdown = totalBottleCount > 0
      ? ` (${[totalBreastMl > 0 ? `${T(`Breast milk`, `Materno`, `Materna`, `Maternel`, `Muttermilch`, `Materno`)} ${totalBreastMl} ml` : '', totalFormulaMl > 0 ? `${T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)} ${totalFormulaMl} ml` : ''].filter(Boolean).join(' · ')}; ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${Math.round(totalBottleMl / totalBottleCount)} ml/${T(`bottle`, `biberão`, `biberón`, `biberon`, `Fläschchen`, `biberon`)})`
      : '';
    const sumRows = dadMode
      ? [
        [T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`), `${totalBottleCount} · ${(totalBottleCount / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} · ${totalBottleMl} ml ${T(`total`, `total`, `total`, `total`, `gesamt`, `totale`)}${bottleBreakdown} · ${Math.round(totalBottleMl / days.length)} ml/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}`],
        [T(`Sleep a day`, `Sono por dia`, `Sueño al día`, `Sommeil par jour`, `Schlaf pro Tag`, `Sonno al giorno`), clockFormatDuration(Math.round((sum('sleep') * 60) / days.length))],
        [T(`Diapers a day (wet / dirty)`, `Fraldas por dia (xixi / cocó)`, `Pañales al día (pis / caca)`, `Couches par jour (pipi / selles)`, `Windeln pro Tag (nass / Stuhl)`, `Pannolini al giorno (pipì / cacca)`), `${(sum('wet') / days.length).toFixed(1)} / ${(sum('dirty') / days.length).toFixed(1)}`],
      ]
      : [
        [T(`Total feedings`, `Total de alimentações`, `Total de tomas`, `Total des repas`, `Mahlzeiten gesamt`, `Pasti totali`), `${totalFeedings} (${totalBreast} ${T(`breastfeeds`, `mamadas`, `tomas pecho`, `tétées`, `Stillmahlzeiten`, `poppate`)} · ${totalBottleCount} ${T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)}) · ${(totalFeedings / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}`],
        [T(`Breastfeeding`, `Mamadas (peito)`, `Tomas al pecho`, `Allaitement`, `Stillen`, `Poppate al seno`), `${totalBreast} · ${(totalBreast / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} · ${Math.round(sum('minutes') / days.length)} min/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} (${sideName(SIDE_LEFT)} ${Math.round(sum('left') / days.length)} / ${sideName(SIDE_RIGHT)} ${Math.round(sum('right') / days.length)})`],
        [T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`), `${totalBottleCount} · ${totalBottleMl} ml ${T(`total`, `total`, `total`, `total`, `gesamt`, `totale`)}${bottleBreakdown} · ${Math.round(totalBottleMl / days.length)} ml/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}`],
        [T(`Sleep a day`, `Sono por dia`, `Sueño al día`, `Sommeil par jour`, `Schlaf pro Tag`, `Sonno al giorno`), clockFormatDuration(Math.round((sum('sleep') * 60) / days.length))],
        [T(`Diapers a day (wet / dirty)`, `Fraldas por dia (xixi / cocó)`, `Pañales al día (pis / caca)`, `Couches par jour (pipi / selles)`, `Windeln pro Tag (nass / Stuhl)`, `Pannolini al giorno (pipì / cacca)`), `${(sum('wet') / days.length).toFixed(1)} / ${(sum('dirty') / days.length).toFixed(1)}`],
      ];

    if (poops.text !== '') {
      sumRows.push([T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`), poops.text + (poops.warnDays.length > 0 ? ` | ${T(`Doctor: `, `Pediatra: `, `Pediatra: `, `Pédiatre : `, `Arzt: `, `Pediatra: `)}${poops.warnDays.map(function (r) { return `${poopColorName(r.poop)} ${dmy(r.day)}`; }).join(', ')}` : '')]);
    }
    if (periodMood.length > 0) {
      sumRows.push([T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`), `${periodMood.length} · ${[periodMoodSum.text, periodMoodSum.intensityText].filter(Boolean).join(' · ')}`]);
    }
    sumRows.push([T(`Vitamin D days`, `Dias com vitamina D`, `Días con vitamina D`, `Jours avec vitamine D`, `Tage mit Vitamin D`, `Giorni con vitamina D`), `${sum('vitd')} / ${days.length} (${Math.round((sum('vitd') * 100) / days.length)}%)`]);
    if (growth) {
      sumRows.push([`${T(`Last measurement`, `Última medição`, `Última medición`, `Dernière mesure`, `Letzte Messung`, `Ultima misurazione`)} (${shortDate(growth.start)})`, [growth.weight ? `${(growth.weight / 1000).toFixed(2)} kg ${growthPercentileText(growth, 'weight')}` : '', growth.length ? `${growth.length / 10} cm ${growthPercentileText(growth, 'length')}` : '', growth.head ? `Ø ${growth.head / 10} cm ${growthPercentileText(growth, 'head')}` : ''].filter(Boolean).join(' · ')]);
    }
    sumRows.push([T(`Vaccine visits marked done`, `Vacinas marcadas como feitas`, `Vacunas marcadas`, `Vaccins notés`, `Impftermine erledigt`, `Vaccini segnati`), `${done} / ${vaccines().filter(function (v) { return v.months <= ageMonths; }).length}`]);
    table(null, sumRows, [0.30, 0.70], ['', ''], bodySize);

    // Day by day (8 columns in single-dad mode, 10 otherwise, balanced for portrait A4)
    heading(T(`Day by day`, `Dia a dia`, `Día a día`, `Jour par jour`, `Tag für Tag`, `Giorno per giorno`));
    const dailyRows = rows.slice().reverse().map(function (row) {
      const poopCell = row.poop === null ? '' : poopColorName(row.poop) + (poopWarn(row.poop, row.day) ? ' (!)' : '');
      const moodCell = row.moodCount > 0 ? `${row.moodText}${row.moodWarn ? ' (!)' : ''}` : '';
      const vitdCell = row.vitd ? (row.vitdTime ? `✓ ${timeOf(row.vitdTime)}` : '✓') : '';

      if (dadMode) {
        return [
          dayName(row.day),
          reportBottleDayText(row),
          String(row.sleep),
          String(row.wet),
          String(row.dirty),
          poopCell,
          moodCell,
          vitdCell,
        ];
      }
      return [
        dayName(row.day),
        String(row.breastFeeds),
        reportBottleDayText(row),
        String(row.minutes),
        String(row.sleep),
        String(row.wet),
        String(row.dirty),
        poopCell,
        moodCell,
        vitdCell,
      ];
    });

    if (dadMode) {
      dailyRows.push([
        T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`),
        `${totalBottleCount} (${totalBottleMl} ml)`,
        String(sum('sleep')),
        String(sum('wet')),
        String(sum('dirty')),
        '',
        String(sum('moodCount')),
        String(sum('vitd')),
      ]);
      table(reportHeaders(), dailyRows, [0.13, 0.17, 0.095, 0.06, 0.06, 0.175, 0.20, 0.11], ['', '', 'r', 'r', 'r', '', '', ''], Math.max(4.0, bodySize * 0.92));
    } else {
      dailyRows.push([
        T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`),
        String(totalBreast),
        `${totalBottleCount} (${totalBottleMl} ml)`,
        String(sum('minutes')),
        String(sum('sleep')),
        String(sum('wet')),
        String(sum('dirty')),
        '',
        String(sum('moodCount')),
        String(sum('vitd')),
      ]);
      table(reportHeaders(), dailyRows, [0.11, 0.065, 0.135, 0.06, 0.075, 0.05, 0.05, 0.16, 0.185, 0.11], ['', 'r', '', 'r', 'r', 'r', 'r', '', '', ''], Math.max(4.0, bodySize * 0.92));
    }

    // Feedings / bottles detail
    if (detailEntries.length > 0) {
      heading(dadMode
        ? T(`Bottles detail`, `Detalhe de biberões`, `Detalle de biberones`, `Détail des biberons`, `Fläschchen-Details`, `Dettaglio biberon`)
        : T(`Feedings detail (breastfeeds & bottles)`, `Detalhe de mamadas e biberões`, `Detalle de tomas y biberones`, `Détail des tétées et biberons`, `Details zu Stillen & Fläschchen`, `Dettaglio poppate e biberon`));
      table([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
        T(`Details`, `Detalhe`, `Detalle`, `Détail`, `Details`, `Dettaglio`),
        dadMode
          ? T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`)
          : T(`Amount / Time`, `Quantidade / Tempo`, `Cantidad / Tiempo`, `Quantité / Durée`, `Menge / Dauer`, `Quantità / Durata`),
      ], detailEntries.map(function (entry) {
        if (entry.kind === 'bottle') {
          const b = entry.record;
          const kindLabel = b.kind === 'formula'
            ? T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)
            : T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`);

          return [formatWhen(b.start), T(`Bottle`, `Biberão`, `Biberón`, `Biberon`, `Fläschchen`, `Biberon`), kindLabel, `${b.ml} ml`];
        }
        const r = entry.record;
        const burpTag = r.burp ? ` · ${T(`burp`, `arroto`, `eructo`, `rot`, `Bäuerchen`, `ruttino`)} ✓` : '';

        return [formatWhen(r.start), T(`Breastfeed`, `Mamada`, `Toma pecho`, `Tétée`, `Stillen`, `Poppata`), `${sideName(SIDE_LEFT)} ${Math.round(r.left / 60)} min · ${sideName(SIDE_RIGHT)} ${Math.round(r.right / 60)} min${burpTag}`, `${Math.round((r.left + r.right) / 60)} min`];
      }), [0.24, 0.16, 0.42, 0.18], ['', '', '', 'r'], bodySize * 0.94);
    }

    // Diapers detail
    if (periodDiapers.length > 0) {
      heading(T(`Diapers detail`, `Detalhe de fraldas`, `Detalle de pañales`, `Détail des couches`, `Windeldetails`, `Dettaglio pannolini`));
      table([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`),
        T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ], periodDiapers.map(function (d) {
        const peeText = d.wet ? [optionLabel(peeAmountOptions(), d.peeAmount), peeColorName(d.peeColor)].filter(Boolean).join(' · ') : '';
        const poopText = d.dirty ? [poopColorName(d.poopColor), optionLabel(poopTextureOptions(), d.poopTexture), optionLabel(poopAmountOptions(), d.poopAmount)].filter(Boolean).join(' · ') : '';

        return [formatWhen(d.start), peeText, poopText, d.note || ''];
      }), [0.22, 0.24, 0.30, 0.24], ['', '', '', ''], bodySize * 0.94);
    }

    // Mood detail
    if (periodMood.length > 0) {
      heading(T(`Mood & symptoms detail`, `Detalhe de disposição e sintomas`, `Detalle de ánimo y síntomas`, `Détail humeur et symptômes`, `Befinden & Symptome`, `Dettaglio umore e sintomi`));
      table([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`),
        T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ], periodMood.map(function (m) {
        return [formatWhen(m.start), moodTagsList(m).map(moodTagName).join(', '), m.intensity ? moodIntensityName(m.intensity) : '', m.note || ''];
      }), [0.22, 0.32, 0.16, 0.30], ['', '', '', ''], bodySize * 0.94);
    }

    // Vitamin D detail
    if (periodVitd.length > 0) {
      heading(T(`Vitamin D detail`, `Detalhe de Vitamina D`, `Detalle de Vitamina D`, `Détail Vitamine D`, `Vitamin-D-Details`, `Dettaglio Vitamina D`));
      table([
        T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
        T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
        T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`),
      ], periodVitd.map(function (v) {
        return [dmy(v.day), v.start ? timeOf(v.start) : '-', T(`Given`, `Dada`, `Dada`, `Donnée`, `Gegeben`, `Data`)];
      }), [0.30, 0.30, 0.40], ['', '', ''], bodySize * 0.94);
    }

    const pdfTemp = moreList('temp').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) { return b.start - a.start; });

    if (pdfTemp.length > 0) {
      heading(T(`Temperature`, `Temperatura`, `Temperatura`, `Température`, `Temperatur`, `Temperatura`));
      table([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Temp`, `Temp`, `Temp`, `Temp`, `Temp`, `Temp`),
        T(`Site`, `Local`, `Zona`, `Zone`, `Messort`, `Sede`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ], pdfTemp.map(function (t) {
        const fTag = typeof tempIsFever === 'function' && tempIsFever(t.tempC) ? ' (!)' : '';

        return [formatWhen(t.start), (typeof tempFormat === 'function' ? tempFormat(t.tempC) : `${t.tempC} C`) + fTag, typeof tempMethodName === 'function' ? tempMethodName(t.method) : (t.method || ''), t.note || ''];
      }), [0.24, 0.16, 0.18, 0.42], ['', '', '', ''], bodySize * 0.92);
    }

    const pdfMeds = moreList('meds').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) { return b.start - a.start; });

    if (pdfMeds.length > 0) {
      heading(T(`Medications`, `Medicamentos`, `Medicamentos`, `Médicaments`, `Medikamente`, `Farmaci`));
      table([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Medication`, `Medicamento`, `Medicamento`, `Médicament`, `Medikament`, `Farmaco`),
        T(`Dose`, `Dose`, `Dosis`, `Dose`, `Dosis`, `Dose`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ], pdfMeds.map(function (m) {
        return [formatWhen(m.start), m.name || '', m.dose || '', [m.intervalH ? `${m.intervalH}h` : '', m.note || ''].filter(Boolean).join(' · ')];
      }), [0.24, 0.30, 0.16, 0.30], ['', '', '', ''], bodySize * 0.92);
    }

    const pdfSolids = moreList('solids').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) { return b.start - a.start; });

    if (pdfSolids.length > 0) {
      heading(T(`Solids & allergens`, `Sólidos e alergénios`, `Sólidos y alérgenos`, `Solides et allergènes`, `Beikost & Allergene`, `Solidi e allergeni`));
      table([
        T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
        T(`Food`, `Alimento`, `Alimento`, `Aliment`, `Lebensmittel`, `Alimento`),
        T(`Reaction`, `Reação`, `Reacción`, `Réaction`, `Reaktion`, `Reazione`),
        T(`Allergens`, `Alergénios`, `Alérgenos`, `Allergènes`, `Allergene`, `Allergeni`),
      ], pdfSolids.map(function (s) {
        const alg = Array.isArray(s.allergens) && typeof solidAllergenName === 'function' ? s.allergens.map(solidAllergenName).join(', ') : '';

        return [dmyOf(s.start), s.food || '', typeof solidReactionObj === 'function' ? solidReactionObj(s.reaction).name[langCurrent()] : (s.reaction || ''), (s.allergyWarn ? '(!) ' : '') + alg];
      }), [0.18, 0.28, 0.20, 0.34], ['', '', '', ''], bodySize * 0.92);
    }

    const pdfOpenQs = typeof visitOpenQuestions === 'function' ? visitOpenQuestions() : [];

    if (pdfOpenQs.length > 0) {
      heading(T(`Questions for the doctor`, `Perguntas para o pediatra`, `Preguntas para el pediatra`, `Questions pour le pédiatre`, `Fragen an den Kinderarzt`, `Domande per il pediatra`));
      table([
        T(`Question`, `Pergunta`, `Pregunta`, `Question`, `Frage`, `Domanda`),
      ], pdfOpenQs.map(function (q) {
        return [`- ${q.text}`];
      }), [1.0], [''], bodySize * 0.92);
    }

    return { pages: page, doc: doc };
  }

  let result = renderAt(1.0);

  for (const s of [0.92, 0.85, 0.78, 0.72, 0.65, 0.58, 0.52, 0.46, 0.40]) {
    if (result.pages <= 1) {
      break;
    }
    result = renderAt(s);
  }
  return result.doc.output(`${config.name} - ${T(`Report for the doctor`, `Relatório para o pediatra`, `Informe para el pediatra`, `Rapport pour le pédiatre`, `Bericht für den Kinderarzt`, `Resoconto per il pediatra`)}`);
}

function reportOpen() {
  if (!babyBorn()) {
    alertShow(MOOD_SLEEP, T(`Nothing yet`, `Ainda não há nada`, `Aún no hay nada`, `Rien pour l'instant`, `Noch nichts`, `Ancora niente`), T(`The report starts on the day the baby is born.`, `O relatório começa no dia em que o bebé nasce.`, `El informe empieza el día en que nace el bebé.`, `Le rapport commence le jour de la naissance.`, `Der Bericht beginnt am Tag der Geburt.`, `Il resoconto inizia il giorno della nascita.`), 'OK', null, null, null);
    return;
  }

  const days = daysSinceBirth(reportDays);
  const rows = reportRows(days);
  const sum = function (key) {
    return rows.reduce(function (total, row) {
      return total + row[key];
    }, 0);
  };
  const totalFeedings = sum('feeds');
  const totalBreast = sum('breastFeeds');
  const totalBottleCount = sum('bottleCount');
  const totalBottleMl = sum('bottles');
  const totalBreastMl = sum('bottleBreastMl');
  const totalFormulaMl = sum('bottleFormulaMl');
  const layer = add(document.body, el('div', 'report'));
  const page = add(layer, el('div', 'report-page'));
  const actions = add(page, el('div', 'report-actions'));

  button(actions, 'primary', T(`Print / PDF`, `Imprimir / PDF`, `Imprimir / PDF`, `Imprimer / PDF`, `Drucken / PDF`, `Stampa / PDF`), function () {
    const prevTitle = document.title;

    document.title = reportFileBase();
    // Measure at portrait A4 printable width (~194mm = 733px) and scale to fit 1 A4 page (~281mm = 1062px)
    page.style.width = '733px';
    page.style.padding = '0';
    page.style.fontSize = '9px';
    const measuredH = page.scrollHeight;

    page.style.width = '';
    page.style.padding = '';
    page.style.fontSize = '';
    const estPrintH = measuredH * 0.78;
    const scale = estPrintH > 0 ? clamp(Math.min(1, 960 / estPrintH), 0.25, 1) : 1;

    page.style.setProperty('--report-print-scale', scale.toFixed(3));
    const restore = function () {
      document.title = prevTitle;
      page.style.removeProperty('--report-print-scale');
      window.removeEventListener('afterprint', restore);
    };

    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 1500);
  });
  button(actions, 'soft', 'PDF', function () {
    clickSound();
    downloadBlob(new Blob([doctorReportPdf(days, rows)], { type: 'application/pdf' }), `${reportFileBase()}.pdf`);
  });
  button(actions, 'soft', 'CSV', reportCsvCb(rows));
  button(actions, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), function () {
    layer.remove();
  });

  const dadMode = isDadOnly();
  const growth = moreList('growth')[0];
  const done = vaccines().filter(vaccineDone).length;
  const ageMonths = Math.max(0, Math.floor(ageMonthsAt(clockNow())));
  let html = `<h1>${escapeHtml(config.name)}</h1>`;

  html += `<div>${T(`Born`, `Nascimento`, `Nacimiento`, `Naissance`, `Geboren`, `Nascita`)}: ${dmy(babyBornDay())} · ${escapeHtml(clockFormatAge(config.birth_year, config.birth_month, config.birth_day))}</div>`;
  html += `<div>${T(`Period`, `Período`, `Periodo`, `Période`, `Zeitraum`, `Periodo`)}: ${dmy(days[0])} → ${dmy(days[days.length - 1])} (${days.length} ${wordDay(days.length)})</div>`;
  html += `<h2>${T(`Summary`, `Resumo`, `Resumen`, `Résumé`, `Zusammenfassung`, `Riepilogo`)}</h2><table>`;

  const bottleBreakdown = totalBottleCount > 0
    ? ` (${[totalBreastMl > 0 ? `${T(`Breast milk`, `Materno`, `Materna`, `Maternel`, `Muttermilch`, `Materno`)} ${totalBreastMl} ml` : '', totalFormulaMl > 0 ? `${T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)} ${totalFormulaMl} ml` : ''].filter(Boolean).join(' · ')}; ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${Math.round(totalBottleMl / totalBottleCount)} ml/${T(`bottle`, `biberão`, `biberón`, `biberon`, `Fläschchen`, `biberon`)})`
    : '';

  if (dadMode) {
    html += `<tr><td>${T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`)}</td><td><b>${totalBottleCount}</b> · ${(totalBottleCount / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} · <b>${totalBottleMl} ml ${T(`total`, `total`, `total`, `total`, `gesamt`, `totale`)}</b>${escapeHtml(bottleBreakdown)} · ${Math.round(totalBottleMl / days.length)} ml/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}</td></tr>`;
  } else {
    html += `<tr><td>${T(`Total feedings`, `Total de alimentações`, `Total de tomas`, `Total des repas`, `Mahlzeiten gesamt`, `Pasti totali`)}</td><td><b>${totalFeedings}</b> (${totalBreast} ${T(`breastfeeds`, `mamadas`, `tomas pecho`, `tétées`, `Stillmahlzeiten`, `poppate`)} · ${totalBottleCount} ${T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)}) · ${(totalFeedings / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}</td></tr>`;
    html += `<tr><td>${T(`Breastfeeding`, `Mamadas (peito)`, `Tomas al pecho`, `Allaitement`, `Stillen`, `Poppate al seno`)}</td><td><b>${totalBreast}</b> · ${(totalBreast / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} · ${Math.round(sum('minutes') / days.length)} min/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} (${escapeHtml(sideName(SIDE_LEFT))} ${Math.round(sum('left') / days.length)} / ${escapeHtml(sideName(SIDE_RIGHT))} ${Math.round(sum('right') / days.length)})</td></tr>`;
    html += `<tr><td>${T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`)}</td><td><b>${totalBottleCount}</b> · <b>${totalBottleMl} ml ${T(`total`, `total`, `total`, `total`, `gesamt`, `totale`)}</b>${escapeHtml(bottleBreakdown)} · ${Math.round(totalBottleMl / days.length)} ml/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}</td></tr>`;
  }
  html += `<tr><td>${T(`Sleep a day`, `Sono por dia`, `Sueño al día`, `Sommeil par jour`, `Schlaf pro Tag`, `Sonno al giorno`)}</td><td>${clockFormatDuration(Math.round((sum('sleep') * 60) / days.length))}</td></tr>`;
  html += `<tr><td>${T(`Diapers a day (wet / dirty)`, `Fraldas por dia (xixi / cocó)`, `Pañales al día (pis / caca)`, `Couches par jour (pipi / selles)`, `Windeln pro Tag (nass / Stuhl)`, `Pannolini al giorno (pipì / cacca)`)}</td><td>${(sum('wet') / days.length).toFixed(1)} / ${(sum('dirty') / days.length).toFixed(1)}</td></tr>`;

  const poops = reportPoopSummary(rows);

  if (poops.text !== '') {
    html += `<tr><td>${T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`)}</td><td>${escapeHtml(poops.text)}${poops.warnDays.length > 0 ? `<div class="report-warn">${escapeHtml(T(`Worth showing the doctor: `, `Para mostrar ao pediatra: `, `Para enseñar al pediatra: `, `À montrer au pédiatre : `, `Dem Kinderarzt zeigen: `, `Da mostrare al pediatra: `))}${poops.warnDays.map(function (row) {
      return escapeHtml(`${poopColorName(row.poop)} ${dmy(row.day)}`);
    }).join(', ')}</div>` : ''}</td></tr>`;
  }

  const firstDay = days[0];
  const periodMood = moreList('mood').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) {
    return b.start - a.start;
  });
  const periodMoodSum = reportMoodSummary(periodMood);

  if (periodMood.length > 0) {
    const intBit = periodMoodSum.intensityText ? ` · ${periodMoodSum.intensityText}` : '';

    html += `<tr><td>${T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`)}</td><td><b>${periodMood.length}</b> · ${escapeHtml(periodMoodSum.text + intBit)}${periodMoodSum.warnItems.length > 0 ? `<div class="report-warn">${escapeHtml(T(`Intense / fever: `, `Intenso / febre: `, `Intenso / fiebre: `, `Intense / fièvre : `, `Stark / Fieber: `, `Intenso / febbre: `))}${escapeHtml(periodMoodSum.warnItems.slice(0, 6).join(', '))}</div>` : ''}</td></tr>`;
  }
  html += `<tr><td>${T(`Vitamin D days`, `Dias com vitamina D`, `Días con vitamina D`, `Jours avec vitamine D`, `Tage mit Vitamin D`, `Giorni con vitamina D`)}</td><td><b>${sum('vitd')}</b> / ${days.length} (${Math.round((sum('vitd') * 100) / days.length)}%)</td></tr>`;
  if (growth) {
    html += `<tr><td>${T(`Last measurement`, `Última medição`, `Última medición`, `Dernière mesure`, `Letzte Messung`, `Ultima misurazione`)} (${shortDate(growth.start)})</td><td>${[growth.weight ? `${(growth.weight / 1000).toFixed(2)} kg ${growthPercentileText(growth, 'weight')}` : '', growth.length ? `${growth.length / 10} cm ${growthPercentileText(growth, 'length')}` : '', growth.head ? `⌀ ${growth.head / 10} cm ${growthPercentileText(growth, 'head')}` : ''].filter(Boolean).join(' · ')}</td></tr>`;
  }
  html += `<tr><td>${T(`Vaccine visits marked done`, `Vacinas marcadas como feitas`, `Vacunas marcadas`, `Vaccins notés`, `Impftermine erledigt`, `Vaccini segnati`)}</td><td>${done} / ${vaccines().filter(function (vaccine) {
    return vaccine.months <= ageMonths;
  }).length}</td></tr></table>`;

  const colgroupHtml = dadMode
    ? '<colgroup><col style="width:13%"><col style="width:17%"><col style="width:9.5%"><col style="width:6%"><col style="width:6%"><col style="width:17.5%"><col style="width:20%"><col style="width:11%"></colgroup>'
    : '<colgroup><col style="width:11%"><col style="width:6.5%"><col style="width:13.5%"><col style="width:6%"><col style="width:7.5%"><col style="width:5%"><col style="width:5%"><col style="width:16%"><col style="width:18.5%"><col style="width:11%"></colgroup>';

  html += `<h2>${T(`Day by day`, `Dia a dia`, `Día a día`, `Jour par jour`, `Tag für Tag`, `Giorno per giorno`)}</h2><div class="table-scroll"><table class="report-daily-table">${colgroupHtml}<tr>${reportHeaders().map(function (head) {
    return `<th>${escapeHtml(head)}</th>`;
  }).join('')}</tr>`;
  for (const row of rows.slice().reverse()) {
    const moodCell = row.moodCount > 0
      ? (row.moodWarn ? `<b>${escapeHtml(row.moodText)}</b>` : escapeHtml(row.moodText))
      : '';
    const vitdCell = row.vitd ? (row.vitdTime ? `✓ ${escapeHtml(timeOf(row.vitdTime))}` : '✓') : '';

    if (dadMode) {
      html += `<tr><td>${escapeHtml(dayName(row.day))}</td><td>${escapeHtml(reportBottleDayText(row))}</td><td>${row.sleep}</td><td>${row.wet}</td><td>${row.dirty}</td><td>${reportPoopCell(row)}</td><td>${moodCell}</td><td>${vitdCell}</td></tr>`;
    } else {
      html += `<tr><td>${escapeHtml(dayName(row.day))}</td><td>${row.breastFeeds}</td><td>${escapeHtml(reportBottleDayText(row))}</td><td>${row.minutes}</td><td>${row.sleep}</td><td>${row.wet}</td><td>${row.dirty}</td><td>${reportPoopCell(row)}</td><td>${moodCell}</td><td>${vitdCell}</td></tr>`;
    }
  }
  if (dadMode) {
    html += `<tr class="report-total-row"><td>${T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`)}</td><td>${totalBottleCount} (${totalBottleMl} ml)</td><td>${sum('sleep')}</td><td>${sum('wet')}</td><td>${sum('dirty')}</td><td></td><td>${sum('moodCount')}</td><td>${sum('vitd')}</td></tr>`;
  } else {
    html += `<tr class="report-total-row"><td>${T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`)}</td><td>${totalBreast}</td><td>${totalBottleCount} (${totalBottleMl} ml)</td><td>${sum('minutes')}</td><td>${sum('sleep')}</td><td>${sum('wet')}</td><td>${sum('dirty')}</td><td></td><td>${sum('moodCount')}</td><td>${sum('vitd')}</td></tr>`;
  }
  html += '</table></div>';

  // Detailed chronological list of every breastfeed and bottle in the period (bottles only in single-dad mode)
  const detailEntries = (dadMode ? [] : history.filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).map(function (record) {
    return { start: record.start, kind: 'breast', record: record };
  })).concat(moreList('bottles').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).map(function (record) {
    return { start: record.start, kind: 'bottle', record: record };
  })).sort(function (a, b) {
    return b.start - a.start;
  });

  if (detailEntries.length > 0) {
    html += `<h2>${dadMode
      ? T(`Bottles detail`, `Detalhe de biberões`, `Detalle de biberones`, `Détail des biberons`, `Fläschchen-Details`, `Dettaglio biberon`)
      : T(`Feedings detail (breastfeeds & bottles)`, `Detalhe de mamadas e biberões`, `Detalle de tomas y biberones`, `Détail des tétées et biberons`, `Details zu Stillen & Fläschchen`, `Dettaglio poppate e biberon`)}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`))}</th>`;
    html += `<th>${escapeHtml(T(`Details`, `Detalhe`, `Detalle`, `Détail`, `Details`, `Dettaglio`))}</th>`;
    html += `<th>${escapeHtml(dadMode
      ? T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`)
      : T(`Amount / Time`, `Quantidade / Tempo`, `Cantidad / Tiempo`, `Quantité / Durée`, `Menge / Dauer`, `Quantità / Durata`))}</th></tr>`;

    for (const entry of detailEntries) {
      if (entry.kind === 'bottle') {
        const b = entry.record;
        const kindLabel = (b.kind === 'formula'
          ? T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)
          : T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`))
          + (b.vitd ? ' · Vit. D ✓' : '');

        html += `<tr><td>${escapeHtml(formatWhen(b.start))}</td><td><span class="report-badge bottle">${escapeHtml(T(`Bottle`, `Biberão`, `Biberón`, `Biberon`, `Fläschchen`, `Biberon`))}</span></td><td>${escapeHtml(kindLabel)}</td><td><b>${b.ml} ml</b></td></tr>`;
      } else {
        const r = entry.record;
        const lMin = Math.round(r.left / 60);
        const rMin = Math.round(r.right / 60);
        const totMin = Math.round((r.left + r.right) / 60);
        const burpTag = r.burp ? ` · ${T(`burp`, `arroto`, `eructo`, `rot`, `Bäuerchen`, `ruttino`)} ✓` : '';

        html += `<tr><td>${escapeHtml(formatWhen(r.start))}</td><td><span class="report-badge breast">${escapeHtml(T(`Breastfeed`, `Mamada`, `Toma pecho`, `Tétée`, `Stillen`, `Poppata`))}</span></td><td>${escapeHtml(`${sideName(SIDE_LEFT)} ${lMin} min · ${sideName(SIDE_RIGHT)} ${rMin} min${burpTag}`)}</td><td><b>${totMin} min</b></td></tr>`;
      }
    }
    if (dadMode) {
      html += `<tr class="report-total-row"><td colspan="2">${escapeHtml(T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`))}</td><td>${totalBottleCount} ${escapeHtml(T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`))}</td><td>${totalBottleMl} ml</td></tr>`;
    } else {
      html += `<tr class="report-total-row"><td colspan="2">${escapeHtml(T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`))}</td><td>${totalBreast} ${escapeHtml(T(`breastfeeds`, `mamadas`, `tomas pecho`, `tétées`, `Stillmahlzeiten`, `poppate`))} · ${totalBottleCount} ${escapeHtml(T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`))}</td><td>${sum('minutes')} min · ${totalBottleMl} ml</td></tr>`;
    }
    html += '</table></div>';
  }

  // Detailed chronological list of diapers in the period
  const periodDiapers = moreList('diapers').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) {
    return b.start - a.start;
  });

  if (periodDiapers.length > 0) {
    html += `<h2>${T(`Diapers detail`, `Detalhe de fraldas`, `Detalle de pañales`, `Détail des couches`, `Windeldetails`, `Dettaglio pannolini`)}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`))}</th>`;
    html += `<th>${escapeHtml(T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`))}</th>`;
    html += `<th>${escapeHtml(T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`))}</th></tr>`;

    for (const d of periodDiapers) {
      const peeHtml = d.wet
        ? `<span class="poop-dot${peeColor(d.peeColor).warn ? ' warn' : ''}" style="background:${peeColor(d.peeColor).hex}"></span> ${escapeHtml([optionLabel(peeAmountOptions(), d.peeAmount), peeColorName(d.peeColor)].filter(Boolean).join(' · '))}`
        : '';
      const pWarn = d.dirty && poopWarn(d.poopColor, clockDayNumber(d.start));
      const poopHtml = d.dirty
        ? `<span class="poop-dot${pWarn ? ' warn' : ''}" style="background:${poopColor(d.poopColor).hex}"></span> ${pWarn ? '<b>' : ''}${escapeHtml([poopColorName(d.poopColor), optionLabel(poopTextureOptions(), d.poopTexture), optionLabel(poopAmountOptions(), d.poopAmount)].filter(Boolean).join(' · '))}${pWarn ? '</b>' : ''}`
        : '';

      html += `<tr><td>${escapeHtml(formatWhen(d.start))}</td><td>${peeHtml}</td><td>${poopHtml}</td><td>${escapeHtml(d.note || '')}</td></tr>`;
    }
    html += '</table></div>';
  }

  // Detailed chronological list of mood / symptoms in the period
  if (periodMood.length > 0) {
    html += `<h2>${T(`Mood & symptoms detail`, `Detalhe de disposição e sintomas`, `Detalle de ánimo y síntomas`, `Détail humeur et symptômes`, `Befinden & Symptome`, `Dettaglio umore e sintomi`)}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`))}</th>`;
    html += `<th>${escapeHtml(T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`))}</th>`;
    html += `<th>${escapeHtml(T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`))}</th></tr>`;

    for (const m of periodMood) {
      const tagsText = moodTagsList(m).map(moodTagName).join(', ');
      const badge = m.intensity && moodHasSymptom(moodTagsList(m))
        ? `<span class="report-badge ${m.intensity}">${escapeHtml(moodIntensityName(m.intensity))}</span>`
        : (moodTagsList(m).indexOf('calm') >= 0 ? `<span class="report-badge calm">${escapeHtml(moodTagName('calm'))}</span>` : '');

      html += `<tr><td>${escapeHtml(formatWhen(m.start))}</td><td>${escapeHtml(tagsText)}</td><td>${badge}</td><td>${escapeHtml(m.note || '')}</td></tr>`;
    }
    html += '</table></div>';
  }

  // Detailed chronological list of Vitamin D in the period
  const periodVitd = vitdAllEntries().filter(function (item) {
    return item.day >= firstDay;
  });

  if (periodVitd.length > 0) {
    html += `<h2>${T(`Vitamin D detail`, `Detalhe de Vitamina D`, `Detalle de Vitamina D`, `Détail Vitamine D`, `Vitamin-D-Details`, `Dettaglio Vitamina D`)}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`))}</th>`;
    html += `<th>${escapeHtml(T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`))}</th></tr>`;

    for (const v of periodVitd) {
      html += `<tr><td>${escapeHtml(dmy(v.day))}</td><td>${escapeHtml(v.start ? timeOf(v.start) : '—')}</td><td>${escapeHtml(T(`Given ✓`, `Dada ✓`, `Dada ✓`, `Donnée ✓`, `Gegeben ✓`, `Data ✓`))}</td></tr>`;
    }
    html += '</table></div>';
  }

  // Temperature & Fever detail
  const periodTemp = moreList('temp').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) { return b.start - a.start; });

  if (periodTemp.length > 0) {
    const feverCount = periodTemp.filter(function (t) { return typeof tempIsFever === 'function' && tempIsFever(t.tempC); }).length;
    const maxC = Math.max(...periodTemp.map(function (t) { return Number(t.tempC) || 0; }));

    html += `<h2>${escapeHtml(T(`Temperature & fever`, `Temperatura e febre`, `Temperatura y fiebre`, `Température et fièvre`, `Temperatur & Fieber`, `Temperatura e febbre`))} (${escapeHtml(T('max', 'máx', 'máx', 'max', 'max', 'max'))} ${escapeHtml(typeof tempFormat === 'function' ? tempFormat(maxC) : `${maxC} °C`)}${feverCount > 0 ? ` · ${feverCount} ${escapeHtml(T('fever', 'febre', 'fiebre', 'fièvre', 'Fieber', 'febbre'))}` : ''})</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Temp`, `Temp`, `Temp`, `Temp`, `Temp`, `Temp`))}</th>`;
    html += `<th>${escapeHtml(T(`Site`, `Local`, `Zona`, `Zone`, `Messort`, `Sede`))}</th>`;
    html += `<th>${escapeHtml(T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`))}</th></tr>`;
    for (const t of periodTemp) {
      const f = typeof tempIsFever === 'function' && tempIsFever(t.tempC);

      html += `<tr><td>${escapeHtml(formatWhen(t.start))}</td><td>${f ? '<b class="report-warn">' : ''}${escapeHtml(typeof tempFormat === 'function' ? tempFormat(t.tempC) : `${t.tempC} °C`)}${f ? ' ⚠</b>' : ''}</td><td>${escapeHtml(typeof tempMethodName === 'function' ? tempMethodName(t.method) : (t.method || ''))}</td><td>${escapeHtml(t.note || '')}</td></tr>`;
    }
    html += '</table></div>';
  }

  // Medications detail
  const periodMeds = moreList('meds').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) { return b.start - a.start; });

  if (periodMeds.length > 0) {
    html += `<h2>${escapeHtml(T(`Medications & drops`, `Medicamentos e gotas`, `Medicamentos y gotas`, `Médicaments et gouttes`, `Medikamente & Tropfen`, `Farmaci e gocce`))}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Medication`, `Medicamento`, `Medicamento`, `Médicament`, `Medikament`, `Farmaco`))}</th>`;
    html += `<th>${escapeHtml(T(`Dose`, `Dose`, `Dosis`, `Dose`, `Dosis`, `Dose`))}</th>`;
    html += `<th>${escapeHtml(T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`))}</th></tr>`;
    for (const m of periodMeds) {
      html += `<tr><td>${escapeHtml(formatWhen(m.start))}</td><td>${escapeHtml(m.name || '')}</td><td>${escapeHtml(m.dose || '—')}</td><td>${escapeHtml([m.intervalH ? `${m.intervalH}h` : '', m.note || ''].filter(Boolean).join(' · '))}</td></tr>`;
    }
    html += '</table></div>';
  }

  // Solids & allergens detail
  const periodSolids = moreList('solids').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) { return b.start - a.start; });

  if (periodSolids.length > 0) {
    html += `<h2>${escapeHtml(T(`Solids & allergens`, `Sólidos e alergénios`, `Sólidos y alérgenos`, `Solides et allergènes`, `Beikost & Allergene`, `Solidi e allergeni`))}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`))}</th>`;
    html += `<th>${escapeHtml(T(`Food`, `Alimento`, `Alimento`, `Aliment`, `Lebensmittel`, `Alimento`))}</th>`;
    html += `<th>${escapeHtml(T(`Reaction`, `Reação`, `Reacción`, `Réaction`, `Reaktion`, `Reazione`))}</th>`;
    html += `<th>${escapeHtml(T(`Allergens / notes`, `Alergénios / notas`, `Alérgenos / notas`, `Allergènes / notes`, `Allergene / Notizen`, `Allergeni / note`))}</th></tr>`;
    for (const s of periodSolids) {
      const alg = Array.isArray(s.allergens) && typeof solidAllergenName === 'function' ? s.allergens.map(solidAllergenName).join(', ') : '';
      const extra = [alg, s.allergyNote || '', s.note || ''].filter(Boolean).join(' · ');

      html += `<tr><td>${escapeHtml(dmyOf(s.start))}</td><td>${s.allergyWarn ? '<b>⚠ ' : ''}${escapeHtml(s.food || '')}${s.allergyWarn ? '</b>' : ''}</td><td>${escapeHtml(typeof solidReactionObj === 'function' ? solidReactionObj(s.reaction).name[langCurrent()] : (s.reaction || ''))}</td><td>${escapeHtml(extra)}</td></tr>`;
    }
    html += '</table></div>';
  }

  // Open questions for next paediatrician appointment
  const openQs = typeof visitOpenQuestions === 'function' ? visitOpenQuestions() : [];

  if (openQs.length > 0) {
    html += `<h2>${escapeHtml(T(`Questions for the paediatrician`, `Perguntas para o pediatra`, `Preguntas para el pediatra`, `Questions pour le pédiatre`, `Fragen an den Kinderarzt`, `Domande per il pediatra`))}</h2><ul>`;
    for (const q of openQs) {
      html += `<li>${escapeHtml(q.text)}</li>`;
    }
    html += '</ul>';
  }
  page.insertAdjacentHTML('beforeend', html);
}

function reportShow(root) {
  const box = card(root, 'page-card', 40);

  label(box, 'small muted', T(`A summary of the last days to show at the appointment, print or save as PDF, or export as CSV.`, `Um resumo dos últimos dias para mostrar na consulta: imprime ou guarda em PDF, ou exporta em CSV.`, `Un resumen de los últimos días para la consulta: imprime o guarda en PDF, o exporta en CSV.`, `Un résumé des derniers jours pour la consultation : imprimez, enregistrez en PDF ou exportez en CSV.`, `Eine Übersicht der letzten Tage für den Termin: drucken, als PDF speichern oder als CSV exportieren.`, `Un riepilogo degli ultimi giorni per la visita: stampa, salva in PDF o esporta in CSV.`));
  choiceRow(box, [[7, T(`7 days`, `7 dias`, `7 días`, `7 jours`, `7 Tage`, `7 giorni`)], [14, T(`14 days`, `14 dias`, `14 días`, `14 jours`, `14 Tage`, `14 giorni`)], [30, T(`30 days`, `30 dias`, `30 días`, `30 jours`, `30 Tage`, `30 giorni`)]], reportDays, function (value) {
    reportDays = value;
  });
  button(box, 'primary', T(`See the report`, `Ver relatório`, `Ver informe`, `Voir le rapport`, `Bericht ansehen`, `Vedi il resoconto`), function () {
    clickSound();
    reportOpen();
  });
}

pageRegister('report', {
  icon: 'art_phone',
  title: function () {
    return T(`Report for the doctor`, `Relatório para o pediatra`, `Informe para el pediatra`, `Rapport pour le pédiatre`, `Bericht für den Kinderarzt`, `Resoconto per il pediatra`);
  },
  note: function () {
    return T(`Print, PDF or CSV`, `Imprimir, PDF ou CSV`, `Imprimir, PDF o CSV`, `Imprimer, PDF ou CSV`, `Drucken, PDF oder CSV`, `Stampa, PDF o CSV`);
  },
  show: reportShow,
});

// ---------------------------------------------------------------- PDF and ZIP writers (no library)

const PDF_W = 595.28;
const PDF_H = 841.89;
const PDF_MARGIN = 40;
// Characters of the standard fonts' WinAnsi encoding outside Latin-1
const WIN_ANSI = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, 'ˆ': 136, '‰': 137, 'Š': 138, '‹': 139, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '˜': 152, '™': 153, 'š': 154, '›': 155, 'œ': 156, 'ž': 158, 'Ÿ': 159 };
const PDF_REPLACE = { '→': '->', '✓': 'v', '⌀': 'Ø', '✕': 'x', '≤': '<=', '≥': '>=', '♡': '<3' };

// A PDF string in the WinAnsi encoding of Helvetica, escaped so the file stays plain ASCII
function pdfString(text) {
  let out = '(';

  for (const original of String(text)) {
    for (const c of PDF_REPLACE[original] || original) {
      let code = WIN_ANSI[c] || c.charCodeAt(0);

      if (code > 255 || (code >= 128 && code < 160 && !WIN_ANSI[c])) {
        code = 63;
      }
      if (c === '(' || c === ')' || c === '\\') {
        out += '\\' + c;
      } else if (code < 32 || code > 126) {
        out += '\\' + code.toString(8).padStart(3, '0');
      } else {
        out += String.fromCharCode(code);
      }
    }
  }
  return out + ')';
}

// Helvetica widths (in 1/1000 of the size), close enough to align and wrap
function pdfWidth(text, size, bold) {
  let units = 0;

  for (const c of String(text)) {
    if ('ijl.,:;|!\''.indexOf(c) >= 0) {
      units += 240;
    } else if ('ftrI()[]-/ '.indexOf(c) >= 0) {
      units += 300;
    } else if (c >= '0' && c <= '9') {
      units += 556;
    } else if ('mwMW'.indexOf(c) >= 0) {
      units += 860;
    } else if (c.toUpperCase() === c && c.toLowerCase() !== c) {
      units += 690;
    } else {
      units += 530;
    }
  }
  return (units * size * (bold ? 1.06 : 1)) / 1000;
}

function pdfRgb(color) {
  const value = parseInt(color.slice(1), 16);

  return `${(((value >> 16) & 255) / 255).toFixed(3)} ${(((value >> 8) & 255) / 255).toFixed(3)} ${((value & 255) / 255).toFixed(3)}`;
}

function asciiBytes(text) {
  const bytes = new Uint8Array(text.length);

  for (let i = 0; i < text.length; i++) {
    bytes[i] = text.charCodeAt(i) & 255;
  }
  return bytes;
}

function dataUrlBytes(url) {
  const raw = window.atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(raw.length);

  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

// Width, height and colour channels of a JPEG (its SOF marker)
function jpegInfo(bytes) {
  let i = 2;

  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }

    const marker = bytes[i + 1];

    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8], channels: bytes[i + 9] };
    }
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
  }
  return null;
}

// A4 pages with Helvetica text, lines, filled boxes and JPEG pictures; y grows downwards
function PdfDoc() {
  this.pages = [];
  this.images = [];
  this.ops = null;
}

PdfDoc.prototype.addPage = function () {
  this.ops = [];
  this.pages.push(this.ops);
};

PdfDoc.prototype.text = function (x, y, text, size, options) {
  const opts = options || {};
  const width = pdfWidth(text, size, opts.bold);
  let left = x;

  if (opts.align === 'right') {
    left = x - width;
  } else if (opts.align === 'center') {
    left = x - width / 2;
  }
  this.ops.push(`BT /${opts.bold ? 'F2' : 'F1'} ${size} Tf ${pdfRgb(opts.color || '#333333')} rg ${left.toFixed(2)} ${(PDF_H - y).toFixed(2)} Td ${pdfString(text)} Tj ET`);
};

PdfDoc.prototype.rect = function (x, y, w, h, color) {
  this.ops.push(`${pdfRgb(color)} rg ${x.toFixed(2)} ${(PDF_H - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
};

PdfDoc.prototype.line = function (x1, y1, x2, y2, color, width) {
  this.ops.push(`${pdfRgb(color)} RG ${width || 1} w ${x1.toFixed(2)} ${(PDF_H - y1).toFixed(2)} m ${x2.toFixed(2)} ${(PDF_H - y2).toFixed(2)} l S`);
};

PdfDoc.prototype.polyline = function (points, color, width, dash) {
  if (points.length < 2) {
    return;
  }
  this.ops.push(`${pdfRgb(color)} RG ${width || 1} w ${dash ? '[3 2] 0 d' : '[] 0 d'} ` + points.map(function (point, i) {
    return `${point[0].toFixed(2)} ${(PDF_H - point[1]).toFixed(2)} ${i === 0 ? 'm' : 'l'}`;
  }).join(' ') + ' S [] 0 d');
};

PdfDoc.prototype.image = function (bytes, x, y, w, h) {
  const info = jpegInfo(bytes);

  if (info === null) {
    return;
  }

  const name = 'Im' + (this.images.length + 1);

  this.images.push({ name: name, bytes: bytes, info: info });
  this.ops.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${(PDF_H - y - h).toFixed(2)} cm /${name} Do Q`);
};

PdfDoc.prototype.output = function (title) {
  const chunks = [];
  const offsets = [];
  let size = 0;
  const put = function (part) {
    const bytes = typeof part === 'string' ? asciiBytes(part) : part;

    chunks.push(bytes);
    size += bytes.length;
  };
  const objects = [];
  const reserve = function () {
    objects.push(null);
    return objects.length;
  };
  const catalog = reserve();
  const pagesId = reserve();
  const font1 = reserve();
  const font2 = reserve();
  const info = reserve();
  const imageIds = this.images.map(function () {
    return reserve();
  });
  const pageIds = [];
  const contentIds = [];

  for (let i = 0; i < this.pages.length; i++) {
    pageIds.push(reserve());
    contentIds.push(reserve());
  }

  const xobjects = this.images.map(function (image, i) {
    return `/${image.name} ${imageIds[i]} 0 R`;
  }).join(' ');
  const resources = `<< /Font << /F1 ${font1} 0 R /F2 ${font2} 0 R >>${xobjects ? ` /XObject << ${xobjects} >>` : ''} >>`;

  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map(function (id) {
    return `${id} 0 R`;
  }).join(' ')}] /Count ${pageIds.length} >>`;
  objects[font1 - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[font2 - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  objects[info - 1] = `<< /Title ${pdfString(title || 'Baby Feed Care')} /Producer (Baby Feed Care) >>`;
  this.images.forEach(function (image, i) {
    objects[imageIds[i] - 1] = { head: `<< /Type /XObject /Subtype /Image /Width ${image.info.width} /Height ${image.info.height} /ColorSpace /${image.info.channels === 1 ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>`, data: image.bytes };
  });
  this.pages.forEach(function (ops, i) {
    const stream = ops.join('\n');

    objects[pageIds[i] - 1] = `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PDF_W} ${PDF_H}] /Resources ${resources} /Contents ${contentIds[i]} 0 R >>`;
    objects[contentIds[i] - 1] = { head: `<< /Length ${stream.length} >>`, data: asciiBytes(stream) };
  });

  put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  objects.forEach(function (object, i) {
    offsets.push(size);
    put(`${i + 1} 0 obj\n`);
    if (typeof object === 'string') {
      put(object + '\nendobj\n');
    } else {
      put(object.head + '\nstream\n');
      put(object.data);
      put('\nendstream\nendobj\n');
    }
  });

  const xref = size;

  put(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) {
    put(`${String(offset).padStart(10, '0')} 00000 n \n`);
  }
  put(`trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(size);
  let at = 0;

  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
};

// A report on top of PdfDoc: a pink band with the title on every page, a cursor, headings,
// paragraphs and tables that continue on a new page
function PdfReport(title, subtitle) {
  this.doc = new PdfDoc();
  this.title = title;
  this.subtitle = subtitle;
  this.page = 0;
  this.y = 0;
  this.newPage();
}

PdfReport.prototype.newPage = function () {
  const doc = this.doc;

  doc.addPage();
  this.page++;
  doc.rect(0, 0, PDF_W, 66, '#ffe3ee');
  doc.text(PDF_MARGIN, 32, this.title, 18, { bold: true, color: '#e0507f' });
  doc.text(PDF_MARGIN, 52, this.subtitle, 10, { color: '#8a5a6f' });
  doc.text(PDF_MARGIN, PDF_H - 22, 'Baby Feed Care', 8, { color: '#aaaaaa' });
  doc.text(PDF_W - PDF_MARGIN, PDF_H - 22, String(this.page), 8, { color: '#aaaaaa', align: 'right' });
  this.y = 92;
};

PdfReport.prototype.ensure = function (height) {
  if (this.y + height > PDF_H - 48) {
    this.newPage();
    return true;
  }
  return false;
};

PdfReport.prototype.heading = function (text) {
  this.ensure(48);
  this.y += 10;
  this.doc.text(PDF_MARGIN, this.y + 12, text, 14, { bold: true, color: '#e0507f' });
  this.doc.line(PDF_MARGIN, this.y + 18, PDF_W - PDF_MARGIN, this.y + 18, '#ffc2d6', 1);
  this.y += 30;
};

PdfReport.prototype.para = function (text, size, color, bold, indent) {
  const fontSize = size || 10;
  const left = PDF_MARGIN + (indent || 0);
  const width = PDF_W - PDF_MARGIN - left;
  const words = String(text).split(/\s+/);
  let line = '';
  const flush = function (self) {
    self.ensure(fontSize * 1.5);
    self.doc.text(left, self.y + fontSize, line, fontSize, { color: color || '#333333', bold: bold });
    self.y += fontSize * 1.45;
  };

  for (const word of words) {
    const next = line ? `${line} ${word}` : word;

    if (line && pdfWidth(next, fontSize, bold) > width) {
      flush(this);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) {
    flush(this);
  }
};

function pdfWrap(text, maxWidth, size, bold) {
  const raw = String(text === undefined || text === null ? '' : text);

  if (raw === '') {
    return [''];
  }

  const out = [];

  for (const part of raw.split(/\n/)) {
    const words = part.split(/\s+/).filter(Boolean);

    if (words.length === 0) {
      out.push('');
      continue;
    }

    let line = '';

    for (const word of words) {
      const next = line ? `${line} ${word}` : word;

      if (!line || pdfWidth(next, size, bold) <= maxWidth) {
        line = next;
      } else {
        out.push(line);
        if (pdfWidth(word, size, bold) <= maxWidth) {
          line = word;
        } else {
          let chunk = '';

          for (const ch of word) {
            if (chunk && pdfWidth(chunk + ch, size, bold) > maxWidth) {
              out.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        }
      }
    }
    if (line) {
      out.push(line);
    }
  }
  return out.length ? out : [''];
}

// widths are fractions of the line; numbers are right aligned when align[i] is 'r'
PdfReport.prototype.table = function (headers, rows, widths, align) {
  const total = PDF_W - 2 * PDF_MARGIN;
  const xs = [];
  let x = PDF_MARGIN;

  for (const fraction of widths) {
    xs.push(x);
    x += fraction * total;
  }

  const self = this;
  const fontSize = 8;
  const lineH = 10.5;
  const measureRow = function (row, bold) {
    const wrapped = row.map(function (value, i) {
      const room = Math.max(12, widths[i] * total - 6);

      return pdfWrap(value, room, fontSize, bold);
    });
    const maxLines = wrapped.reduce(function (m, lines) {
      return Math.max(m, lines.length);
    }, 1);

    return { wrapped: wrapped, height: maxLines * lineH + 5 };
  };
  const drawRow = function (measured, bold, background) {
    if (background) {
      self.doc.rect(PDF_MARGIN, self.y, total, measured.height, background);
    }
    measured.wrapped.forEach(function (lines, i) {
      const right = align && align[i] === 'r';
      const anchor = right ? xs[i] + widths[i] * total - 3 : xs[i] + 3;

      lines.forEach(function (line, li) {
        self.doc.text(anchor, self.y + 10.5 + li * lineH, line, fontSize, { bold: bold, color: bold ? '#8a3a5c' : '#333333', align: right ? 'right' : 'left' });
      });
    });
    self.y += measured.height;
  };
  const headMeasured = headers ? measureRow(headers, true) : null;
  const head = function () {
    if (headMeasured) {
      drawRow(headMeasured, true, '#fff0f5');
    }
  };

  this.ensure(headMeasured ? headMeasured.height + 24 : 40);
  head();
  rows.forEach(function (row, i) {
    const measured = measureRow(row, false);

    if (self.ensure(measured.height)) {
      head();
    }
    drawRow(measured, false, i % 2 ? '#fcf7f9' : null);
  });
  this.y += 6;
};

PdfReport.prototype.output = function () {
  return this.doc.output(this.title);
};

// ZIP with stored files (no compression): [{ name, bytes }] -> Blob
const CRC_TABLE = (function () {
  const table = new Uint32Array(256);

  for (let n = 0; n < 256; n++) {
    let c = n;

    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;

  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipBlob(files) {
  const encoder = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [];
  const central = [];
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const crc = crc32(file.bytes);
    const local = new DataView(new ArrayBuffer(30));

    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, file.bytes.length, true);
    local.setUint32(22, file.bytes.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(local.buffer, name, file.bytes);

    const entry = new DataView(new ArrayBuffer(46));

    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint16(10, 0, true);
    entry.setUint16(12, time, true);
    entry.setUint16(14, date, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, file.bytes.length, true);
    entry.setUint32(24, file.bytes.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(entry.buffer, name);
    offset += 30 + name.length + file.bytes.length;
  }

  const centralSize = central.reduce(function (sum, part) {
    return sum + (part.byteLength !== undefined ? part.byteLength : part.length);
  }, 0);
  const end = new DataView(new ArrayBuffer(22));

  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
}

function downloadBlob(blob, name) {
  const link = document.createElement('a');

  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  setTimeout(function () {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, 4000);
}

// ---------------------------------------------------------------- Full history: PDFs and photos in a ZIP

function fileSafe(text) {
  return plainText(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || T('baby', 'bebe', 'bebe', 'bebe', 'baby', 'bebe');
}

function dmyFile(dayNumber) {
  return dmy(dayNumber).replace(/\//g, '-');
}

// Month k of life (k = 1 is the first): its first and last day
function lifeMonth(k) {
  const start = function (index) {
    const month = config.birth_month - 1 + index;
    const year = config.birth_year + Math.floor(month / 12);
    const real = (month % 12) + 1;

    return dayNumberOf(year, real, Math.min(config.birth_day, clockDaysInMonth(year, real)));
  };

  return { first: start(k - 1), last: start(k) - 1 };
}

function ordinalMonth(k) {
  return T(`Month ${k}`, `${k}.º mês`, `Mes ${k}`, `${k}${k === 1 ? 'er' : 'e'} mois`, `${k}. Monat`, `${k}° mese`);
}

// The baby's face on a soft circle, as a JPEG for the cover
function faceJpeg() {
  return new Promise(function (resolve) {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d');
    const img = new Image();

    canvas.width = 240;
    canvas.height = 240;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 240, 240);
    g.fillStyle = '#ffe3ee';
    g.beginPath();
    g.arc(120, 120, 116, 0, Math.PI * 2);
    g.fill();
    img.onload = function () {
      g.drawImage(img, 30, 30, 180, 180);
      resolve(dataUrlBytes(canvas.toDataURL('image/jpeg', 0.9)));
    };
    img.onerror = function () {
      resolve(null);
    };
    img.src = art(config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy');
  });
}

function historyRange() {
  const born = babyBornDay();
  const today = todayNumber();

  return { first: Math.min(born, today), last: today };
}

function sumBy(list, valueOf) {
  return list.reduce(function (sum, item) {
    return sum + valueOf(item);
  }, 0);
}

function inDays(list, first, last) {
  return list.filter(function (record) {
    const day = clockDayNumber(record.start);

    return day >= first && day <= last;
  });
}

function minutes(seconds) {
  return Math.round(seconds / 60);
}

function historyMainPdf(face) {
  const range = historyRange();
  const daysCount = Math.max(1, range.last - range.first + 1);
  const allDaysList = [];

  for (let d = range.first; d <= range.last; d++) {
    allDaysList.push(d);
  }

  const dadMode = isDadOnly();
  const allRows = reportRows(allDaysList);
  const feeds = dadMode ? [] : inDays(history, range.first, range.last);
  const allNaps = inDays(naps, range.first, range.last);
  const bottles = inDays(moreList('bottles'), range.first, range.last);
  const pumped = dadMode ? [] : inDays(moreList('pump'), range.first, range.last);
  const detailDiapers = inDays(moreList('diapers'), range.first, range.last);
  const allMood = inDays(moreList('mood'), range.first, range.last);
  const dayRecords = days.filter(function (record) {
    return record.day >= range.first && record.day <= range.last;
  });
  const stock = dadMode ? [] : stockList();
  const stockFridge = stock.filter(function (item) {
    return item.place === 'fridge' || item.place === 'thawed';
  });
  const stockFreezer = stock.filter(function (item) {
    return item.place === 'freezer';
  });
  const fridgeMl = sumBy(stockFridge, function (item) {
    return item.ml;
  });
  const freezerMl = sumBy(stockFreezer, function (item) {
    return item.ml;
  });
  const diaryAll = moreList('diary').slice().reverse();
  const photoCount = diaryAll.filter(function (item) {
    return Boolean(item.photo);
  }).length;
  const ageMonths = Math.max(0, Math.floor(ageMonthsAt(clockNow())));
  const vacDone = vaccines().filter(vaccineDone).length;
  const vacDue = vaccines().filter(function (vaccine) {
    return vaccine.months <= ageMonths;
  }).length;
  const report = new PdfReport(
    T(`The story of ${config.name}`, `A história de ${config.name}`, `La historia de ${config.name}`, `L'histoire de ${config.name}`, `Die Geschichte von ${config.name}`, `La storia di ${config.name}`),
    T(`Full history`, `História completa`, `Historia completa`, `Histoire complète`, `Ganze Geschichte`, `Storia completa`) + ` · ${dmy(range.first)} - ${dmy(range.last)} (${daysCount} ${wordDay(daysCount)})`
  );
  const doc = report.doc;

  if (face) {
    doc.image(face, PDF_W - PDF_MARGIN - 110, 84, 110, 110);
  }
  report.para(config.name, 24, '#e0507f', true);
  report.para(`${config.gender === GENDER_GIRL ? T(`Girl`, `Menina`, `Niña`, `Fille`, `Mädchen`, `Bambina`) : T(`Boy`, `Menino`, `Niño`, `Garçon`, `Junge`, `Bambino`)} · ${T(`Born`, `Nasceu a`, `Nació el`, `Né(e) le`, `Geboren am`, `Nato il`)} ${dmy(babyBornDay())} · ${clockFormatAge(config.birth_year, config.birth_month, config.birth_day)}`, 10.5);
  report.para(`${T(`Country / schedule`, `País / plano`, `País / calendario`, `Pays / calendrier`, `Land / Impfplan`, `Paese / calendario`)}: ${countryName(config.country)}`, 9, '#666666');
  report.para(`${T(`Made on`, `Feito a`, `Hecho el`, `Fait le`, `Erstellt am`, `Creato il`)} ${dmy(todayNumber())} ${timeOf(clockNow())}`, 9, '#888888');
  report.y = Math.max(report.y, 210);

  report.heading(T(`Since birth`, `Desde o nascimento`, `Desde el nacimiento`, `Depuis la naissance`, `Seit der Geburt`, `Dalla nascita`));

  const leftSeconds = sumBy(feeds, function (record) {
    return record.left;
  });
  const rightSeconds = sumBy(feeds, function (record) {
    return record.right;
  });
  const feedSeconds = leftSeconds + rightSeconds;
  const burpsCount = feeds.filter(function (record) {
    return Boolean(record.burp);
  }).length;
  const totalFeeds = feeds.length + bottles.length;
  const totalBottleMl = sumBy(bottles, function (record) {
    return record.ml;
  });
  const bottleBreastMl = sumBy(bottles, function (record) {
    return record.kind === 'formula' ? 0 : record.ml;
  });
  const bottleFormulaMl = sumBy(bottles, function (record) {
    return record.kind === 'formula' ? record.ml : 0;
  });
  const totalSleepSec = sumBy(allNaps, function (record) {
    return record.seconds;
  });
  const longestNapSec = allNaps.reduce(function (best, record) {
    return Math.max(best, record.seconds || 0);
  }, 0);
  const totalWet = sumBy(allRows, function (row) {
    return row.wet;
  });
  const totalDirty = sumBy(allRows, function (row) {
    return row.dirty;
  });
  const vitdDays = sumBy(allRows, function (row) {
    return row.vitd;
  });
  const poopsSum = reportPoopSummary(allRows);
  const peeSum = reportPeeSummary(detailDiapers);
  const moodSum = reportMoodSummary(allMood);
  const bottleKindParts = [
    bottleBreastMl > 0 ? `${T(`Breast milk`, `Materno`, `Materna`, `Maternel`, `Muttermilch`, `Materno`)} ${bottleBreastMl} ml` : '',
    bottleFormulaMl > 0 ? `${T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)} ${bottleFormulaMl} ml` : '',
  ].filter(Boolean);
  const bottleKindBit = bottleKindParts.length ? ` · ${bottleKindParts.join(' · ')}` : '';
  const summary = (dadMode
    ? [
      [T(`Bottles, in all`, `Biberões, no total`, `Biberones, en total`, `Biberons, au total`, `Fläschchen gesamt`, `Biberon in totale`), bottles.length > 0 ? `${bottles.length} (${(bottles.length / daysCount).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}) · ${totalBottleMl} ml (${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${Math.round(totalBottleMl / bottles.length)} ml)${bottleKindBit}` : '0 · 0 ml'],
    ]
    : [
      [T(`Feedings logged`, `Alimentações registadas`, `Tomas registradas`, `Repas notés`, `Mahlzeiten gesamt`, `Pasti registrati`), `${totalFeeds} (${feeds.length} ${T(`breastfeeds`, `mamadas`, `pecho`, `tétées`, `Stillen`, `poppate`)} · ${bottles.length} ${T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)}) · ${(totalFeeds / daysCount).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}`],
      [T(`Breastfeeding time`, `Tempo ao peito`, `Tiempo al pecho`, `Temps au sein`, `Stillzeit`, `Tempo al seno`), `${clockFormatDuration(feedSeconds)} · ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${feeds.length ? clockFormatDuration(Math.round(feedSeconds / feeds.length)) : '-'} · ${T(`burps`, `arrotos`, `eructos`, `rots`, `Bäuerchen`, `ruttini`)} ${burpsCount}/${feeds.length}`],
      [T(`Left / right`, `Esquerda / direita`, `Izquierdo / derecho`, `Gauche / droite`, `Links / rechts`, `Sinistro / destro`), feedSeconds ? `${Math.round((leftSeconds * 100) / feedSeconds)}% (${minutes(leftSeconds)} min) / ${Math.round((rightSeconds * 100) / feedSeconds)}% (${minutes(rightSeconds)} min)` : '-'],
      [T(`Bottles, in all`, `Biberões, no total`, `Biberones, en total`, `Biberons, au total`, `Fläschchen gesamt`, `Biberon in totale`), bottles.length > 0 ? `${bottles.length} · ${totalBottleMl} ml (${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${Math.round(totalBottleMl / bottles.length)} ml)${bottleKindBit}` : '0 · 0 ml'],
      [T(`Pumping & stock`, `Extrações e stock`, `Extracciones y reserva`, `Tirages et réserve`, `Abpumpen & Vorrat`, `Estrazioni e scorta`), `${pumped.length} ${T(`sessions`, `extrações`, `extracciones`, `tirages`, `Sitzungen`, `sessioni`)} · ${sumBy(pumped, function (r) {
        return r.ml;
      })} ml | ${T(`Stock`, `Stock`, `Reserva`, `Réserve`, `Vorrat`, `Scorta`)}: ${fridgeMl + freezerMl} ml (${T(`Fridge`, `Frig.`, `Nevera`, `Frigo`, `Kühls.`, `Frigo`)} ${fridgeMl} ml/${stockFridge.length} · ${T(`Freezer`, `Cong.`, `Cong.`, `Cong.`, `Gefr.`, `Freezer`)} ${freezerMl} ml/${stockFreezer.length})`],
    ]).concat([
    [T(`Sleep`, `Sono`, `Sueño`, `Sommeil`, `Schlaf`, `Sonno`), `${allNaps.length} ${T(`naps`, `sestas`, `siestas`, `siestes`, `Schläfchen`, `nanne`)} · ${clockFormatDuration(totalSleepSec)} total · ${clockFormatDuration(Math.round(totalSleepSec / daysCount))}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} · ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${allNaps.length ? clockFormatDuration(Math.round(totalSleepSec / allNaps.length)) : '-'} · ${T(`max`, `máx.`, `máx.`, `max`, `max.`, `max`)} ${longestNapSec ? clockFormatDuration(longestNapSec) : '-'}`],
    [T(`Diapers (wet / dirty)`, `Fraldas (xixi / cocó)`, `Pañales (pis / caca)`, `Couches (pipi / selles)`, `Windeln (nass / Stuhl)`, `Pannolini (pipì / cacca)`), `${totalWet} / ${totalDirty} (${(totalWet / daysCount).toFixed(1)} / ${(totalDirty / daysCount).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}) · ${detailDiapers.length} ${T(`detailed`, `detalhadas`, `detallados`, `détaillées`, `detailliert`, `dettagliati`)}`],
    [T(`Poop & pee colours`, `Cores do cocó e xixi`, `Colores caca y pis`, `Couleurs selles/pipi`, `Stuhl- & Urinfarben`, `Colori cacca e pipì`), `${[poopsSum.text ? `${T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)}: ${poopsSum.text}` : '', peeSum.text ? `${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)}: ${peeSum.text}` : ''].filter(Boolean).join(' | ') || '-'}`],
    [T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`), allMood.length > 0 ? `${allMood.length} · ${[moodSum.text, moodSum.intensityText].filter(Boolean).join(' | ')}` : '0'],
    [T(`Vitamin D & vaccines`, `Vitamina D e vacinas`, `Vitamina D y vacunas`, `Vitamine D et vaccins`, `Vitamin D & Impfungen`, `Vitamina D e vaccini`), `${T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`)}: ${vitdDays}/${daysCount} ${T(`days`, `dias`, `días`, `jours`, `Tage`, `giorni`)} (${Math.round((vitdDays * 100) / daysCount)}%) · ${T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`)}: ${vacDone}/${vacDue}`],
    [T(`Diary`, `Diário`, `Diario`, `Journal`, `Tagebuch`, `Diario`), `${diaryAll.length} ${T(`moments`, `momentos`, `momentos`, `moments`, `Momente`, `momenti`)} · ${photoCount} ${T(`photos`, `fotos`, `fotos`, `photos`, `Fotos`, `foto`)}`],
  ]);

  report.table(null, summary, [0.32, 0.68], ['', '']);
  if (poopsSum.warnDays.length > 0 || peeSum.warnDates.length > 0) {
    const warnParts = [];

    if (poopsSum.warnDays.length > 0) {
      warnParts.push(`${T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)}: ${poopsSum.warnDays.map(function (row) {
        return `${poopColorName(row.poop)} ${dmy(row.day)}`;
      }).join(', ')}`);
    }
    if (peeSum.warnDates.length > 0) {
      warnParts.push(`${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)}: ${peeSum.warnDates.join(', ')}`);
    }
    report.para(`${T(`Worth showing the doctor`, `Para mostrar ao pediatra`, `Para enseñar al pediatra`, `À montrer au pédiatre`, `Dem Kinderarzt zeigen`, `Da mostrare al pediatra`)}: ${warnParts.join(' · ')}`, 9, '#b02e20', true);
  }

  const medals = medalsReached().map(medalShortLabel);

  if (medals.length) {
    report.para(`${T(`Medals`, `Medalhas`, `Medallas`, `Médailles`, `Medaillen`, `Medaglie`)}: ${medals.join(', ')}`, 9.5, '#8a3a5c', true);
  }
  if (!dadMode && history.length >= HISTORY_LENGTH) {
    report.para(T(`Feeds older than the last ${HISTORY_LENGTH} are no longer kept.`, `As mamadas anteriores às últimas ${HISTORY_LENGTH} já não estão guardadas.`, `Las tomas anteriores a las últimas ${HISTORY_LENGTH} ya no se guardan.`, `Les tétées avant les ${HISTORY_LENGTH} dernières ne sont plus gardées.`, `Ältere Mahlzeiten als die letzten ${HISTORY_LENGTH} sind nicht mehr gespeichert.`, `Le poppate prima delle ultime ${HISTORY_LENGTH} non sono più salvate.`), 8, '#888888');
  }

  // Month by month
  report.heading(T(`Month by month`, `Mês a mês`, `Mes a mes`, `Mois par mois`, `Monat für Monat`, `Mese per mese`));

  const monthRows = [];

  for (let k = 1; lifeMonth(k).first <= range.last; k++) {
    const month = lifeMonth(k);
    const last = Math.min(month.last, range.last);
    const count = last - month.first + 1;
    const monthFeeds = dadMode ? [] : inDays(history, month.first, last);
    const monthBottles = inDays(moreList('bottles'), month.first, last);
    const monthMood = inDays(moreList('mood'), month.first, last);
    let monthVitdCount = 0;
    let monthWetCount = 0;
    let monthDirtyCount = 0;

    for (let vd = month.first; vd <= last; vd++) {
      if (vitdGiven(vd)) {
        monthVitdCount++;
      }
      const dCounts = diaperCountsForDay(vd);

      monthWetCount += dCounts.wet;
      monthDirtyCount += dCounts.dirty;
    }

    const botMlDay = String(Math.round(sumBy(monthBottles, function (record) {
      return record.ml;
    }) / count));
    const sleepDay = clockFormatDuration(Math.round(sumBy(inDays(naps, month.first, last), function (record) {
      return record.seconds;
    }) / count));

    if (dadMode) {
      monthRows.push([
        ordinalMonth(k),
        `${dmy(month.first)} - ${dmy(last)}`,
        (monthBottles.length / count).toFixed(1),
        botMlDay,
        sleepDay,
        (monthWetCount / count).toFixed(1),
        (monthDirtyCount / count).toFixed(1),
        String(monthMood.length),
        `${monthVitdCount}/${count}`,
      ]);
    } else {
      monthRows.push([
        ordinalMonth(k),
        `${dmy(month.first)} - ${dmy(last)}`,
        ((monthFeeds.length + monthBottles.length) / count).toFixed(1),
        botMlDay,
        String(minutes(sumBy(monthFeeds, function (record) {
          return record.left + record.right;
        }) / count)),
        sleepDay,
        (monthWetCount / count).toFixed(1),
        (monthDirtyCount / count).toFixed(1),
        String(monthMood.length),
        `${monthVitdCount}/${count}`,
      ]);
    }
  }
  if (dadMode) {
    report.table([
      T(`Month`, `Mês`, `Mes`, `Mois`, `Monat`, `Mese`),
      T(`Days`, `Dias`, `Días`, `Jours`, `Tage`, `Giorni`),
      T(`Bot./d`, `Bib./d`, `Bib./d`, `Bib./j`, `Fl./T`, `Bib./g`),
      T(`Bot. ml/d`, `Bib. ml/d`, `Bib. ml/d`, `Bib. ml/j`, `Fl. ml/T`, `Bib. ml/g`),
      T(`Sleep/d`, `Sono/d`, `Sueño/d`, `Som./j`, `Schl./T`, `Son./g`),
      T(`Wet/d`, `Xixi/d`, `Pis/d`, `Pipi/j`, `Nass/T`, `Pipì/g`),
      T(`Dirty/d`, `Cocó/d`, `Caca/d`, `Sel./j`, `St./T`, `Cac./g`),
      T(`Mood`, `Disp.`, `Ánimo`, `Hum.`, `Bef.`, `Um.`),
      T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`),
    ], monthRows, [0.10, 0.22, 0.09, 0.105, 0.115, 0.08, 0.08, 0.095, 0.115], ['', '', 'r', 'r', 'r', 'r', 'r', 'r', 'r']);
  } else {
    report.table([
      T(`Month`, `Mês`, `Mes`, `Mois`, `Monat`, `Mese`),
      T(`Days`, `Dias`, `Días`, `Jours`, `Tage`, `Giorni`),
      T(`Feeds/d`, `Mam./d`, `Tom./d`, `Tét./j`, `Mahl./T`, `Pop./g`),
      T(`Bot. ml/d`, `Bib. ml/d`, `Bib. ml/d`, `Bib. ml/j`, `Fl. ml/T`, `Bib. ml/g`),
      T(`Min/d`, `Min/d`, `Min/d`, `Min/j`, `Min/T`, `Min/g`),
      T(`Sleep/d`, `Sono/d`, `Sueño/d`, `Som./j`, `Schl./T`, `Son./g`),
      T(`Wet/d`, `Xixi/d`, `Pis/d`, `Pipi/j`, `Nass/T`, `Pipì/g`),
      T(`Dirty/d`, `Cocó/d`, `Caca/d`, `Sel./j`, `St./T`, `Cac./g`),
      T(`Mood`, `Disp.`, `Ánimo`, `Hum.`, `Bef.`, `Um.`),
      T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`),
    ], monthRows, [0.09, 0.21, 0.085, 0.095, 0.08, 0.105, 0.075, 0.075, 0.085, 0.10], ['', '', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']);
  }

  // Growth
  const growth = moreList('growth').slice().reverse();

  report.heading(T(`Growth`, `Crescimento`, `Crecimiento`, `Croissance`, `Wachstum`, `Crescita`));
  if (growth.length === 0) {
    report.para(T(`No measurements yet.`, `Ainda sem medições.`, `Aún sin mediciones.`, `Pas encore de mesures.`, `Noch keine Messungen.`, `Ancora nessuna misurazione.`), 10, '#888888');
  } else {
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Age`, `Idade`, `Edad`, `Âge`, `Alter`, `Età`),
      `${growthName('weight')} (kg)`,
      `${growthName('length')} (cm)`,
      `${growthName('head')} (cm)`,
    ], growth.map(function (record) {
      const months = Math.max(0, Math.floor(ageMonthsAt(record.start)));

      return [
        dmyOf(record.start),
        months > 0 ? ageWords(months) : T(`first month`, `1.º mês`, `primer mes`, `premier mois`, `erster Monat`, `primo mese`),
        record.weight ? `${(record.weight / 1000).toFixed(2)} ${growthPercentileText(record, 'weight')}` : '',
        record.length ? `${(record.length / 10).toFixed(1)} ${growthPercentileText(record, 'length')}` : '',
        record.head ? `${(record.head / 10).toFixed(1)} ${growthPercentileText(record, 'head')}` : '',
      ];
    }), [0.16, 0.24, 0.2, 0.2, 0.2], ['', '', 'r', 'r', 'r']);
    growthPdfChart(report, growth);
  }

  // Vaccines
  report.heading(T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`));
  report.table([
    T(`Age`, `Idade`, `Edad`, `Âge`, `Alter`, `Età`),
    T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`),
    T(`Due`, `Prevista`, `Prevista`, `Prévue`, `Fällig`, `Prevista`),
    T(`Done`, `Feita`, `Puesta`, `Faite`, `Erledigt`, `Fatta`),
  ], vaccines().map(function (vaccine) {
    const done = vaccineDone(vaccine);

    return [ageWords(vaccine.months), vaccine.list, dmy(vaccineDay(vaccine)), done ? dmy(done) : ''];
  }), [0.18, 0.5, 0.16, 0.16], ['', '', '', '']);
  report.para(vaccineNames(), 7.5, '#888888');

  // Current Milk Stock
  if (!dadMode && stock.length > 0) {
    report.heading(`${T(`Current milk stock`, `Stock atual de leite`, `Reserva actual de leche`, `Réserve actuelle de lait`, `Aktueller Milchvorrat`, `Scorta attuale di latte`)} (${fridgeMl + freezerMl} ml)`);
    report.table([
      T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Zeit`, `Data e ora`),
      T(`Place`, `Local`, `Lugar`, `Lieu`, `Ort`, `Luogo`),
      'ml',
      T(`Age (days)`, `Idade (dias)`, `Edad (días)`, `Âge (jours)`, `Alter (Tage)`, `Età (giorni)`),
      T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`),
    ], stock.map(function (record) {
      const ageDays = todayNumber() - clockDayNumber(record.start);
      const limit = record.place === 'freezer' ? FREEZER_DAYS : FRIDGE_DAYS;
      const statusText = ageDays > limit
        ? T(`Expired`, `Fora de prazo`, `Caducada`, `Expiré`, `Abgelaufen`, `Scaduto`)
        : T(`${limit - ageDays} days left`, `faltam ${limit - ageDays} dias`, `quedan ${limit - ageDays} días`, `encore ${limit - ageDays} jours`, `noch ${limit - ageDays} Tage`, `ancora ${limit - ageDays} giorni`);

      return [`${dmyOf(record.start)} ${timeOf(record.start)}`, placeName(record.place), record.ml, ageDays, statusText];
    }), [0.24, 0.18, 0.14, 0.14, 0.30], ['', '', 'r', 'r', '']);
  }

  // Mood / Disposição summary and highlights (intense or fever)
  if (allMood.length > 0) {
    const highlights = allMood.filter(moodIsWarn).slice().sort(function (a, b) {
      return a.start - b.start;
    });

    report.heading(`${T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`)} (${allMood.length})`);
    report.para(`${[moodSum.text, moodSum.intensityText].filter(Boolean).join(' · ')}`, 9.5, '#555555');
    if (highlights.length > 0) {
      report.para(T(`Intense episodes & fever:`, `Episódios intensos e febre:`, `Episodios intensos y fiebre:`, `Épisodes intenses et fièvre :`, `Starke Episoden & Fieber:`, `Episodi intensi e febbre:`), 9, '#b02e20', true);
      report.table([
        T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
        T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
        T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`),
        T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ], highlights.map(function (m) {
        return [dmyOf(m.start), timeOf(m.start), moodTagsList(m).map(moodTagName).join(', '), m.intensity ? moodIntensityName(m.intensity) : '', m.note || ''];
      }), [0.13, 0.11, 0.28, 0.14, 0.34], ['', '', '', '', '']);
    }
  }

  // Diary with the photos
  report.heading(T(`Diary`, `Diário`, `Diario`, `Journal intime`, `Tagebuch`, `Diario`));
  if (diaryAll.length === 0) {
    report.para(T(`No moments yet.`, `Ainda sem momentos.`, `Aún sin momentos.`, `Pas encore de moments.`, `Noch keine Momente.`, `Ancora nessun momento.`), 10, '#888888');
  }
  for (const record of diaryAll) {
    const photo = record.photo ? dataUrlBytes(record.photo) : null;
    const info = photo ? jpegInfo(photo) : null;
    const height = info ? Math.min(150, (200 * info.height) / info.width) : 0;
    const width = info ? (height * info.width) / info.height : 0;
    const months = Math.max(0, Math.floor(ageMonthsAt(record.start)));

    report.ensure(Math.max(height, 60) + 16);

    const top = report.y;

    if (info) {
      doc.image(photo, PDF_MARGIN, top, width, height);
    }

    const textLeft = info ? width + 14 : 0;

    report.para(record.title, 12, '#e0507f', true, textLeft);
    report.para(`${dmyOf(record.start)} ${timeOf(record.start)} · ${months > 0 ? ageWords(months) : T(`first month`, `1.º mês`, `primer mes`, `premier mois`, `erster Monat`, `primo mese`)}`, 9, '#888888', false, textLeft);
    if (record.note) {
      report.para(record.note, 10, '#333333', false, textLeft);
    }
    report.y = Math.max(report.y, top + height) + 14;
  }
  return report.output(`${config.name} - ${T(`Full history`, `História completa`, `Historia completa`, `Histoire complète`, `Ganze Geschichte`, `Storia completa`)}`);
}

// Weight on the WHO bands (0-12 months), drawn with lines
function growthPdfChart(report, growth) {
  const points = growth.filter(function (record) {
    return record.weight;
  }).map(function (record) {
    return [ageMonthsAt(record.start), record.weight / 1000];
  }).filter(function (point) {
    return point[0] >= 0 && point[0] <= 12.5;
  });

  if (points.length === 0) {
    return;
  }

  const doc = report.doc;
  const left = PDF_MARGIN + 30;
  const width = PDF_W - 2 * PDF_MARGIN - 40;
  const height = 170;

  report.ensure(height + 30);

  const top = report.y + 6;
  const low = Math.min(whoValue('weight', 0, -2.4), ...points.map(function (point) {
    return point[1];
  }));
  const high = Math.max(whoValue('weight', 12, 2.4), ...points.map(function (point) {
    return point[1];
  }));
  const x = function (months) {
    return left + (months / 12) * width;
  };
  const y = function (value) {
    return top + height - ((value - low) / (high - low)) * height;
  };

  for (let i = 0; i <= 4; i++) {
    const value = low + ((high - low) * i) / 4;

    doc.line(left, y(value), left + width, y(value), '#eeeeee', 0.6);
    doc.text(left - 4, y(value) + 3, value.toFixed(1), 7, { align: 'right', color: '#888888' });
  }
  for (let m = 0; m <= 12; m += 2) {
    doc.text(x(m), top + height + 12, String(m), 7, { align: 'center', color: '#888888' });
  }
  for (const [p, dash] of [[3, false], [50, true], [97, false]]) {
    const curve = [];

    for (let m = 0; m <= 12; m += 0.5) {
      curve.push([x(m), y(whoValue('weight', m, PERCENTILE_Z[p]))]);
    }
    doc.polyline(curve, '#f2a6c0', dash ? 1.2 : 0.8, dash);
    doc.text(left + width + 2, y(whoValue('weight', 12, PERCENTILE_Z[p])) + 3, `P${p}`, 7, { color: '#c97b98' });
  }
  doc.polyline(points.map(function (point) {
    return [x(point[0]), y(point[1])];
  }), '#4fb3f0', 1.8);
  for (const point of points) {
    doc.rect(x(point[0]) - 2.5, y(point[1]) - 2.5, 5, 5, '#4fb3f0');
  }
  doc.text(left, top - 4, `${growthName('weight')} (kg) · ${T(`months`, `meses`, `meses`, `mois`, `Monate`, `mesi`)} · OMS/WHO`, 8, { color: '#888888' });
  report.y = top + height + 24;
}

// One PDF per month of life: full summary, day by day, then EVERY feed, bottle, nap, diaper, mood, pump, growth, vaccine and diary moment
function historyMonthPdf(k) {
  const month = lifeMonth(k);
  const last = Math.min(month.last, todayNumber());
  const report = new PdfReport(`${config.name} · ${ordinalMonth(k)}`, `${dmy(month.first)} - ${dmy(last)}`);
  const dayList = [];

  for (let day = month.first; day <= last; day++) {
    dayList.push(day);
  }

  const dadMode = isDadOnly();
  const rows = reportRows(dayList);
  const feeds = dadMode ? [] : inDays(history, month.first, last).slice().reverse();
  const bottles = inDays(moreList('bottles'), month.first, last).slice().reverse();
  const monthNaps = inDays(naps, month.first, last).slice().reverse();
  const monthDiapers = inDays(moreList('diapers'), month.first, last).slice().reverse();
  const monthMood = inDays(moreList('mood'), month.first, last).slice().reverse();
  const pumped = dadMode ? [] : inDays(moreList('pump'), month.first, last).slice().reverse();
  const monthGrowth = inDays(moreList('growth'), month.first, last).slice().reverse();
  const monthVaccines = vaccines().filter(function (vaccine) {
    const done = vaccineDone(vaccine);

    return done && done >= month.first && done <= last;
  });
  const monthBottleMl = sumBy(bottles, function (record) {
    return record.ml;
  });
  const monthBreastMl = sumBy(bottles, function (record) {
    return record.kind === 'formula' ? 0 : record.ml;
  });
  const monthFormulaMl = sumBy(bottles, function (record) {
    return record.kind === 'formula' ? record.ml : 0;
  });
  const monthFeedSec = sumBy(feeds, function (record) {
    return record.left + record.right;
  });
  const monthLeftSec = sumBy(feeds, function (record) {
    return record.left;
  });
  const monthRightSec = sumBy(feeds, function (record) {
    return record.right;
  });
  const monthBurps = feeds.filter(function (record) {
    return Boolean(record.burp);
  }).length;
  const monthNapSec = sumBy(monthNaps, function (record) {
    return record.seconds;
  });
  const monthWet = sumBy(rows, function (row) {
    return row.wet;
  });
  const monthDirty = sumBy(rows, function (row) {
    return row.dirty;
  });
  const monthVitd = sumBy(rows, function (row) {
    return row.vitd;
  });
  const monthPoops = reportPoopSummary(rows);
  const monthPee = reportPeeSummary(monthDiapers);
  const monthMoodSum = reportMoodSummary(monthMood);

  // Month summary
  report.heading(T(`Month summary`, `Resumo do mês`, `Resumen del mes`, `Résumé du mois`, `Monatsübersicht`, `Riepilogo del mese`));
  const monthBottleKindParts = [
    monthBreastMl > 0 ? `${T(`Breast milk`, `Materno`, `Materna`, `Maternel`, `Muttermilch`, `Materno`)} ${monthBreastMl} ml` : '',
    monthFormulaMl > 0 ? `${T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)} ${monthFormulaMl} ml` : '',
  ].filter(Boolean);
  const monthBottleText = `${bottles.length} · ${monthBottleMl} ml${monthBottleKindParts.length ? ` (${monthBottleKindParts.join(' · ')})` : ''}`;
  const monthSumRows = [];

  if (!dadMode) {
    monthSumRows.push([T(`Breastfeeds`, `Mamadas`, `Tomas pecho`, `Tétées`, `Stillen`, `Poppate`), `${feeds.length} · ${clockFormatDuration(monthFeedSec)} (${T('L', 'E', 'I', 'G', 'L', 'S')} ${minutes(monthLeftSec)} / ${T('R', 'D', 'D', 'D', 'R', 'D')} ${minutes(monthRightSec)} min) · ${T(`burps`, `arrotos`, `eructos`, `rots`, `Bäuerchen`, `ruttini`)} ${monthBurps}/${feeds.length}`]);
  }
  monthSumRows.push([T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`), monthBottleText]);
  if (!dadMode) {
    monthSumRows.push([T(`Pumping`, `Extrações`, `Extracciones`, `Tirages`, `Abpumpen`, `Estrazioni`), `${pumped.length} · ${sumBy(pumped, function (r) {
      return r.ml;
    })} ml`]);
  }
  monthSumRows.push(
    [T(`Sleep`, `Sono`, `Sueño`, `Sommeil`, `Schlaf`, `Sonno`), `${monthNaps.length} ${T(`naps`, `sestas`, `siestas`, `siestes`, `Schläfchen`, `nanne`)} · ${clockFormatDuration(monthNapSec)} · ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${monthNaps.length ? clockFormatDuration(Math.round(monthNapSec / monthNaps.length)) : '-'}`],
    [T(`Diapers`, `Fraldas`, `Pañales`, `Couches`, `Windeln`, `Pannolini`), `${T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`)} ${monthWet} · ${T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)} ${monthDirty}${monthPoops.text ? ` | ${monthPoops.text}` : ''}${monthPee.text ? ` | ${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)}: ${monthPee.text}` : ''}`],
    [T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`), monthMood.length ? `${monthMood.length} · ${[monthMoodSum.text, monthMoodSum.intensityText].filter(Boolean).join(' | ')}` : '0'],
    [T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`), `${monthVitd} / ${dayList.length} ${T(`days`, `dias`, `días`, `jours`, `Tage`, `giorni`)}`]
  );
  report.table(null, monthSumRows, [0.28, 0.72], ['', '']);

  report.heading(T(`Day by day`, `Dia a dia`, `Día a día`, `Jour par jour`, `Tag für Tag`, `Giorno per giorno`));
  if (dadMode) {
    report.table(reportHeaders(), rows.map(function (row) {
      return [
        dmy(row.day),
        reportBottleDayText(row),
        row.sleep,
        row.wet,
        row.dirty,
        row.poop === null ? '' : poopColorName(row.poop) + (poopWarn(row.poop, row.day) ? ' (!)' : ''),
        row.moodCount > 0 ? `${row.moodText}${row.moodWarn ? ' (!)' : ''}` : '',
        row.vitd ? 'v' : '',
      ];
    }), [0.13, 0.17, 0.095, 0.065, 0.065, 0.175, 0.21, 0.09], ['', '', 'r', 'r', 'r', '', '', '']);
  } else {
    report.table(reportHeaders(), rows.map(function (row) {
      return [
        dmy(row.day),
        row.breastFeeds,
        reportBottleDayText(row),
        row.minutes,
        row.sleep,
        row.wet,
        row.dirty,
        row.poop === null ? '' : poopColorName(row.poop) + (poopWarn(row.poop, row.day) ? ' (!)' : ''),
        row.moodCount > 0 ? `${row.moodText}${row.moodWarn ? ' (!)' : ''}` : '',
        row.vitd ? 'v' : '',
      ];
    }), [0.11, 0.07, 0.15, 0.06, 0.08, 0.055, 0.055, 0.16, 0.19, 0.07], ['', 'r', '', 'r', 'r', 'r', 'r', '', '', '']);
  }

  const allMonthFeeds = feeds.map(function (record) {
    return { start: record.start, bottle: null, record: record };
  }).concat(bottles.map(function (record) {
    return { start: record.start, bottle: record, record: null };
  })).sort(function (a, b) {
    return a.start - b.start;
  });

  if (dadMode) {
    report.heading(`${T(`Every bottle`, `Todos os biberões`, `Todos los biberones`, `Tous les biberons`, `Alle Fläschchen`, `Tutti i biberon`)} (${allMonthFeeds.length})`);
    if (allMonthFeeds.length === 0) {
      report.para(T(`No bottles logged this month.`, `Sem biberões registados neste mês.`, `Sin biberones registrados este mes.`, `Aucun biberon noté ce mois-ci.`, `Keine Fläschchen in diesem Monat.`, `Nessun biberon registrato questo mese.`), 10, '#888888');
    } else {
      report.table([
        T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
        T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
        T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
        T(`Details`, `Detalhe`, `Detalle`, `Détail`, `Details`, `Dettaglio`),
        T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`),
      ], allMonthFeeds.map(function (item) {
        const b = item.bottle;
        const labelText = (b.kind === 'formula'
          ? T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)
          : T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`))
          + (b.vitd ? ' · Vit. D' : '');

        return [dmyOf(b.start), timeOf(b.start), T(`Bottle`, `Biberão`, `Biberón`, `Biberon`, `Fläschchen`, `Biberon`), labelText, `${b.ml} ml`];
      }), [0.15, 0.12, 0.17, 0.38, 0.18], ['', '', '', '', 'r']);
    }
  } else {
    report.heading(`${T(`Every feed & bottle`, `Todas as mamadas e biberões`, `Todas las tomas y biberones`, `Toutes les tétées et biberons`, `Alle Mahlzeiten & Fläschchen`, `Tutte le poppate e biberon`)} (${allMonthFeeds.length})`);
    if (allMonthFeeds.length === 0) {
      report.para(T(`No feeds logged this month.`, `Sem mamadas registadas neste mês.`, `Sin tomas registradas este mes.`, `Aucune tétée notée ce mois-ci.`, `Keine Mahlzeiten in diesem Monat.`, `Nessuna poppata registrata questo mese.`), 10, '#888888');
    } else {
      report.table([
        T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
        T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
        T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
        T(`Details`, `Detalhe`, `Detalle`, `Détail`, `Details`, `Dettaglio`),
        T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`),
        T(`Burp`, `Arroto`, `Eructo`, `Rot`, `Bäuerchen`, `Ruttino`),
      ], allMonthFeeds.map(function (item) {
        if (item.bottle !== null) {
          const b = item.bottle;
          const labelText = (b.kind === 'formula'
            ? T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)
            : T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`))
            + (b.vitd ? ' · Vit. D' : '');

          return [dmyOf(b.start), timeOf(b.start), T(`Bottle`, `Biberão`, `Biberón`, `Biberon`, `Fläschchen`, `Biberon`), labelText, `${b.ml} ml`, ''];
        }
        const record = item.record;
        const ended = record.endedRight ? sideName(SIDE_RIGHT) : sideName(SIDE_LEFT);

        return [dmyOf(record.start), timeOf(record.start), T(`Breastfeed`, `Mamada`, `Toma pecho`, `Tétée`, `Stillen`, `Poppata`), `${T('L', 'E', 'I', 'G', 'L', 'S')} ${minutes(record.left)} / ${T('R', 'D', 'D', 'D', 'R', 'D')} ${minutes(record.right)} min · ${T(`end`, `fim`, `fin`, `fin`, `Ende`, `fine`)}: ${ended}`, `${minutes(record.left + record.right)} min`, record.burp ? 'v' : ''];
      }), [0.13, 0.11, 0.15, 0.34, 0.16, 0.11], ['', '', '', '', 'r', '']);
    }
  }

  if (monthNaps.length) {
    report.heading(`${T(`Every sleep / nap`, `Todos os sonos e sestas`, `Todos los sueños y siestas`, `Tous les sommeils et siestes`, `Alle Schläfchen`, `Tutti i sonnellini`)} (${monthNaps.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Duration`, `Duração`, `Duración`, `Durée`, `Dauer`, `Durata`),
    ], monthNaps.map(function (record) {
      return [dmyOf(record.start), `${timeOf(record.start)} - ${timeOf(record.start + record.seconds)}`, clockFormatDuration(record.seconds)];
    }), [0.24, 0.44, 0.32], ['', '', 'r']);
  }

  if (monthDiapers.length) {
    report.heading(`${T(`Every detailed diaper`, `Todas as fraldas detalhadas`, `Todos los pañales detallados`, `Toutes les couches détaillées`, `Alle detaillierten Windeln`, `Tutti i pannolini dettagliati`)} (${monthDiapers.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
      T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`),
      T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
      T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
    ], monthDiapers.map(function (d) {
      const type = d.wet && d.dirty
        ? `${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)} + ${T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)}`
        : (d.dirty ? T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`) : T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`));
      const peeText = d.wet
        ? [optionLabel(peeAmountOptions(), d.peeAmount), peeColorName(d.peeColor)].filter(Boolean).join(' · ') + (peeColor(d.peeColor).warn ? ' (!)' : '')
        : '';
      const poopText = d.dirty
        ? [poopColorName(d.poopColor), optionLabel(poopTextureOptions(), d.poopTexture), optionLabel(poopAmountOptions(), d.poopAmount)].filter(Boolean).join(' · ') + (poopWarn(d.poopColor, clockDayNumber(d.start)) ? ' (!)' : '')
        : '';

      return [dmyOf(d.start), timeOf(d.start), type, peeText, poopText, d.note || ''];
    }), [0.12, 0.10, 0.14, 0.21, 0.23, 0.20], ['', '', '', '', '', '']);
  }

  if (monthMood.length) {
    report.heading(`${T(`Every mood entry`, `Todos os registos de disposição`, `Todos los registros de ánimo`, `Toutes les entrées d'humeur`, `Alle Befindenseinträge`, `Tutti i registri umore`)} (${monthMood.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`),
      T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`),
      T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
    ], monthMood.map(function (m) {
      return [dmyOf(m.start), timeOf(m.start), moodTagsList(m).map(moodTagName).join(', '), m.intensity ? moodIntensityName(m.intensity) : '', m.note || ''];
    }), [0.13, 0.11, 0.28, 0.14, 0.34], ['', '', '', '', '']);
  }

  const monthVitdEntries = vitdAllEntries().filter(function (item) {
    return item.day >= month.first && item.day <= last;
  }).slice().reverse();

  if (monthVitdEntries.length) {
    report.heading(`${T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`)} (${monthVitdEntries.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`),
    ], monthVitdEntries.map(function (v) {
      return [dmy(v.day), v.start ? timeOf(v.start) : '-', T(`Given`, `Dada`, `Dada`, `Donnée`, `Gegeben`, `Data`)];
    }), [0.28, 0.28, 0.44], ['', '', '']);
  }

  if (!dadMode && pumped.length) {
    report.heading(`${T(`Pumping`, `Extrações de leite`, `Extracciones de leche`, `Tirages de lait`, `Abpumpen`, `Estrazioni di latte`)} (${pumped.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Place`, `Local`, `Lugar`, `Lieu`, `Ort`, `Luogo`),
      'ml',
      T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`),
    ], pumped.map(function (record) {
      return [
        dmyOf(record.start),
        timeOf(record.start),
        placeName(record.place),
        record.ml,
        record.used ? T(`Used`, `Usado`, `Usado`, `Utilisé`, `Verbraucht`, `Usato`) : T(`In stock`, `Em stock`, `En reserva`, `En réserve`, `Auf Vorrat`, `In scorta`),
      ];
    }), [0.16, 0.12, 0.26, 0.16, 0.30], ['', '', '', 'r', '']);
  }

  if (monthGrowth.length) {
    report.heading(T(`Growth measurements`, `Medições de crescimento`, `Mediciones de crecimiento`, `Mesures de croissance`, `Wachstumsmessungen`, `Misurazioni crescita`));
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      `${growthName('weight')} (kg)`,
      `${growthName('length')} (cm)`,
      `${growthName('head')} (cm)`,
    ], monthGrowth.map(function (record) {
      return [
        dmyOf(record.start),
        record.weight ? `${(record.weight / 1000).toFixed(2)} ${growthPercentileText(record, 'weight')}` : '',
        record.length ? `${(record.length / 10).toFixed(1)} ${growthPercentileText(record, 'length')}` : '',
        record.head ? `${(record.head / 10).toFixed(1)} ${growthPercentileText(record, 'head')}` : '',
      ];
    }), [0.22, 0.26, 0.26, 0.26], ['', 'r', 'r', 'r']);
  }

  if (monthVaccines.length) {
    report.heading(T(`Vaccines done`, `Vacinas feitas`, `Vacunas puestas`, `Vaccins faits`, `Impfungen erledigt`, `Vaccini fatti`));
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Age`, `Idade`, `Edad`, `Âge`, `Alter`, `Età`),
      T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`),
    ], monthVaccines.map(function (vaccine) {
      return [dmy(vaccineDone(vaccine)), ageWords(vaccine.months), vaccine.list];
    }), [0.18, 0.22, 0.60], ['', '', '']);
  }

  const moments = inDays(moreList('diary'), month.first, last).slice().reverse();

  if (moments.length) {
    report.heading(T(`Diary moments`, `Momentos do diário`, `Momentos del diario`, `Moments du journal`, `Tagebuchmomente`, `Momenti del diario`));
    for (const record of moments) {
      report.para(`${dmyOf(record.start)} ${timeOf(record.start)} · ${record.title}${record.note ? ` - ${record.note}` : ''}`, 10);
    }
  }
  return report.output(`${config.name} - ${ordinalMonth(k)}`);
}

let historyBusy = false;

function historyZipCb(event) {
  const buttonEl = event.currentTarget;
  const status = buttonEl.parentNode.querySelector('.history-status');

  if (historyBusy) {
    return;
  }
  if (!babyBorn()) {
    status.textContent = T(`The story starts on the day the baby is born.`, `A história começa no dia em que o bebé nasce.`, `La historia empieza el día en que nace el bebé.`, `L'histoire commence le jour de la naissance.`, `Die Geschichte beginnt am Tag der Geburt.`, `La storia inizia il giorno della nascita.`);
    return;
  }
  historyBusy = true;
  buttonEl.disabled = true;
  status.textContent = T(`Making the PDFs…`, `A criar os PDF…`, `Creando los PDF…`, `Création des PDF…`, `PDFs werden erstellt…`, `Creo i PDF…`);
  clickSound();
  // Let the label show before the work
  setTimeout(function () {
    let face = null;
    const photos = [];

    faceJpeg().then(function (found) {
      face = found;
      // The photos as taken when this phone or the server has them, else the small copies
      return moreList('diary').slice().reverse().reduce(function (chain, record, i) {
        return chain.then(function () {
          if (!record.photo) {
            return null;
          }
          const photosDir = T('photos', 'fotos', 'fotos', 'photos', 'fotos', 'foto');

          return photoOriginal(record).then(function (blob) {
            const base = `${photosDir}/${pad2(i + 1)}-${dmyFile(clockDayNumber(record.start))}-${fileSafe(record.title)}`;

            if (!blob) {
              photos.push({ name: base + '.jpg', bytes: dataUrlBytes(record.photo) });
              return null;
            }
            return blob.arrayBuffer().then(function (buffer) {
              photos.push({ name: `${base}.${PHOTO_TYPES[blob.type] || 'jpg'}`, bytes: new Uint8Array(buffer) });
            });
          });
        });
      }, Promise.resolve());
    }).then(function () {
      const name = fileSafe(config.name);
      const historySlug = T('full-history', 'historia-completa', 'historia-completa', 'histoire-complete', 'ganze-geschichte', 'storia-completa');
      const monthsDir = T('months', 'meses', 'meses', 'mois', 'monate', 'mesi');
      const monthWord = T('month', 'mes', 'mes', 'mois', 'monat', 'mese');
      const photosDir = T('photos', 'fotos', 'fotos', 'photos', 'fotos', 'foto');
      const files = [{ name: `01-${name}-${historySlug}.pdf`, bytes: historyMainPdf(face) }];

      for (let k = 1; lifeMonth(k).first <= todayNumber(); k++) {
        files.push({ name: `${monthsDir}/${pad2(k)}-${monthWord}-${dmyFile(lifeMonth(k).first)}.pdf`, bytes: historyMonthPdf(k) });
      }
      files.push.apply(files, photos);
      if (face) {
        files.push({ name: `${photosDir}/${name}.jpg`, bytes: face });
      }

      const blob = zipBlob(files);

      downloadBlob(blob, `${historySlug}-${name}-${dmyFile(todayNumber())}.zip`);
      status.textContent = T(`Done: ${files.length} files, ${Math.round(blob.size / 1024)} KB.`, `Pronto: ${files.length} ficheiros, ${Math.round(blob.size / 1024)} KB.`, `Listo: ${files.length} archivos, ${Math.round(blob.size / 1024)} KB.`, `Terminé : ${files.length} fichiers, ${Math.round(blob.size / 1024)} Ko.`, `Fertig: ${files.length} Dateien, ${Math.round(blob.size / 1024)} KB.`, `Fatto: ${files.length} file, ${Math.round(blob.size / 1024)} KB.`);
      happySound();
      confettiPop(buttonEl, 30);
    }).catch(function (error) {
      status.textContent = `${T(`Could not make it`, `Não foi possível criar`, `No se pudo crear`, `Création impossible`, `Erstellen nicht möglich`, `Impossibile crearlo`)} (${error && error.message})`;
    }).finally(function () {
      historyBusy = false;
      buttonEl.disabled = false;
    });
  }, 60);
}

function fullHistoryShow(root) {
  const box = card(root, 'page-card', 40);
  const range = historyRange();
  const monthsCount = (function () {
    let k = 1;

    while (lifeMonth(k + 1).first <= todayNumber()) {
      k++;
    }
    return k;
  })();

  label(box, 'body', T(`The whole story of ${config.name}, from birth to today, in a ZIP file:`, `Toda a história ${config.gender === GENDER_GIRL ? 'da' : 'do'} ${config.name}, do nascimento até hoje, num ficheiro ZIP:`, `Toda la historia de ${config.name}, del nacimiento a hoy, en un archivo ZIP:`, `Toute l'histoire de ${config.name}, de la naissance à aujourd'hui, dans un fichier ZIP :`, `Die ganze Geschichte von ${config.name}, von der Geburt bis heute, in einer ZIP-Datei:`, `Tutta la storia di ${config.name}, dalla nascita a oggi, in un file ZIP:`));

  const list = add(box, el('ul', 'small history-list'));

  const dadMode = isDadOnly();

  for (const line of [
    dadMode
      ? T(`A complete PDF with summary (bottles, sleep, diapers, colours, mood & symptoms, vitamin D), month by month, growth with the WHO curve, vaccines, medals and diary with photos`, `Um PDF completo com resumo (biberões, sono, fraldas, cores, disposição e sintomas, vitamina D), mês a mês, crescimento com a curva da OMS, vacinas, medalhas e diário com as fotos`, `Un PDF completo con resumen (biberones, sueño, pañales, colores, ánimo y síntomas, vitamina D), mes a mes, crecimiento con curva OMS, vacunas, medallas y diario con fotos`, `Un PDF complet avec résumé (biberons, sommeil, couches, couleurs, humeur et symptômes, vitamine D), mois par mois, croissance OMS, vaccins, médailles et journal avec photos`, `Ein vollständiges PDF mit Übersicht (Fläschchen, Schlaf, Windeln, Farben, Befinden & Symptome, Vitamin D), Monat für Monat, WHO-Wachstum, Impfungen, Medaillen und Tagebuch mit Fotos`, `Un PDF completo con riepilogo (biberon, sonno, pannolini, colori, umore e sintomi, vitamina D), mese per mese, crescita OMS, vaccini, medaglie e diario con foto`)
      : T(`A complete PDF with summary (feeds, bottles, pumping, stock, sleep, diapers, colours, mood & symptoms, vitamin D), month by month, growth with the WHO curve, vaccines, stock, medals and diary with photos`, `Um PDF completo com resumo (mamadas, biberões, extrações, stock, sono, fraldas, cores, disposição e sintomas, vitamina D), mês a mês, crescimento com a curva da OMS, vacinas, stock, medalhas e diário com as fotos`, `Un PDF completo con resumen (tomas, biberones, extracciones, reserva, sueño, pañales, colores, ánimo y síntomas, vitamina D), mes a mes, crecimiento con curva OMS, vacunas, reserva, medallas y diario con fotos`, `Un PDF complet avec résumé (tétées, biberons, tirages, réserve, sommeil, couches, couleurs, humeur et symptômes, vitamine D), mois par mois, croissance OMS, vaccins, réserve, médailles et journal avec photos`, `Ein vollständiges PDF mit Übersicht (Stillen, Fläschchen, Abpumpen, Vorrat, Schlaf, Windeln, Farben, Befinden & Symptome, Vitamin D), Monat für Monat, WHO-Wachstum, Impfungen, Vorrat, Medaillen und Tagebuch mit Fotos`, `Un PDF completo con riepilogo (poppate, biberon, estrazioni, scorta, sonno, pannolini, colori, umore e sintomi, vitamina D), mese per mese, crescita OMS, vaccini, scorta, medaglie e diario con foto`),
    dadMode
      ? T(`One PDF per month of life (${monthsCount}): every day, bottle, nap, detailed diaper, mood/symptom, growth, vaccine and diary moment`, `Um PDF por cada mês de vida (${monthsCount}): todos os dias, biberões, sestas, fraldas detalhadas, disposição, crescimento, vacinas e momentos do diário`, `Un PDF por cada mes de vida (${monthsCount}): todos los días, biberones, siestas, pañales detallados, ánimo, crecimiento, vacunas y momentos`, `Un PDF par mois de vie (${monthsCount}) : chaque jour, biberon, sieste, couche détaillée, humeur, croissance, vaccin et moment du journal`, `Ein PDF pro Lebensmonat (${monthsCount}): jeder Tag, Fläschchen, Schläfchen, Windeln, Befinden, Wachstum, Impfungen und Momente`, `Un PDF per ogni mese di vita (${monthsCount}): ogni giorno, biberon, nanna, pannolini dettagliati, umore, crescita, vaccini e momenti`)
      : T(`One PDF per month of life (${monthsCount}): every day, feed, bottle, nap, detailed diaper, mood/symptom, pumping, growth, vaccine and diary moment`, `Um PDF por cada mês de vida (${monthsCount}): todos os dias, mamadas, biberões, sestas, fraldas detalhadas, disposição, extrações, crescimento, vacinas e momentos do diário`, `Un PDF por cada mes de vida (${monthsCount}): todos los días, tomas, biberones, siestas, pañales detallados, ánimo, extracciones, crecimiento, vacunas y momentos`, `Un PDF par mois de vie (${monthsCount}) : chaque jour, tétée, biberon, sieste, couche détaillée, humeur, tirage, croissance, vaccin et moment du journal`, `Ein PDF pro Lebensmonat (${monthsCount}): jeder Tag, Stillen, Fläschchen, Schläfchen, Windeln, Befinden, Abpumpen, Wachstum, Impfungen und Momente`, `Un PDF per ogni mese di vita (${monthsCount}): ogni giorno, poppata, biberon, nanna, pannolini dettagliati, umore, estrazioni, crescita, vaccini e momenti`),
    T(`The diary photos as JPEG pictures`, `As fotografias do diário em JPEG`, `Las fotos del diario en JPEG`, `Les photos du journal en JPEG`, `Die Tagebuchfotos als JPEG`, `Le foto del diario in JPEG`),
  ]) {
    add(list, el('li', '', line));
  }
  label(box, 'small muted', `${dmy(range.first)} - ${dmy(range.last)}`);
  button(box, 'primary', T(`Make the ZIP (PDF + photos)`, `Criar o ZIP (PDF + fotos)`, `Crear el ZIP (PDF + fotos)`, `Créer le ZIP (PDF + photos)`, `ZIP erstellen (PDF + Fotos)`, `Crea lo ZIP (PDF + foto)`), historyZipCb);
  label(box, 'small primary-text center history-status', '');
}

pageRegister('history', {
  icon: 'art_moon',
  title: function () {
    return T(`Full history report`, `Relatório História Completa`, `Informe de la historia completa`, `Rapport de l'histoire complète`, `Bericht der ganzen Geschichte`, `Resoconto della storia completa`);
  },
  note: function () {
    return T(`All the PDFs and photos in a ZIP`, `Todos os PDF e fotos num ZIP`, `Todos los PDF y fotos en un ZIP`, `Tous les PDF et photos dans un ZIP`, `Alle PDFs und Fotos in einem ZIP`, `Tutti i PDF e le foto in uno ZIP`);
  },
  show: fullHistoryShow,
});
