# Shkolla Digjitale Prizren — Desktop ERP

Aplikacion Electron për Windows/Linux, React + JavaScript + Vite + Tailwind,
REST API NestJS dhe PostgreSQL/Prisma. Të gjitha modulet punojnë me databazën;
nuk ka statistika ose të dhëna demonstrative në aplikacion. Ndërfaqja është në
shqip si parazgjedhje, me zgjedhje **Shqip / English** dhe light/dark mode.
Gjuha ruhet në kompjuter dhe zbatohet në ndërfaqe, mesazhe dhe eksportet
PDF/Excel.

Kodi burimor përdor JavaScript: `.js` për API-në dhe skriptet, `.jsx` për
komponentët React. API-ja përdor CommonJS dhe thirrje eksplicite të dekoratorëve
me `tslib`, duke ruajtur metadatat e NestJS për validim dhe injektim të
shërbimeve. `npm run build` kontrollon sintaksën dhe kopjon API-në në `dist`,
ndërsa Vite ndërton ndërfaqen. Nuk nevojitet kompilim TypeScript;
`npm run typecheck` kontrollon me `tsc` modulet që kanë `// @ts-check`
(fillimisht `common/*` dhe `auth/totp.js`). Kalimi në TypeScript bëhet modul pas
moduli: shtohet `// @ts-check` dhe rregullohen gabimet para se moduli të prekë
tjetrin.

Udhëzues për administratorët dhe financat:
[Përdorimi i aplikacionit](docs/PERDORIMI.md).

## Nisja lokale

Kërkon Node.js 22.12+ dhe npm 10+. Për Linux duhet një sesion grafik për
Electron.

Importi i raporteve PDF të DSOS përdor `pdftotext` nga Poppler në serverin e
API-së (`sudo apt install poppler-utils` në Debian/Ubuntu). Imazhi Docker i
përfshin këto mjete. Desktop-i Windows përdor importin përmes serverit.

```bash
npm ci
npm run dev:local
```

`dev:local` krijon një PostgreSQL privat në `127.0.0.1:55432`, skedarët `.env`,
migrimet dhe administratorin fillestar. Databaza ruhet në `.local/postgres/`;
nuk humbet kur mbyllet aplikacioni. Nëse shërbimet janë të hapura, komanda i
përdor dhe nuk nis instanca të dyfishta. Migrimet e reja aplikohen para nisjes.
Konfigurimi për një databazë tjetër nuk mbishkruhet.

Në një terminal tjetër:

```bash
ELECTRON_DEV=1 npm run desktop
```

Në Windows PowerShell:

```powershell
$env:ELECTRON_DEV="1"
npm run desktop
```

Ndërfaqja mund të hapet edhe në `http://localhost:5174`. API-ja është në
`http://127.0.0.1:3000/api`. Login: `ADMIN_EMAIL` dhe `ADMIN_PASSWORD` në
`apps/api/.env`. **Kredencialet në `.env` përdoren gjatë krijimit fillestar;
ndryshimi i tyre më vonë nuk ndryshon fjalëkalimin në databazë.** Për ta
ndryshuar, përdorni faqen Përdoruesit.

Ruajeni terminalin e `dev:local` të hapur kur ai nis shërbimet. `Ctrl+C` ndal
proceset që nisi kjo komandë. Instancat që ishin tashmë aktive nuk ndalen.
PostgreSQL lokal i paketuar është vetëm për zhvillim; për prodhim përdorni
server PostgreSQL të administruar.

Metoda tjeter ma thjesht 22.12.2026 Herën e parë (e ke node_modules tashmë, por
për siguri):

npm ci Nëse do me importu raporte PDF të DSOS: sudo apt install poppler-utils

Terminali 1: nis databazën, API-në dhe ndërfaqen:

npm run dev:local Lëre këtë terminal hapur.

Terminali 2: hap aplikacionin desktop (Electron):

ELECTRON_DEV=1 npm run desktop Ose hape në shfletues: http://localhost:5174

Login: email-i dhe fjalëkalimi janë te ADMIN_EMAIL dhe ADMIN_PASSWORD në
apps/api/.env.

## PostgreSQL i jashtëm / Docker për zhvillim

```bash
cp apps/api/.env.example apps/api/.env
cp apps/desktop/.env.example apps/desktop/.env
```

