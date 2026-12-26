# Ta i bruk LP-skanner

## 1. Discogs-token

1. Gå til https://www.discogs.com/settings/developers og logg inn.
2. Trykk **Generate new token**.

## 2. Claude API-nøkkel med kreditter fra Max

1. Lag en konto på https://platform.claude.com hvis du ikke har en.
2. Gå til **Settings → Billing** på https://claude.ai (i nettleser, ikke i appen). Under **API credits** velger du
   Console-kontoen din og godtar vilkårene. Koblingen kan ikke endres etterpå uten hjelp fra support.
3. Lag en nøkkel på https://platform.claude.com/settings/keys.

Nøklene skal bare skrives inn i appen. Ikke legg dem i filer, chat eller e-post.

## 3. Publiser

1. GitHub Desktop: **File → Add local repository…** → `E:\Code\LPSkanner`.
2. **Publish repository**. Navn: `lpskanner`. Fjern haken for *Keep this code private*
   (gratis GitHub Pages krever offentlig repo).
3. På github.com: **Settings → Pages → Source: GitHub Actions**.
4. **Actions** → «Publiser til GitHub Pages» → **Run workflow** hvis den ikke har kjørt grønt.
5. Appen ligger på `https://gholme.github.io/LPSkanner/`.

## 4. På telefonen

1. Åpne adressen i Chrome (Android) eller Safari (iPhone).
2. Installer først: **⋮ → Installer app** (Android), eller **Del → Legg til på Hjem-skjerm** (iPhone).
3. Åpne den installerte appen, og skriv inn nøklene under **Innstillinger**.

## Oppdatere senere

Kjør `tools/ny-versjon.ps1 0.3` (neste nummer), og deretter commit og push i GitHub Desktop. Ny versjon er ute etter et par minutter. Appen viser versjonen øverst, og en «Oppdater»-knapp når det finnes en nyere.
