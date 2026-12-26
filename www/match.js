/* Ren logikk uten nettverk: lage søk og grovsortere treff fra Discogs. */
'use strict';

var Match = (function () {
  // «PCS 7027», «PCS-7027» og «pcs.7027» skal regnes som like.
  function code(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  function words(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9æøå]+/g, ' ').trim().split(' ').filter(Boolean);
  }

  // Andel av ordene i «wanted» som finnes i «text» (0–1).
  function overlap(wanted, text) {
    var w = words(wanted), t = words(text);
    if (!w.length) return 0;
    return w.filter(function (x) { return t.indexOf(x) >= 0; }).length / w.length;
  }

  // Søkene kjøres alle sammen, og treffene slås sammen. Smale søk først.
  function searches(r) {
    var list = [];
    function add(p) {
      Object.keys(p).forEach(function (k) { if (!p[k]) delete p[k]; });
      if (!Object.keys(p).length) return;
      p.type = 'release';
      p.per_page = 100;
      var key = JSON.stringify(p);
      if (!list.some(function (x) { return JSON.stringify(x) === key; })) list.push(p);
    }
    (r.catalog_numbers || []).slice(0, 3).forEach(function (c) { add({ catno: c }); });
    if (r.title) {
      add({ artist: r.artist, release_title: r.title, label: r.label, format: 'Vinyl' });
      add({ artist: r.artist, release_title: r.title, format: 'Vinyl' });
      add({ q: [r.artist, r.title].filter(Boolean).join(' '), format: 'Vinyl' });
    }
    return list;
  }

  function asList(x) { return Array.isArray(x) ? x : (x ? String(x).split(', ') : []); }

  // Grovsortering ut fra det søkeresultatet inneholder.
  function score(hit, r) {
    var s = 0;
    var cats = (r.catalog_numbers || []).map(code).filter(Boolean);
    var hitCats = String(hit.catno || '').split(',').map(code).filter(Boolean);
    if (cats.some(function (c) { return hitCats.indexOf(c) >= 0; })) s += 50;
    else if (cats.some(function (c) {
      return c.length > 3 && hitCats.some(function (h) { return h.length > 3 && (h.indexOf(c) >= 0 || c.indexOf(h) >= 0); });
    })) s += 25;
    s += 20 * overlap(r.title, hit.title);
    s += 15 * overlap(r.artist, hit.title);
    s += 15 * overlap(r.label, asList(hit.label).join(' '));
    if (r.country && hit.country && r.country.toLowerCase() === String(hit.country).toLowerCase()) s += 12;
    var year = parseInt(hit.year, 10);
    if (r.year && year) {
      // Året på labelen er ofte opprinnelig utgivelsesår, så en senere utgave får bare litt trekk.
      if (year === r.year) s += 8; else if (year < r.year) s -= 10;
    }
    var formats = asList(hit.format).join(' ').toLowerCase();
    if (/\b(cd|cassette|dvd|file|8-track)/.test(formats) && !/vinyl|lp/.test(formats)) s -= 60;
    if (r.speed === '33' && /7"/.test(formats)) s -= 15;
    return s;
  }

  function rank(hits, r) {
    var seen = {}, out = [];
    hits.forEach(function (h) {
      if (!h || !h.id || seen[h.id]) return;
      seen[h.id] = true;
      out.push({ hit: h, score: score(h, r) });
    });
    return out.sort(function (a, b) { return b.score - a.score; });
  }

  // Det Claude trenger for å skille utgaver fra hverandre.
  function summary(d) {
    return {
      release_id: d.id,
      artist: (d.artists || []).map(function (a) { return a.name; }).join(', '),
      title: d.title,
      country: d.country || '',
      released: d.released || d.year || '',
      labels: (d.labels || []).map(function (l) { return l.name + ' – ' + l.catno; }),
      formats: (d.formats || []).map(function (f) {
        return [f.name].concat(f.descriptions || [], f.text || []).join(', ');
      }),
      companies: (d.companies || []).slice(0, 12).map(function (c) { return c.entity_type_name + ': ' + c.name; }),
      identifiers: (d.identifiers || []).slice(0, 25).map(function (i) {
        return i.type + (i.description ? ' (' + i.description + ')' : '') + ': ' + i.value;
      }),
      notes: String(d.notes || '').slice(0, 2500)
    };
  }

  return { code: code, overlap: overlap, searches: searches, score: score, rank: rank, summary: summary, asList: asList };
})();