Vendosni `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ karaktere) dhe
`BACKUP_KEY` (64 karaktere hex të rastësishme). Nëse përdorni Docker, vendosni
`POSTGRES_PASSWORD` në ambient dhe ekzekutoni `docker compose up -d`. Porta 5432
lidhet vetëm me loopback.

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
npm run build
npm run dev
```

`db:seed` krijon vetëm administratorin në një databazë pa përdorues. Nuk krijon
nxënës sintetikë dhe nuk ndryshon përdoruesit ekzistues.

## Puna e përditshme

Rrjedha kryesore është **Faturat → Hap/Paguaj → Ruaj pagesën → Printo faturën**.
Regjistrimi i faturës dhe pagesës bëhet nga e njëjta dritare; PDF-ja përfshin
edhe pagesat e faturës. Lista e muajit dhe historiku i pagesave janë skeda
brenda Faturave. Organizimi dhe administrimi janë menu të palosshme.

PDF-ja e faturës përdor dizajnin e shembullit të shkollës: të dhënat e biznesit,
blerësi, tabela e shërbimit, totalet dhe tabela e pagesave. Të dhënat e biznesit
lexohen nga `SCHOOL_*` në ambientin e API-së.

## Modulet

| Moduli       | Funksionaliteti                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Dashboard    | Nxënës aktivë/joaktivë, kurse, grupe, arkëtime ditore/mujore/vjetore, fatura, borxhe dhe grafik mujor |
| Nxënësit     | CRUD, kërkim, filtrim, renditje, faqe dhe historik i kurseve/faturave/pagesave                        |
| Kurset       | Përshkrim, çmim mujor, kohëzgjatje dhe status                                                         |
| Grupet       | Kurs, instruktor, ditë/orë mësimi, kohëzgjatje, kapacitet dhe numër regjistrimesh                     |
| Regjistrimet | Data, çmim individual, zbritje/ofertë, përfundim dhe ndërrim grupi me historik                        |
| Faturat      | Aprovim nga admini, mungesa Excel, numër unik, periudhë, afat dhe PDF/printim                         |
| Pagesat      | Cash/bankë, pagesa të pjesshme/të plota, ndarje në disa fatura dhe dëshmi PDF                         |
| Borxhet      | Nxënësit me detyrime, faturat e papaguara dhe filtra muaj/kurs/grup                                   |
| Raportet     | Ditore/mujore/vjetore, kurs/grup/metodë, eksport Excel/PDF                                            |
| Përdoruesit  | Krijim/ndryshim, role, aktivizim/çaktivizim dhe fjalëkalime                                           |
| Historiku    | Audit log i veprimeve dhe punëve automatike, me detaje (shuma, metoda, arsyeja, fushat e ndryshuara)  |
| Notat        | Vlerësime për grup (titull, datë, pikë/maksimum); instruktori vetëm për grupet e veta                 |
| Orari        | Orari javor nga ditët dhe ora e grupeve aktive, me filtër sipas instruktorit                          |
| Njoftimet    | Email prindërve për faturat e papaguara dhe vijueshmërinë mujore; dërgim masiv për borxhet e vonuara  |
| Backup       | Kopje manuale/automatike të enkriptuara, shkarkim dhe komandë rikthimi                                |

## Rolet dhe siguria

- **Administrator:** të gjitha modulet, përdoruesit, audit log, backup dhe
  anulimi i faturave dhe pagesave.
- **Financat:** nxënës, kurse, grupe, regjistrime, fatura, pagesa, borxhe dhe
  raporte; pa administrim përdoruesish/backup.
- **Instruktor:** vetëm grupet, regjistrimet, notat dhe nxënësit e grupeve të
  veta (me kontaktin e prindit); pa adresë, email, shënime të zyrës, çmime,
  zbritje ose të dhëna financiare. Këto kufizime zbatohen në API.

Fjalëkalimet ruhen me scrypt dhe salt të rastësishëm. Sesionet janë 8-orëshe, me
hash të tokenit në PostgreSQL. Tokeni ruhet në memorie dhe në `sessionStorage`
të dritares, i lidhur me adresën e API-së; fjalëkalimi nuk ruhet. Pas Refresh-it
sesioni verifikohet me `/auth/me`. Mbyllja e dritares/tab-it e përfundon
ruajtjen lokale; gabimet e rrjetit lejojnë riprovim pa fshirë sesionin. Logout
dhe ndryshimi i fjalëkalimit/rolit/statusit revokojnë sesionet. Administratori i
fundit aktiv nuk mund të çaktivizohet ose të humbasë rolin. Një instruktor me
grupe aktive duhet zëvendësuar para çaktivizimit.

