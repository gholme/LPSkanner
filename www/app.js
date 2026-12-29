/* Skjermbildene i LP-skanner. */
'use strict';

(function () {
  var VERSION = '0.6'; // endres med tools/ny-versjon.ps1
  // Så mange utgaver sammenlignes i hver runde. Neste runde kjøres bare når ingen er god nok.
  var ROUNDS = [6, 6, 12, 12];
  var CERTAIN = 80;     // prosent som kreves for å stoppe etter første, lille runde
  var GOOD_ENOUGH = 50; // prosent som regnes som et godt treff
  var MAX_CARDS = 5;    // så mange av dem vises med bilder og begrunnelse
  var SLOTS = [
    { id: 'a', name: 'Label', hint: 'Hele labelen, skarpt og uten gjenskinn' },
    { id: 'cover', name: 'Bakside av cover', hint: 'Valgfritt: ta med strekkoden og den lille teksten' },
    { id: 'runout', name: 'Risset nummer', hint: 'Valgfritt: feltet mellom rillene og labelen' }
  ];
  var app = document.getElementById('app');
  var state;
  var collection = null; // mapper og felt fra Discogs, hentes én gang

  function reset() { state = { photos: {}, loading: {}, reading: null, results: null, run: 0, cost: 0 }; }

  /* ---------- små hjelpere ---------- */

  // Bygger elementer med textContent, så tekst fra Discogs og Claude aldri tolkes som HTML.
  function el(tag, props) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'on') Object.keys(props.on).forEach(function (e) { n.addEventListener(e, props.on[e]); });
      else if (k in n) n[k] = props[k];
      else n.setAttribute(k, props[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      [].concat(arguments[i]).forEach(function (c) { if (c || c === 0) n.append(c); });
    }
    return n;
  }
  function show() { app.replaceChildren.apply(app, [].slice.call(arguments).filter(Boolean)); window.scrollTo(0, 0); }

  var toastTimer;
  function toast(text) {
    var t = document.getElementById('toast');
    t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 5000);
  }

  function ready() { return Store.get('discogs') && Store.get('claude') && Store.get('user'); }

  /* ---------- bilder ---------- */

  async function loadPhoto(file, slot) {
    var bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { throw new Error('Kunne ikke åpne bildet. Prøv å ta det på nytt.'); }
    // Små logoer må være lesbare. 2000 er største tillatte side når det sendes mange bilder.
    var f = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    var c = document.createElement('canvas'), blob;
    try {
      c.width = Math.round(bmp.width * f); c.height = Math.round(bmp.height * f);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      blob = await new Promise(function (r) { c.toBlob(r, 'image/jpeg', 0.9); });
    } finally {
      // Gi minnet tilbake med en gang (over 10 MB per bilde), ellers kan det hope seg opp fra plate til plate.
      bmp.close();
      c.width = c.height = 0;
    }
    if (!blob) throw new Error('Kunne ikke gjøre klart bildet. Prøv å ta det på nytt.');
    return { name: slot.name, data: await toBase64(blob), url: URL.createObjectURL(blob) };
  }

  function photoSlot(slot) {
    var photo = state.photos[slot.id], loading = !!state.loading[slot.id];
    function picker(text, camera) {
      var input = el('input', { type: 'file', accept: 'image/*', id: 'file-' + slot.id + (camera ? '-cam' : '-gal') });
      if (camera) input.setAttribute('capture', 'environment');
      input.addEventListener('change', async function () {
        var file = input.files[0], me = state, token = {}, next = null;
        if (!file) return;
        // Et mobilbilde tar litt tid å gjøre klart. Vis det med en gang, og la søket vente.
        me.loading[slot.id] = token;
        refreshSlot(slot);
        try { next = await loadPhoto(file, slot); } catch (e) { toast(e.message); }
        if (me !== state || me.loading[slot.id] !== token) { // startet på nytt, eller tok et nyere bilde
          if (next) URL.revokeObjectURL(next.url);
          return;
        }
        delete me.loading[slot.id];
        if (next) {
          if (me.photos[slot.id]) URL.revokeObjectURL(me.photos[slot.id].url);
          me.photos[slot.id] = next;
        }
        refreshSlot(slot);
      });
      return el('label', { className: camera ? 'button' : 'button quiet' }, text, input);
    }
    return el('section', { className: 'slot', id: 'slot-' + slot.id },
      loading ? el('div', { className: 'disc spin' }) : photo ? el('img', { src: photo.url, alt: slot.name }) : el('div', { className: 'disc' }),
      el('div', {},
        el('h2', {}, slot.name),
        el('p', { className: 'muted', role: 'status' }, loading ? 'Gjør klart bildet …' : slot.hint),
        el('div', { className: 'row' }, picker(photo ? 'Ta nytt' : 'Ta bilde', true), picker('Velg bilde', false))));
  }

  /* ---------- start ---------- */

  function home() {
    if (!ready()) return settings();
    show(el('div', {}, SLOTS.map(photoSlot)), homeActions());
  }

  function homeActions() {
    var has = !!(state.photos.a || state.photos.cover), loading = Object.keys(state.loading).length > 0;
    return el('div', { id: 'home-actions' },
      el('button', { type: 'button', className: 'big', id: 'find', disabled: !has || loading, on: { click: function () { run(false); } } },
        loading ? 'Venter på bildet …' : 'Finn platen'),
      Object.keys(state.photos).length
        ? el('button', { type: 'button', className: 'quiet wide', on: { click: startOver } }, 'Start på nytt') : null);
  }

  // Bytter bare ut det ene feltet, så et kamera som er åpent for et annet felt ikke mister bildet sitt.
  function refreshSlot(slot) {
    var node = document.getElementById('slot-' + slot.id);
    if (!node) return; // et annet skjermbilde vises nå
    node.replaceWith(photoSlot(slot));
    document.getElementById('home-actions').replaceWith(homeActions());
  }

  // Stopper søket helt, så det ikke fortsetter å hente bilder og bruke tokens i bakgrunnen.
  function stop() {
    state.run++;
    if (state.abort) state.abort.abort();
    state.abort = null;
  }

  function startOver() {
    stop();
    Object.keys(state.photos).forEach(function (k) { URL.revokeObjectURL(state.photos[k].url); });
    reset(); home();
  }

  /* ---------- søk ---------- */

  function progress(text) {
    show(el('section', { className: 'working' }, el('div', { className: 'disc spin' }), el('p', { role: 'status' }, text),
      el('button', { type: 'button', className: 'quiet', on: { click: function () { stop(); home(); } } }, 'Avbryt')));
  }

  async function run(keepReading) {
    stop();
    var mine = state.run, me = state, costBefore = Claude.cost();
    var signal = (state.abort = new AbortController()).signal;
    // Et avbrutt søk skal ikke skrive over skjermen når svaret kommer.
    function step(text) {
      if (me !== state || mine !== state.run) throw { cancelled: true };
      if (text) progress(text);
    }
    var photos = SLOTS.map(function (s) { return state.photos[s.id]; }).filter(Boolean);
    try {
      if (!keepReading) {
        state.reading = null;
        step('Leser bildene …');
        var reading = await Claude.read(photos, signal);
        step();
        state.reading = reading;
      }
      var r = state.reading;
      if (!Match.searches(r).length) {
        state.results = { list: [], total: 0, note: 'Fant for lite tekst på bildet til å søke.' };
        return results();
      }
      step('Søker på Discogs …');
      var ranked = await findCandidates(r, signal);
      step();
      if (!ranked.length) { state.results = { list: [], total: 0 }; return results(); }

      // Utvalget bygger bare på tekst. Passer ingen av labelene, sammenlignes de neste utgavene også.
      var picked = [], done = 0, next = '', withoutImages = false, top = -1;
      for (var round = 0; round < ROUNDS.length && done < ranked.length && top < (round === 1 ? CERTAIN : GOOD_ENOUGH); round++) {
        var batch = ranked.slice(done, done + ROUNDS[round]);
        step((round ? 'Ikke sikker nok ennå. Ser på ' : 'Sammenligner ') + 'utgave ' + (done + 1) + '–' + (done + batch.length) + ' av ' + ranked.length + ' …');
        var details, answer;
        try {
          details = await Promise.all(batch.map(function (x) { return Discogs.release(x.hit.id, signal); }));
          step();
          answer = await Claude.compare(photos, r, details, signal);
        } catch (e) {
          if (e.cancelled || signal.aborted || !picked.length) throw e;
          toast(e.message + ' Viser det som er sammenlignet.');
          break;
        }
        step();
        done += batch.length;
        withoutImages = withoutImages || !!answer.withoutImages;
        var byId = {};
        details.forEach(function (d) { byId[d.id] = d; });
        answer.candidates.forEach(function (c) {
          if (!byId[c.release_id]) return;
          picked.push({ d: byId[c.release_id], c: c });
          delete byId[c.release_id];
          if (c.confidence > top) { top = c.confidence; next = answer.next_check; }
        });
      }
      picked.sort(function (a, b) { return b.c.confidence - a.c.confidence; });
      // Er noe et godt treff, vises ikke utgaver som ligger langt bak som forslag.
      var cards = picked.filter(function (x) { return top < GOOD_ENOUGH || x.c.confidence >= top / 3; }).slice(0, MAX_CARDS);
      state.results = {
        list: cards, cost: Claude.cost() - costBefore, compared: done, total: ranked.length, next: next, withoutImages: withoutImages, weak: top < GOOD_ENOUGH,
        rest: picked.slice(cards.length).map(function (x) {
          return { id: x.d.id, country: x.d.country, year: x.d.year, catno: ((x.d.labels || [])[0] || {}).catno };
        }).concat(ranked.slice(done, done + 20).map(function (x) { return x.hit; }))
      };
      state.cost += state.results.cost;
      results();
    } catch (e) {
      if (e.cancelled || me !== state || mine !== state.run) return;
      console.error(e);
      show(el('section', { className: 'card' }, el('h2', {}, 'Det stoppet opp'), el('p', {}, e.message || 'Ukjent feil.'),
        el('button', { type: 'button', className: 'big', on: { click: function () { run(!!state.reading); } } }, 'Prøv igjen'),
        el('button', { type: 'button', className: 'quiet wide', on: { click: home } }, 'Tilbake')));
    }
  }

  async function findCandidates(r, signal) {
    var pages = await Promise.all(Match.searches(r).map(function (p) { return Discogs.search(p, signal); }));
    var hits = [].concat.apply([], pages);
    var ranked = Match.rank(hits, r);
    // Hent alle vinylutgavene av samme album, også de søket ikke traff.
    var top = ranked.find(function (x) { return x.hit.master_id; });
    if (top && top.score >= 40) {
      var versions = await Discogs.versions(top.hit.master_id, signal);
      ranked = Match.rank(hits.concat(versions.map(function (v) {
        return {
          id: v.id, title: top.hit.title, catno: v.catno, label: v.label, country: v.country,
          year: v.released, format: v.format, thumb: v.thumb
        };
      })), r);
    }
    return ranked.filter(function (x) { return x.score >= 20; });
  }

  /* ---------- resultat ---------- */

  function results() {
    var res = state.results;
    var best = res.list[0];
    show(
      el('h2', {}, !best ? 'Ingen treff' : res.weak ? 'Fant ingen sikker utgave' : 'Forslag'),
      best ? el('p', { className: 'muted' }, 'Fant ' + res.total + ' mulige utgaver. Sammenlignet ' + res.compared + ' av dem.')
        : el('p', {}, (res.note || 'Fant ikke platen på Discogs.') + ' Rett opp teksten under, eller ta et nytt bilde.'),
      res.cost ? el('p', { className: 'muted', id: 'cost' }, 'Pris for søket: ca. ' + usd(res.cost) +
        (state.cost > res.cost + 0.0005 ? '. Hittil for denne platen: ' + usd(state.cost) : '') + '.') : null,
      res.withoutImages ? el('p', { className: 'notice' }, 'Bildene på Discogs kunne ikke hentes. Forslagene bygger bare på tekst.') : null,
      res.next ? el('p', { className: 'notice' }, el('strong', {}, 'Sjekk dette: '), res.next) : null,
      el('div', {}, res.list.map(resultCard)),
      res.rest && res.rest.length ? el('details', { className: 'card' }, el('summary', {}, 'Andre utgaver (' + res.rest.length + ')'),
        res.rest.map(function (h) {
          return el('p', {}, link(h.id, [h.country, h.year, h.catno].filter(Boolean).join(' · ') || 'Utgave ' + h.id));
        })) : null,
      readingForm(),
      el('button', { type: 'button', className: 'wide', on: { click: home } }, state.photos.cover ? 'Bytt eller legg til bilder' : 'I tvil? Ta bilde av baksiden av coveret'),
      el('button', { type: 'button', className: 'quiet wide', on: { click: startOver } }, 'Neste plate'));
  }

  function usd(x) { return x.toFixed(2).replace('.', ',') + ' USD'; }

  function link(id, text) {
    return el('a', { href: 'https://www.discogs.com/release/' + Number(id), target: '_blank', rel: 'noopener noreferrer' }, text);
  }

  function points(title, items, cls) {
    return items && items.length ? el('div', { className: cls }, el('h4', {}, title),
      el('ul', {}, items.map(function (t) { return el('li', {}, t); }))) : null;
  }

  function resultCard(item, index) {
    var d = item.d, c = item.c;
    var labels = (d.labels || []).map(function (l) { return l.name + ' ' + l.catno; }).join(', ');
    var images = (d.images || []).slice(0, 8);
    var actions = el('div', {});
    var card = el('section', { className: 'card' + (index ? '' : ' best') },
      el('div', { className: 'head' },
        el('h3', {}, (d.artists || []).map(function (a) { return a.name; }).join(', ') + ' – ' + d.title),
        el('span', { className: 'pct' }, c.confidence + ' %')),
      el('p', {}, [d.country, d.released || d.year, labels].filter(Boolean).join(' · ')),
      images.length ? el('div', { className: 'strip' }, images.map(function (p) {
        return el('a', { href: p.uri, target: '_blank', rel: 'noopener noreferrer' }, el('img', { src: p.uri150, alt: 'Bilde fra Discogs', loading: 'lazy' }));
      })) : el('p', { className: 'muted' }, 'Ingen bilder på Discogs.'),
      points('Stemmer', c.matches, 'yes'),
      points('Avviker eller usikkert', c.differences, 'no'),
      el('p', {}, link(d.id, 'Åpne på Discogs'), ' · ID ' + d.id),
      actions);
    actions.append(el('button', { type: 'button', className: index ? 'wide' : 'big', on: { click: function () { addForm(d.id, actions); } } }, 'Legg til i samlingen'));
    return card;
  }

  function readingForm() {
    var r = state.reading;
    function field(id, text, value) {
      return el('label', { className: 'field' }, text, el('input', { id: id, value: value || '', autocomplete: 'off' }));
    }
    var form = el('form', {},
      field('r-artist', 'Artist', r.artist), field('r-title', 'Tittel', r.title), field('r-label', 'Plateselskap', r.label),
      field('r-cat', 'Katalognummer (komma mellom flere)', (r.catalog_numbers || []).join(', ')),
      field('r-barcode', 'Strekkode', r.barcode),
      field('r-country', 'Land (engelsk navn)', r.country),
      r.label_design ? el('p', { className: 'muted' }, r.label_design) : null,
      r.unreadable ? el('p', { className: 'notice' }, r.unreadable) : null,
      el('button', { type: 'submit', className: 'wide' }, 'Søk igjen med denne teksten'));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      function v(id) { return form.querySelector('#' + id).value.trim(); }
      state.reading = Object.assign({}, r, {
        artist: v('r-artist'), title: v('r-title'), label: v('r-label'), country: v('r-country'), barcode: v('r-barcode'),
        catalog_numbers: v('r-cat').split(',').map(function (s) { return s.trim(); }).filter(Boolean)
      });
      run(true);
    });
    return el('details', { className: 'card', open: !state.results.list.length }, el('summary', {}, 'Dette leste jeg på platen'), form);
  }

  /* ---------- legge til i samlingen ---------- */

  function dropdown(id, text, options, selected) {
    return el('label', { className: 'field' }, text, el('select', { id: id }, options.map(function (o) {
      return el('option', { value: o.value, selected: String(o.value) === String(selected) }, o.text);
    })));
  }

  async function addForm(id, box) {
    box.replaceChildren(el('p', { className: 'muted' }, 'Sjekker samlingen din …'));
    try {
      if (!collection) {
        var got = await Promise.all([Discogs.folders(), Discogs.fields()]);
        collection = {
          folders: got[0].filter(function (f) { return f.id !== 0; }), // 0 er «alle» og kan ikke lagres i
          fields: got[1].filter(function (f) { return f.type === 'dropdown'; })
        };
      }
      var owned = await Discogs.owned(id);
      var folder = dropdown('folder-' + id, 'Mappe', collection.folders.map(function (f) { return { value: f.id, text: f.name }; }), Store.get('folder') || 1);
      var fields = collection.fields.map(function (f) {
        return { f: f, node: dropdown('field-' + id + '-' + f.id, f.name, [{ value: '', text: 'Ikke valgt' }].concat(f.options.map(function (o) { return { value: o, text: o }; })), '') };
      });
      var button = el('button', { type: 'button', className: 'big' }, owned ? 'Legg til ett eksemplar til' : 'Lagre i samlingen');
      button.addEventListener('click', function () {
        button.disabled = true;
        save(id, folder.querySelector('select').value, fields.map(function (x) {
          return { id: x.f.id, name: x.f.name, value: x.node.querySelector('select').value };
        }).filter(function (x) { return x.value; }), box, button);
      });
      box.replaceChildren.apply(box, [
        owned ? el('p', { className: 'notice' }, 'Du har allerede denne utgaven i samlingen (' + owned + ' stk.).') : '',
        folder].concat(fields.map(function (x) { return x.node; }), [button]));
    } catch (e) {
      box.replaceChildren(el('p', { className: 'notice' }, e.message),
        el('button', { type: 'button', className: 'wide', on: { click: function () { addForm(id, box); } } }, 'Prøv igjen'));
    }
  }

  async function save(id, folder, values, box, button) {
    var added;
    try { added = await Discogs.add(folder, id); }
    catch (e) { button.disabled = false; toast(e.message + ' Sjekk samlingen før du prøver igjen.'); return; }
    Store.set('folder', folder);
    var failed = [];
    for (var i = 0; i < values.length; i++) {
      try { await Discogs.setField(folder, id, added.instance_id, values[i].id, values[i].value); }
      catch (e) { failed.push(values[i].name); }
    }
    box.replaceChildren(
      el('p', { className: 'done' }, 'Lagt til i samlingen.'),
      failed.length ? el('p', { className: 'notice' }, 'Disse feltene ble ikke lagret: ' + failed.join(', ') + '. Sett dem på Discogs.') : '',
      el('button', { type: 'button', className: 'big', on: { click: startOver } }, 'Neste plate'));
  }

  /* ---------- innstillinger ---------- */

  function settings() {
    function secret(id, text, key) {
      return el('label', { className: 'field' }, text, el('input', {
        id: id, type: 'password', autocomplete: 'off', placeholder: Store.get(key) ? 'Lagret – skriv for å bytte' : ''
      }));
    }
    var status = el('p', { role: 'status', className: 'muted' }, Store.get('user') ? 'Koblet til Discogs som ' + Store.get('user') + '.' : '');
    var form = el('form', { className: 'card' },
      el('h2', {}, 'Innstillinger'),
      el('p', {}, 'Nøklene lagres bare på denne telefonen, og sendes bare til Discogs og Claude.'),
      secret('s-discogs', 'Discogs-token', 'discogs'),
      el('p', { className: 'muted' }, el('a', { href: 'https://www.discogs.com/settings/developers', target: '_blank', rel: 'noopener noreferrer' }, 'Lag token på Discogs'), ' («Generate new token»)'),
      secret('s-claude', 'Claude API-nøkkel', 'claude'),
      el('p', { className: 'muted' }, el('a', { href: 'https://platform.claude.com/settings/keys', target: '_blank', rel: 'noopener noreferrer' }, 'Lag nøkkel hos Claude')),
      dropdown('s-model', 'Modell', [
        { value: 'claude-opus-5-6', text: 'Opus 5.6 – mest treffsikker' },
        { value: 'claude-sonnet-5-6', text: 'Sonnet 5.6 – omtrent halv pris' }], Store.get('model') || 'claude-opus-5-6'),
      el('button', { type: 'submit', className: 'big' }, 'Lagre'),
      status,
      ready() ? el('button', { type: 'button', className: 'quiet wide', on: { click: home } }, 'Tilbake') : null,
      Store.get('discogs') || Store.get('claude') ? el('button', { type: 'button', className: 'quiet wide', on: { click: function () {
        ['discogs', 'claude', 'user', 'folder'].forEach(function (k) { Store.set(k, ''); });
        collection = null; settings(); toast('Nøklene er slettet fra telefonen.');
      } } }, 'Slett nøklene fra telefonen') : null);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var d = form.querySelector('#s-discogs').value.trim(), c = form.querySelector('#s-claude').value.trim();
      Store.set('model', form.querySelector('#s-model').value);
      if (c) Store.set('claude', c);
      if (d) { Store.set('discogs', d); Store.set('user', ''); collection = null; }
      if (!Store.get('discogs') || !Store.get('claude')) { status.textContent = 'Begge nøklene må fylles ut.'; return; }
      status.textContent = 'Sjekker Discogs …';
      try {
        Store.set('user', (await Discogs.identity()).username);
        toast('Koblet til Discogs som ' + Store.get('user') + '.');
        home();
      } catch (err) { status.textContent = err.message; }
    });
    show(form);
  }

  /* ---------- versjon ---------- */

  // Viser versjonen som faktisk kjører, og sier fra når en nyere er publisert.
  async function checkVersion() {
    var box = document.getElementById('version');
    var latest = '';
    try { latest = (await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json()).version; } catch (e) { /* uten nett */ }
    if (latest && latest !== VERSION) {
      box.replaceChildren('Versjon ' + VERSION + ' ', el('button', { type: 'button', on: { click: function () {
        location.replace('./?v=' + encodeURIComponent(latest));
      } } }, 'Oppdater til ' + latest));
    } else box.textContent = 'Versjon ' + VERSION + (latest ? ' (siste)' : '');
  }
  document.getElementById('version').textContent = 'Versjon ' + VERSION;
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkVersion(); });
  checkVersion();

  document.getElementById('btn-settings').addEventListener('click', function () { stop(); settings(); });
  Discogs.onWait = function () { toast('Discogs tar imot 60 oppslag i minuttet. Venter litt før neste …'); };
  reset();
  home();
})();
