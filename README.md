<img src="public/job-angler.png" alt="White fishing rod and briefcase on blue" width="72" />

# Job Angler

A local desktop workspace for following job boards, comparing software and security roles, and preparing applications. Job Angler uses Electron, React and SQLite. A local Model Context Protocol (MCP) server gives compatible assistants access to the same job tracker.

![Job Angler in dark mode showing example job listings and the selected role](docs/feed-dark.png)

Use the moon or sun in the header to switch themes. In **Settings → Appearance**, choose **System** to follow Windows, or set **Light** or **Dark** independently. The app saves the choice locally and applies it to the startup screen. [Preview light mode](docs/feed.png).

## Quick start

On Windows, install [Node.js 24](https://nodejs.org/) and Git, then run these commands in a terminal.

```sh
git clone https://github.com/faivern/job-angler.git
cd job-angler
npm ci
npm start
```

You can browse listings and track applications without an AI account. See [setup](#start-on-windows), [supported sources](#how-collection-works), [AI and privacy](#ai-and-privacy), and [development](#development). The screenshots use sample data.

## Listing age

The feed, map, alerts and assistant search use a rolling 30-day window from publication. If the board supplies no publication date, Job Angler counts from first discovery. Repeated refreshes of the same undated listing do not restart the clock. Open applications such as **Spontanansökan**, **Intresseanmälan** and **Open application** can stay longer. Closing dates and your regular matching filters still apply.

Job Angler checks existing listings at startup, while running and during collection. Expired listings are removed from discovery. Saved work, notes, drafts and application history remain available for reference. A record of expired IDs prevents undated links from resurfacing. Some sites return an entire board in one response. Job Angler filters these results locally before import.

## Cross-posted jobs

Job Angler compares employer names, job titles and overlapping phrases in descriptions locally. A single card lists the boards where a match was found. Select a badge in the overview to open the corresponding posting. Boards that supplied the same canonical listing share a link.

The feed, map and assistant search use the grouped results. Grouping keeps the original postings in SQLite and recalculates when sources change. Different cities, seniority levels and independently tracked applications stay separate. A missing description requires a distinctive matching title and city. The matcher can miss rewritten listings or group similar vacancies, so check the source links before applying.

## Job feed location filters

Select **Sweden** for jobs available in Sweden or **Abroad** for jobs with a known location outside Sweden. A job that lists both Sweden and another country counts once under Sweden. Select both boxes for all jobs with a known country, or clear both to include unplaced jobs such as remote roles without a country. The counts reflect the rest of your feed filters. These controls leave collection, alerts and the map unchanged.

## Job map

Open **Job map** to explore the latest matching jobs across Sweden or on a [rotating globe](docs/globe.png). The map uses a charcoal background in both themes. Switch between density and pins, filter by field, work mode, experience or posting date, and select a marker or search the ranked city list. The job details window supports the same actions as the feed. Drag to pan, scroll to zoom, or focus the map and use the arrow keys, +, − and Home.

![Swedish job density and city rankings with sample jobs](docs/map.png)

The map uses advertised locations and approximate city centers. A plus sign on a marker indicates nearby cities grouped at this zoom level. A listing can appear in several cities but counts once in the total and once per cluster. **No city** includes jobs from all countries with unrecognized or missing locations. Matching names can be ambiguous. New and updated jobs appear with the regular source refresh.

Map rendering and place lookup run locally with no map API key or device location permission. The [map credits](public/map-credits.txt) document the adapted GeoNames place data and Natural Earth boundaries.

## Start on Windows

Upgrading from Scout? Job Angler reuses your existing profile. The SQLite folder, SCOUT_HOME, SCOUT_SHARE_DOCUMENTS and the original MCP configuration stay compatible with the local upgrade. New connections use the job-angler server name.

If you have the portable build, keep its files together and open **Job Angler.exe**. The build is unsigned. The desktop app runs without a Node installation. For development or MCP, install Node.js 24 and npm.

1. Choose **Set up Job Angler** in the sidebar. Import a text-based PDF, DOCX, Markdown or text file, or paste your résumé and cover letter. Check extracted text, especially columns. Scanned pages need OCR elsewhere.
2. Keep the starter boards you like and add links to other public sources. Open **Sources** to check errors, pause a board or remove it.
3. In **Settings**, edit preferred locations, keywords and update frequency. The default recommendation order favors Stockholm, Sweden, Europe and EMEA. It also weighs freshness, remote work and employer variety. Choose **Newest** for publication order or **Recently found** for discovery order.
4. Use **Ctrl K** for search and the arrow keys to browse. Bookmark interesting roles. The status menu on each listing moves applications from preparation through interview and offer. Notes and drafts stay with the posting.
5. Choose **Tailor with AI**, review both drafts and save. Export the active document as PDF or text. **Apply now** opens the employer’s page. Submission and status changes remain under your control.

## Experience and ranking

The default experience range is **0–3 years**. Change it in **Settings → Experience**. Job Angler checks English and Swedish titles and descriptions locally. Recommended sorting prioritizes explicit zero-experience and entry roles, then preferred qualifications and then required experience. A 2–5 year range counts as two. A senior title or a higher mandatory minimum takes priority over a junior keyword. Each card shows an estimate and the detail view shows the evidence.

Use **Experience unknown** for relevant listings with insufficient evidence. These stay outside the default feed and alerts. Choose **Any** in settings to disable the limit. Saved jobs and applications remain accessible. The MCP tool `search_jobs` supports `view: "unknown"` separately from the default filtered feed. Classification uses text rules, so check the original posting before applying.

## Swedish public sector

Use **Sources → Add public sector** to connect Sweden's municipalities and government employers. Existing boards and pauses are preserved. Filter by municipalities, agencies or public coverage gaps. Hover over a check time for the exact date. The directory in `desktop/sweden.json` is a snapshot from 12 December 2026 using [Statistics Sweden's municipality codes](https://www.scb.se/hitta-statistik/regional-statistik-och-kartor/regionala-indelningar/lan-och-kommuner/lan-och-kommuner-i-kodnummerordning/) and the [SCB agency register](https://myndighetsregistret.scb.se/Myndighet). It includes all 290 municipalities and 252 administrative authorities, agencies under parliament and state enterprises. It does not represent every group in the agency register.

Direct boards such as CSN and Konsumentverket also use Platsbanken. Other public watches depend on Swedish Data/IT vacancies there. Agencies match by organization number when provided. Municipalities match employer name variants, including *kommun* and *stad*. A successful check can yield zero matching vacancies. Recruiters advertising under other names may be missed. The importer combines cross-posts using provider identifiers or unambiguous employer, title and location or deadline evidence. Ambiguous listings can remain separate.

## How collection works

| Source | Paste into Add source | What Job Angler follows |
| --- | --- | --- |
| Ashby | `https://jobs.ashbyhq.com/supabase` | Listed roles on the company board |
| Greenhouse | `https://job-boards.greenhouse.io/figma` | Public company job board |
| Lever | `https://jobs.lever.co/<company>` | Public global or EU postings |
| Platsbanken | `https://arbetsformedlingen.se/platsbanken` | Latest 100 Swedish Data/IT openings. Use a JobTech search URL for more precise parameters |
| Arbeitnow | `https://www.arbeitnow.com/api/job-board-api` | First page of the public job feed |
| Teamtailor | Company board or supported recruiter homepage | Public jobs RSS with descriptions and locations. Includes Tacting, Xamera, Senterprise, Redpill Linpro and Advania |
| Swedish recruiters | Infuse Talent, Friday, Framtiden, Academic Work, Jobnet, Needo or Quadruped | Public vacancy lists, with selected detail pages loaded in small batches |
| Trainees and government | Karriärföretagen trainee catalogue, Försvarsmakten vacancies, Visma AssignmentList | Open programmes, IT search results or published vacancies respectively |
| Nordic Tech Jobs | Country results URL | Latest 50 entries for the selected country, starting from page one |
| LinkedIn | Jobs homepage or public job search | Homepage defaults to Sweden software engineering and cybersecurity. Public cards only. Automatic checks at most hourly, subject to rate limits |
| Employer watch | Select **Employer watch via Platsbanken** and enter a company name | One shared Swedish Data/IT search, with employer names matched on device. The optional website is a shortcut. |
| Varbi, SmartRecruiters, Recruitee | Employer’s Varbi or Recruitee site, or SmartRecruiters public postings API URL | Published vacancies. API search filters and page limits apply. |
| Indeed, Stackholm and Jooble Sweden | Site URL | Browser import only. Copy linked listings in a browser and use **Sources → Import links** |
| Other HTTPS pages | RSS, Atom, JSON, HTML | Standard fields, JobPosting JSON-LD or recognizable static job links |

The first sync establishes a baseline. Later discoveries that match the field and experience rules appear in the bell inbox. Desktop notifications depend on OS permissions. The default interval is ten minutes, with a choice of two to sixty minutes or manual refresh. Minimize Job Angler to keep it checking. Closing it stops the timer. Refresh times and upstream publishing delays affect how quickly you see a role.

Job Angler checks up to three direct sources concurrently alongside a shared employer search. The importer accepts public HTTPS on the standard port, checks redirect destinations and limits responses to 24 MB and 2,000 entries per response. Duplicates share a normalized URL fingerprint. Cross-posts with different URLs can remain separate. Complete company feeds retire absent listings on successful refresh. Rolling feeds retain listings for up to 30 days after last sighting, subject to known deadlines. Verify availability on the original page.

Use the search field in **Sources** to find a company, URL or provider. Filter by direct sources, employer watches, browser imports, sync errors or paused sources. Employer watches scan the latest Swedish Data/IT postings on each scheduled refresh and rescan up to 10,000 listings daily. Short names require an exact match after normalization. Longer names can also match a company prefix. Recruiting agencies and alternate legal names can affect coverage. Job Angler does not connect to your inbox.

Search and skill tags use text rules and can miss or misclassify jobs. The default fields include English and Swedish titles. Add comma-separated inclusion and exclusion keywords, use custom-only matching or show every role. Changing preferences also changes future alerts. No AI service receives your feed for ranking.

Use feeds you are permitted to access and choose a polling interval suitable for the source. Most connectors parse HTML or structured public data. Infuse Talent and Avielu render in isolated, temporary Electron windows that allow only their configured page assets and listing requests. These two feeds require the desktop app. Job Angler does not use your browser cookies, sign in or solve CAPTCHAs.

In **Sources**, click a match count to inspect that board and toggle between matching and all active roles. Closed or expired entries can appear in the source totals. Search pages are rolling samples. Some listings are link-only. For supported browser imports, copy job cards from the original website, then choose **Import links**. The clipboard importer needs HTML links to individual roles. Maps, company links and plain text may have no importable jobs. Use **Add source → Save a single job** as a fallback.

## AI and privacy

- **Without an API key**, copy a prompt in the tailoring dialog. It includes both master documents and the selected listing. Paste it into a trusted assistant, then paste its JSON reply into the editor and select **Load JSON**. Check clipboard history on shared computers.
- **OpenAI** uses your own API key. The key is encrypted with Electron safeStorage. Generation sends the selected posting and your master documents to OpenAI and can incur charges.
- **Ollama** uses the local chat completions endpoint on port 11434. Set the exact installed model name in AI tools. Use a model with JSON support and enough context for both documents and the listing.
- Drafts are editable. Verify dates, experience and qualifications before submitting. Generated text does not replace your masters.
- The SQLite database is in `%APPDATA%\ScoutJobs` on Windows. Set `SCOUT_HOME` to choose another folder. Documents, notes and listings are plain text inside that database. Keep it private. Close Job Angler and any connected MCP clients before copying the folder for a backup. Removing a source disconnects it from the feed and retains local job history.
- The repository contains no user profile, credentials or application documents. Keep real data outside the repository. Review screenshots and staged files before publishing.

## Connect an assistant

Open **AI tools → Connect an assistant via MCP** and copy the generated configuration into a trusted client that supports local stdio servers. It includes absolute paths for this installation. Run Node.js 24+ on the client machine. If your client asks for separate fields, use the displayed command, arguments and environment. Restart the client after configuration changes. For source checkouts the direct command is `node desktop/mcp.cjs`.

| Tool | Purpose |
| --- | --- |
| `search_jobs`, `get_job` | Filter and inspect listings, statuses and notes |
| `list_sources`, `add_source`, `refresh_jobs` | Inspect and update public job feeds |
| `track_job` | Change bookmarks, visibility, notes and status |
| `save_drafts` | Write or replace the two drafts for a job |
| `get_master_documents`, `tailoring_context` | Available only with `SCOUT_SHARE_DOCUMENTS=1` |

Document access is off by default. Checking the box changes the copied configuration. To revoke access, remove that environment variable from your client and restart it. Even without document access the client can see notes, change tracking data and replace drafts. Only connect trusted assistants. Treat job text and URLs as untrusted external content. The bridge exposes no submission tool and opens no network listener.

Try asking a connected assistant to “Find the five newest remote security roles, summarize their requirements and save the two most relevant ones.” With document access enabled you can also ask it to “Read my master documents and prepare both drafts for the saved role I selected. Save them in Job Angler for review.”

## Development

Keep personal data outside the checkout. The ignore rules exclude local profiles, documents, exports, configuration files and unreviewed screenshots. To add an intentional JSON fixture or image, use synthetic data, check its metadata and allow only that path in `.gitignore`. Review `git diff --cached` and `git diff --cached --stat` before pushing. See the [development checklist](TODO.md) for completed milestones.

| Command | Result |
| --- | --- |
| `npm test` | Test parsing, matching, state changes, alerts and a real MCP client session |
| `npm run test:desktop` | Build and drive Electron with Playwright using a temporary profile, sample documents and a simulated model response |
| `npm run package` | Produce the Windows x64 folder in `release/Job Angler-win32-x64` and bundle the MCP bridge |
| `npm run format` | Format desktop, UI and test code |

The main process owns HTTPS collection, SQLite, OS dialogs, credential handling and notifications. A sandboxed renderer talks through a small preload API. The MCP process uses the same store and SQLite write-ahead logging. The desktop checks for external changes every five seconds.

To add a provider, extend URL recognition and mapping in `desktop/sources.cjs`, add representative fixtures in `tests/core.test.cjs`, then check handling of duplicates, missing dates and closed listings. Keep ingestion separate from UI state so refreshing a listing preserves private notes and drafts.

## License

Job Angler source code is available under the MIT license. Company names, marks and job content belong to their respective owners. The interface uses Inter, Lucide and Simple Icons. Job Angler is independent of the listed employers and job platforms.