Pas 5 kyçjeve të dështuara llogaria bllokohet 15 minuta. Çdo përdorues mund ta
ndryshojë fjalëkalimin te **Llogaria ime** (ikona e çelësit poshtë majtas) dhe
të aktivizojë verifikimin me dy hapa (TOTP: Google/Microsoft Authenticator).
Nëse dikush humb telefonin, administratori përdor "Rivendos 2FA" te Përdoruesit.
Sekreti TOTP ruhet i enkriptuar (AES-256-GCM) me çelësin `TOTP_KEY` (ose
`BACKUP_KEY` nëse mungon); një kod i përdorur nuk pranohet sërish. Kufiri i
kyçjeve është 10/minutë për email+IP dhe 60/minutë për IP.

Asistenti AI (Groq) nuk merr rezultate nga databaza: përgjigjet me emra/shuma
zëvendësohen në historikun që i dërgohet modelit, dhe telefonat/email-at fshihen
automatikisht. `CHATBOT_ENABLED=false` e çaktivizon plotësisht.

API-ja përdor validim strikt, Helmet, rate limiting dhe CORS të kufizuar.
Electron përdor sandbox, context isolation dhe nuk ekspozon Node.js në renderer.
IPC për PDF/ruajtje pranon vetëm kërkesa nga aplikacioni dhe rrugët zgjidhen nga
dialogu i përdoruesit. Databaza nuk aksesohet nga desktop-i.

## Rregullat financiare

- Monedha: EUR. Vlerat dërgohen si vargje dhjetore dhe ruhen në `Decimal(12,2)`.
  Llogaritjet financiare nuk përdorin floating point.
- Muajt janë kalendarikë. Te **Faturat → Faturat e muajit**, admini kontrollon
  mungesat dhe cakton shumën përfundimtare (nga zero deri te çmimi individual).
  Shuma e propozuar është çmimi individual minus zbritja e regjistrimit (e
  përhershme ose për aq muaj sa caktohen; pastaj vlen çmimi i plotë); ndryshimi
  kërkon arsye. Afati i pagesës është data 15 e muajit të faturës.
- Nuk krijohen fatura në sfond. `AUTO_INVOICES` nuk aktivizon më gjenerim
  automatik. Edhe endpoint-i i vjetër `/invoices/generate` kërkon përdorimin e
  listës për aprovim. Faturat ekzistuese ruhen.
- Kur një muaj paguhet plotësisht, nxënësi shfaqet në listën e muajit pasues
  nëse regjistrimi vazhdon. Muaji i ardhshëm lejohet edhe për regjistrimet e
  reja që fillojnë atë muaj. Pagesat e pjesshme nuk e kalojnë nxënësin te muaji
  i ardhshëm; anulimi i pagesës rifreskon kandidatët ende të paaprovuar.
- Lajmërimi në krye tregon kandidatët e muajit aktual dhe atij pasues;
  rifreskohet pas pagesave/aprovimeve dhe çdo minutë kur aplikacioni është
  hapur.
- Një faturë për nxënës + kurs + muaj, edhe pas ndërrimit të grupit. Numrat
  `FAT-YYYY-NNNNNN` dhe `PAG-YYYY-NNNNNN` caktohen në transaksion. Aprovimi ruan
  shumën, arsyen dhe mungesat që pa admini. Importet pasuese nuk e ndryshojnë
  faturën.
- Importi `.xlsx` ka model me ID-të e nxënësve/kurseve dhe parashikim para
  ruajtjes. Një rresht për nxënës, kurs dhe muaj: orë gjithsej, mungesa dhe
  mungesa me arsye. Rreshtat ekzistues zëvendësohen vetëm pas konfirmimit;
  skedari me gabime nuk ruhet pjesërisht. Kufijtë: 2 MB, 2000 rreshta, vetëm
  fleta e parë. Faturat dhe importi aprovohen vetëm nga admini; financat shohin
  listën.
- Ndryshimi i çmimit të kursit nuk ndryshon çmimin individual të regjistrimeve
  ekzistuese. Zbritja dhe muajt e saj ndryshohen te Regjistrimet ose te profili
  (ADMIN/FINANCE) dhe vlejnë vetëm për faturat e palëshuara. Për ndryshim çmimi,
  përfundoni regjistrimin në fund të muajit dhe krijoni të ri nga muaji pasues.
