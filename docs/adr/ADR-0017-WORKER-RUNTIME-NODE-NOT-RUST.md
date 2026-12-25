# ADR-0017: Achtergrondwerk blijft in Node, in één proces; geen Rust-workers

- Status: voorgesteld
- Datum: 2026-12-20
- Context: derde resource-ronde, na PR #119 (idle-churn, leespaden, transport) en PR #121 (incrementele Git-bronsync, worker-wake)

## Vraag

Kunnen de analyseworker, de Git-synchronisatie en de andere zelfstandige achtergrondprocessen naar Rust, en verdwijnen daarmee permanente Node.js-processen?

## Wat er draait

| Proces | Wat het doet | Waar de tijd zit |
|---|---|---|
| API (`server.ts`) | HTTP, MCP, webhooks. Start Git-bronsync bij push, MCP en Auto Mode | Postgres en Gitea-API |
| Analyseworker (`workers/analysisWorker.ts`) | Jobs claimen, per repository Gitea-metadata lezen (branches, PR's, Actions-runs, workflowbestanden), bevindingen reconciliëren, portfolio-onboarding, housekeeping | Gitea-API en Postgres |
| Autonomy-scheduler, work-graph | Pure functies in het API-proces, geen eigen proces | CPU, maar alleen bij een verzoek |

Er is precies één permanent extra Node-proces: de analyseworker. Git-sync gebruikt geen `git`-CLI en geen clone. Het werkt volledig via de Gitea-API en leest hooguit 60 bestanden en 1,5 MB per repository. Repositoryanalyse leest geen broncode, alleen metadata.

## Afweging

**Voor Rust:**
- ~10–15 MB RSS per worker tegenover ~80 MB voor Node met de Prisma-engine.
- Geen V8-heap.

**Tegen Rust:**
- **Het werk is I/O-gebonden.** Live gemeten: de worker gebruikte ~35 min CPU in 3,6 dagen. Rust versnelt wachten op Gitea en Postgres niet.
- **De domeinlogica zou dubbel bestaan.** Deze logica zou in een tweede taal moeten worden nagebouwd en synchroon gehouden:
  - findings-reconciliatie (fingerprints, `clearCount`, regressie, suppressie);
  - Gitea-issue-sync;
  - portfolio-onboarding met backoff;
  - provisioning;
  - retentie;
  - de claim-, recovery- en annuleersemantiek.

  Elke afwijking daartussen is een correctheidsbug in precies de onderdelen die betrouwbaar moeten blijven: claims, retries, locks en herstel.
- **Het schema heeft één eigenaar.** Prisma is de eigenaar van het schema en de migraties. Een Rust-worker zou daarnaast SQL of een tweede ORM nodig hebben.
- **De winst is ook zonder Rust te halen.** Hetzelfde geheugen (één heap en één Prisma-engine minder) wint de **embedded modus**, zonder een tweede codebase.

## Besluit

1. **Geen migratie naar Rust.** Niet voor de analyseworker, niet voor de Git-sync en niet voor de scheduler.
2. **Embedded worker.** Met `PROJECTBRAIN_ANALYSIS_WORKER_MODE=embedded` draait de analyse-loop in het API-proces.
   - In de single-container (Unraid/Tower) is dit de default. Het permanente tweede Node-proces verdwijnt daar.
   - Een nieuwe job maakt de worker direct in-proces wakker, zonder HTTP-hop.
   - In de compose-opstelling blijft `separate` de default (een eigen container met een eigen geheugen- en CPU-limiet). Embedded kan daar ook: zet het op de backend en laat de `analysis-worker`-service weg.
3. **Betrouwbaarheid blijft in de database.** Claims (`updateMany ... where status=queued`), stale-recovery via de heartbeat, annulering (`cancelRequestedAt`), dedupe (`activeDedupeKey`) en de heartbeat-rij werken in beide modi hetzelfde.
   - Bij een crash of herstart van het API-proces wordt een lopende job op dezelfde manier opnieuw in de wachtrij gezet als na een crash van de losse worker.
   - De stale-recovery draait nu in de retry-loop, zodat een embedded worker niet stopt als de database bij het opstarten nog niet bereikbaar is.

## Gevolgen

- **Single-container:** één Node-heap en één Prisma-engine minder.
  - Op Tower is de losse worker eerder gemeten op ~80 MB RSS.
  - Lokale rooktest (2026-12-20, Windows, idle, beide modi naast elkaar tegen PostgreSQL 16):
    - embedded: één proces met een working set van 106 MB;
    - separate: 105 MB voor de API plus 88 MB voor de worker.
  - Het host-geheugen dat hierdoor vrijkomt, vermindert ook de page-refaults die in de review van 2026-11-14 zijn gemeten.
- **Heartbeat bijna zonder writes.** Een embedded worker wordt door de lezers in hetzelfde proces rechtstreeks in het geheugen gecontroleerd. De heartbeat-rij wordt daarom alleen geschreven bij een statuswijziging en verder elke 4 minuten, onder het stale-venster van 300 s.
  - Lokaal gemeten over 5 idle minuten: 20 writes werden er 1, en die ene kwam van de housekeeping.
- **Geen eigen heaplimiet meer.** In embedded modus deelt analyse de heap (`PROJECTBRAIN_API_HEAP_MB`, default 512) en de Prisma-pool (default 10) met de API.
  - Concurrency blijft begrensd op 2 repositories en batches van 5.
  - Git-sync houdt per repository hooguit ~1,5 MB tekst vast.
  - Wie de isolatie terug wil, zet `PROJECTBRAIN_ANALYSIS_WORKER_MODE=separate`.

## Wanneer Rust wél zinvol wordt

Als ProjectBrain ooit zelf broncode moet verwerken: clones, diffs over grote repositories of parsing van bestanden op schaal. Dat werk is CPU- en geheugengebonden. Ook dan hoort het in een losse, stateloze tool die bestanden in en resultaten uit krijgt, terwijl claims en reconciliatie in de bestaande worker blijven.
