# LP-skanner

Ta bilde av labelen på en LP, og få forslag til nøyaktig hvilken utgave det er på Discogs. Riktig utgave
legges rett i samlingen. Ren HTML/CSS/JavaScript uten avhengigheter og uten byggesteg.

## Slik virker det

1. Claude leser labelen: artist, tittel, plateselskap, katalognummer, land, farge og design.
2. Appen søker på Discogs, og henter alle vinylutgavene av samme album.
3. De 12 mest sannsynlige utgavene hentes i detalj. Claude sammenligner bildene dine med teksten og bildene der.
4. De 5 beste vises med hva som stemmer og hva som avviker.

Har flere utgaver helt lik label, er det ofte bare nummeret som er risset i platen (matrise) som skiller dem.
Legg da til bilde av «Risset nummer», og søk igjen.

## Filer

| Fil | Hva |
|---|---|
| `www/match.js` | Lager søkene og grovsorterer treffene (ingen nettverk). |
| `www/api.js` | Kall til Discogs og Claude, og instruksene til Claude. |
| `www/app.js` | Skjermbildene. |
| `tools/server.ps1` | Lokal webserver: http://localhost:8766/ |
| `tools/lag-ikoner.ps1` | Lager ikonene. |
| `DEPLOY.md` | Nøkler, publisering og installasjon på telefonen. |

## Nøkler og personvern

- Nøklene skrives inn i appen og lagres bare på telefonen (localStorage). De skal aldri inn i repoet.
- `index.html` har en regel (Content-Security-Policy) som gjør at siden bare kan snakke med Discogs og Claude.
- Bildene sendes til Claude for lesing. De lagres ikke av appen.

## Merk

- Appen deler domene med PlanteApp (`<brukernavn>.github.io`). Lagrede verdier har derfor prefikset `lpskanner.`.
- Appen har med vilje ingen service worker. Den trenger nett uansett.