- Ndërrimi i grupit fillon më datën 1 të një muaji pas fillimit dhe vetëm brenda
  të njëjtit kurs. Ruhet regjistrimi i vjetër dhe lidhja me të riun.
- Pagesa ndahet saktësisht në faturat e një nxënësi. Nuk pranohen shuma
  negative, më shumë se dy shifra dhjetore ose tejkalim i mbetjes.
  `idempotencyKey` parandalon regjistrimin e dyfishtë të një kërkese.
- Anulimi i pagesës nga administratori rikthen detyrimin dhe ruan pagesën/arsyen
  në historik. Raportet paraqesin pagesat e vlefshme sipas datës së pagesës.
  Faturat e paguara nuk anulohen pa anuluar pagesat; numri i faturës së anuluar
  nuk ripërdoret, por për atë muaj mund të lëshohet faturë e re.
- Veprimet financiare përdorin transaksione Serializable me retry të
  konflikteve; databaza ka kufizime shtesë për shumat dhe statuset.
  Nxënësi/kursi/grupi me historik çaktivizohet në vend të fshirjes.

## PDF, Excel dhe printimi

Në Electron, `PDF / Printo` hap dokumentin në një dritare me shikuesin PDF, ku
mund të printohet ose ruhet. Excel dhe backup-et ruhen përmes dialogut native.
Në browser, dokumentet shkarkohen. PDF-të përfshijnë font Unicode të paketuar
dhe licence të fontit; shkronjat shqipe funksionojnë edhe në Windows.

Excel ruan vlerat financiare si numra me dy decimale, që të mund të mblidhen.
Filtrat e raportit zbatohen edhe në eksport.

## Backup dhe rikthimi

`BACKUP_KEY` është një çelës AES-256-GCM hex me 64 karaktere. Nisja lokale e
gjeneron automatikisht. Ruajeni veçmas nga backup-et. Kopjet përmbajnë të gjitha
tabelat e të dhënave të ERP-së dhe audit log; sesionet përjashtohen dhe
revokohen pas rikthimit. Nuk janë dump i konfigurimit të cluster-it PostgreSQL.

Backup automatik: çdo ditë në 02:00 Europe/Tirane dhe në nisje kur mungon kopja
e asaj dite. Kërkon server aktiv dhe `BACKUP_KEY`. `AUTO_BACKUP=false` e
çaktivizon. Skedarët ruhen në `BACKUP_DIR`; në prodhim vendosni volum
persistent.

- `BACKUP_COPY_DIR`: dosje e dytë ku çdo backup kopjohet automatikisht (disk i
  jashtëm, NAS ose dosje e sinkronizuar me cloud). Kopjet janë të enkriptuara.
- `BACKUP_RETENTION` (parazgjedhur 30): sa backup-e mbahen lokalisht në
  `BACKUP_DIR`; më të vjetrat fshihen. Kopjet në `BACKUP_COPY_DIR` nuk fshihen.

Për rikthim, ndaleni API-në dhe punoni në mirëmbajtje. Me të njëjtën
skemë/migrime dhe të njëjtin çelës:

```bash
RESTORE_CONFIRM=RESTORE_DIGITAL_SCHOOL npm run backup:restore -w @erp/api -- /rruga/backup.erpbackup
```

Komanda krijon një backup të gjendjes aktuale para rikthimit dhe e rikthen të
gjithë snapshot-in brenda një transaksioni. Nëse kontrolli i autenticitetit ose
një kufizim i databazës dështon, rikthimi nuk aplikohet. Mos ekzekutoni rikthim
ndërsa API-ja ose klientë të tjerë shkruajnë në databazë.

## Testet

Për testim manual me të dhëna sintetike në databazën lokale ekziston skripti
`node scripts/seed-demo.mjs`. Ai shton 300 nxënës me shënimin
`DEMO-300-20261021`, regjistrime, kurse/grupe testuese, mungesa dhe raste të
ndryshme faturash/pagesash. Ruhet backup i enkriptuar para shtimit. Skripti nuk
ekzekutohet nga nisja normale ose `db:seed`; përsëritja nuk shton dublikata.
`--preview` tregon planin pa shkrim dhe `--verify` kontrollon të dhënat.
Kontaktet janë fiktive. Përmbledhja ruhet në `.local/demo/`.

```bash
npm run lint
npm test
npm run test:erp
npm run test:billing
npm run test:desktop
```

CI (`.github/workflows/ci.yml`) ekzekuton formatimin, lint-in, `npm test` dhe
`test:erp` në çdo push në `main` dhe çdo pull request. Lista e skripteve është
te [scripts/README.md](scripts/README.md).

`test:erp`: PostgreSQL i vërtetë i përkohshëm në 55439, NestJS në 3109, të dhëna
sintetike. Teston CRUD, rolet, mbivendosjen/kapacitetin, transfertat, faturimin
me aprovim, importin e mungesave, pagesat konkurruese, shumat Decimal, anulimet,
PDF/Excel, backup dhe rikthim në databazë tjetër. Nuk prek databazën lokale të
shkollës.

`test:desktop` kërkon sesion grafik dhe kontrollon rrjedhën reale Electron →
REST → PostgreSQL, ruajtjen Excel dhe shikuesin PDF. Rikthen build-in standard
pas testimit. Pamjet ruhen në `tests/screenshots/`; rezultatet në
[tests/VERIFICATION.md](tests/VERIFICATION.md).

## Email-i për njoftimet

Njoftimet për prindërit dërgohen me SMTP. Vendosni në server:

```bash
SMTP_HOST=smtp.shembull.com
SMTP_PORT=587
SMTP_SECURE=false        # true për portin 465
SMTP_USER=njoftime@shkolla.com
SMTP_PASS=...
SMTP_FROM="Shkolla Digjitale <njoftime@shkolla.com>"
SCHOOL_NAME="Shkolla Digjitale Prizren"   # opsional
```

Pa këto, butonat e email-it tregojnë që email-i nuk është konfiguruar. Email-i i
prindit shtohet te forma e nxënësit. I njëjti njoftim nuk dërgohet dy herë
brenda 20 orëve në dërgimin masiv. Çdo dërgim ruhet në historikun e nxënësit dhe
në audit log.

**Kujtesat automatike të pagesave.** Te Llogaria ime (ikona ⚙), administratori i
aktivizon dhe cakton sa ditë para afatit dërgohet kujtesa, sa shpesh përsëritet
pas afatit dhe sa herë gjithsej. Çdo ditë në 09:00 (ora e Kosovës) çdo prind
merr një email me të gjitha faturat e hapura. Çdo faturë mban mend kur është
kujtuar, kështu që ekzekutimi i dytë i së njëjtës ditë nuk e dërgon sërish;
dështimet provohen të nesërmen. "Dërgo tani" e nis menjëherë. Kujtesat janë
fikur derisa t'i aktivizojë administratori.

## Serveri qendror dhe HTTPS

Për provë të përkohshme nga rrjete të ndryshme është përgatitur
`scripts/remote-preview.mjs`. Pasi të jetë miratuar publikimi përmes Cloudflare,
me API-në lokale aktive dhe binarin zyrtar në `.local/bin/cloudflared`:

```bash
node scripts/remote-preview.mjs start
node scripts/remote-preview.mjs status
node scripts/remote-preview.mjs stop
```

Komanda `start` shfaq adresën HTTPS për telefon ose shfletues dhe atë për
desktop (**Konfigurimi i serverit → Ruaj adresën**). Faqja shërbehet nga
`apps/desktop/dist`, prandaj ndërtojeni më parë. Kërkohet kyçja ekzistuese.
Kompjuteri dhe API-ja duhet të qëndrojnë ndezur; adresa ndryshon kur tuneli
riniset. Kjo lidhje është vetëm për provë, pa garanci disponueshmërie. `stop`
mbyll tunelin, duke lënë serverin lokal aktiv. Gjendja dhe log-u ruhen në
`.local/`, jashtë versionimit.

Për punë të përhershme nga çdo kompjuter dhe çdo rrjet duhet një server që rri
ndezur (VPS me Docker Compose 2.24+) dhe një domain i drejtuar te ai, me portat
80/443 të hapura. Konfigurimi është në
[deploy/compose.yaml](deploy/compose.yaml). Kopjoni `deploy/server.env.example`
si `deploy/.env` dhe plotësoni `ERP_DOMAIN`, `POSTGRES_PASSWORD` (hex) dhe
`BACKUP_KEY`; aty vendosen edhe SMTP dhe të dhënat e shkollës. Pastaj:

```bash
docker compose -f deploy/compose.yaml build
docker compose -f deploy/compose.yaml up -d db
docker compose -f deploy/compose.yaml run --rm api npm run db:migrate
docker compose -f deploy/compose.yaml run --rm -e ADMIN_EMAIL -e ADMIN_PASSWORD api npm run db:seed
docker compose -f deploy/compose.yaml up -d
```

Pastaj çdo kompjuter hap `https://DOMAIN` në shfletues dhe kyçet, pa instaluar
asgjë; desktop-i përdor `https://DOMAIN/api`. Prova me dy kompjuterë:
`npm run build && node scripts/integration.mjs --remote`.

Caddy siguron TLS për domain-in. PostgreSQL dhe API-ja nuk publikojnë porta në
internet; vetëm proxy publikohen në 80/443. `TRUST_PROXY_HOPS=1` përdoret vetëm
në këtë konfigurim me një proxy, për rate limiting sipas IP-së së klientit. CORS
për aplikacionin e paketuar: `app://erp`.

Për server pa Docker përdorni `apps/api/.env.production.example`, shërbim
systemd/process manager, PostgreSQL privat dhe reverse proxy HTTPS. Backup-et
dhe çelësi ruhen në server, jo në desktop.

## Paketimi Windows/Linux/macOS

```bash
npm run package:linux
npm run package:win
npm run package:mac
npm run test:desktop-server
```

Secila paketë ndërtohet në vetë sistemin e vet, sepse e përmban serverin e plotë
(API, PostgreSQL, cloudflared). Workflow-i `Desktop release` i ndërton të gjitha
dhe krijon një release draft. Artefaktet dalin në `apps/desktop/release/`. Nëse
Linux-i nuk ka FUSE, niseni AppImage-in me `--appimage-extract-and-run`.

Hapja e parë pyet për rolin e kompjuterit:

- **Kompjuteri kryesor** krijon databazën dhe administratorin, niset vetë me
  kompjuterin dhe punon në prapavijë (ikona pranë orës). Të dhënat, kopjet
  rezervë dhe `serveri.log` janë te dosja e të dhënave të programit
  (`%APPDATA%\@erp\desktop`, `~/.config/@erp/desktop` ose
  `~/Library/Application Support/@erp/desktop`); çinstalimi nuk i fshin. Portat
  47800-47802 dëgjojnë vetëm në vetë kompjuterin.
- **Kompjuter tjetër** kërkon adresën HTTPS të serverit.

Qasja nga kompjuterë të tjerë dhe nga telefoni bëhet me tunel Cloudflare: te
Cloudflare Zero Trust krijoni një tunel me adresën publike drejt
`http://localhost:47800`, pastaj vendosni adresën dhe token-in te **Cilësimet e
serverit**. Instaluesit pa certifikatë nënshkrimi shfaqin paralajmërim në
Windows dhe macOS.

Përditësimi i serverit: backup, aplikimi i migrimeve, rinisja e API-së.
Desktop-i shpërndahet veçmas; nuk përmban kredenciale PostgreSQL. Mos vendosni
`.env`, `.local/` apo çelësa në versionim.

Arkitektura financiare ndjek
[transaksionet Prisma](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions),
PDF-të përdorin [PDFKit](https://pdfkit.org/docs/text.html), dhe punët
automatike përdorin
[NestJS Schedule](https://docs.nestjs.com/techniques/task-scheduling).

Për me hap aplikacionin desktop, hape terminalin në projekt dhe shkruaj: cd
~/Desktop/digital-school-erp npm run dev:local Lëre atë terminal hapur. Në një
terminal tjetër, shkruaj: cd ~/Desktop/digital-school-erp ELECTRON_DEV=1 npm run
desktop

Edhe kjo pjesa bon: lidhja nga PC me Wi-Fi tjetër është përgatitur, por lidhja e
përkohshme aktualisht nuk është aktive.

Për ta provuar:

1. Në PC kryesor mbaje serverin aktiv.
2. Hape një terminal në projekt dhe ekzekuto: node scripts/remote-preview.mjs
   start
3. Komanda ta jep një adresë HTTPS.
4. Në PC tjetër instalo aplikacionin, hape Konfigurimi i serverit, vendose atë
   adresë dhe kliko Ruaj adresën.
5. Kyçu me llogarinë ekzistuese.
