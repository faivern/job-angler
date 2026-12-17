# Job Angler guide

[Installation](../README.md#install-on-windows) · [Sources](#how-collection-works) · [AI and privacy](#ai-and-privacy) · [Development](#development)

## Start on Windows

If you have the portable build, keep its files together and open **Job Angler.exe**. The build is unsigned. The desktop app runs without a Node installation. For development or MCP, install Node.js 24 and npm.

1. Choose **Set up Job Angler** in the sidebar. Import a text-based PDF, DOCX, Markdown or text file, or paste your résumé and cover letter. Check extracted text, especially columns. Scanned pages need OCR elsewhere.
2. Keep the starter boards you like and add links to other public sources. Open **Sources** to check errors, pause a board or remove it.
3. In **Settings**, edit [search preferences](preferences.png) and update frequency. The default recommendation order favors Stockholm, Sweden, Europe and EMEA. It also weighs freshness, remote work and employer variety. Choose **Newest** for publication order or **Recently found** for discovery order.
4. Use **Ctrl K** for search and the arrow keys to browse. Bookmark interesting roles. The status menu on each listing moves applications from preparation through interview and offer. Notes and drafts stay with the posting.
5. Choose **Tailor with AI**, review both drafts and save. Export the active document as PDF or text. **Apply now** opens the employer’s page. Submission and status changes remain under your control.

Use the moon or sun in the header to switch themes. In **Settings → Appearance**, choose **System** to follow Windows, or set **Light** or **Dark** independently. The app saves the choice locally and applies it to the startup screen. [Preview light mode](feed-light.png).

## Refreshing jobs

The timer beside the page title counts down to the next automatic fetch. Hover over it for the local time. Each source follows its own last check and any retry delay. Change the interval in **Settings → Automatic updates** or choose **Manual only**.

Choose **Refresh** for all enabled sources, or refresh one board in **Sources**. Review the scope and choose **Refresh now** to start. **Cancel** or **Esc** closes the prompt without starting a manual check. The workspace pauses while the [progress screen](refresh.png) shows completed source checks, including failed checks. **Jobs fetched** counts distinct listing IDs before filtering and merging similar posts. **New matches** shows how many new alerts remain after those steps.

**Stop refresh** cancels outstanding requests and keeps completed updates. Scheduled checks show progress in the header so you can keep writing. Windows reduced motion settings turn off the animation.

## Copying text

Highlight text to show **Copy**. In editable fields, you can also cut or replace a selection. Right-click a text field to paste or select all. Press **Esc** or click elsewhere to dismiss the menu. Password fields keep their standard keyboard shortcuts.

## Tracking applications

Bookmark a job to keep it in [Applications](applications.png) without changing its status. Use **Filters → Bookmarks only** to see your shortlist. Manually entered postings appear here too.

Choose **Applied** on a job to move its card to **Applications**. The feed selects the next job and updates its counts. Submitted jobs stay out of the feed and map through interview, offer, rejection or withdrawal. You can still open their notes and drafts in **Applications**.

**Preparing** keeps a job in both the feed and Applications. To undo an application, choose **Not applied** in Applications. A matching live job returns to the feed and any bookmark is preserved.

## Listing age

The feed, map, alerts and assistant search use a rolling 30-day window from publication. If the board supplies no publication date, Job Angler counts from first discovery. Repeated refreshes of the same undated listing do not restart the clock. Open applications such as **Spontanansökan**, **Intresseanmälan** and **Open application** can stay longer. Closing dates and your regular matching filters still apply.

Job Angler checks existing listings at startup, while running and during collection. Expired listings are removed from discovery. Saved work, notes, drafts and application history remain available for reference. A record of expired IDs prevents undated links from resurfacing. Some sites return an entire board in one response. Job Angler filters these results locally before import.

## Cross-posted jobs

Job Angler compares employer names, job titles and overlapping phrases in descriptions locally. A single card lists the boards where a match was found. Select a badge in the overview to open the corresponding posting. Boards that supplied the same canonical listing share a link.

The feed, map and assistant search use the grouped results. Grouping keeps the original postings in SQLite and recalculates when sources change. Different cities, seniority levels and independently tracked applications stay separate. A missing description requires a distinctive matching title and city. The matcher can miss rewritten listings or group similar vacancies, so check the source links before applying.

## Job feed location filters

Select **Sweden** for jobs available in Sweden or **Abroad** for jobs with a known location outside Sweden. A job that lists both Sweden and another country counts once under Sweden. Select both boxes for all jobs with a known country, or clear both to include unplaced jobs such as remote roles without a country. The counts reflect the rest of your feed filters. These controls leave collection, alerts and the map unchanged.

## Job map

Open **Job map** to explore the latest matching jobs across Sweden or on a [rotating globe](globe.png). Both views follow the app’s light, dark or system appearance. Changing themes keeps the current zoom, filters and city selection. Switch between density and pins, filter by field, work mode, experience or posting date, and select a marker or search the ranked city list. The job details window supports the same actions as the feed. Drag to pan, scroll to zoom, or focus the map and use the arrow keys, +, − and Home.

![Swedish job density and city rankings with sample jobs](map.png)

The map uses advertised locations and approximate city centers. A plus sign on a marker indicates nearby cities grouped at this zoom level. A listing can appear in several cities but counts once in the total and once per cluster. **No city** includes jobs from all countries with unrecognized or missing locations. Matching names can be ambiguous. New and updated jobs appear with the regular source refresh.

Map rendering and place lookup run locally with no map API key or device location permission. The [map credits](../public/map-credits.txt) document the adapted GeoNames place data and Natural Earth boundaries.

## Experience and ranking

The default experience range is **0–3 years**. Change it in **Settings → Experience**. Job Angler checks English and Swedish titles and descriptions locally. Recommended sorting prioritizes explicit zero-experience and entry roles, then preferred qualifications and then required experience. A 2–5 year range counts as two. A senior title or a higher mandatory minimum takes priority over a junior keyword. Each card shows an estimate and the detail view shows the evidence.

Use **Experience unknown** for relevant listings with insufficient evidence. These stay outside the default feed and alerts. Choose **Any** in settings to disable the limit. Bookmarks and tracked jobs remain accessible in Applications. The MCP tool `search_jobs` supports `view: "unknown"` separately from the default filtered feed. Classification uses text rules, so check the original posting before applying.

### Automatic review on your PC

Job Angler screens unclear postings for Swedish and English experience cues such as “arbetslivserfarenhet”, “du har arbetat” and “first job”. **Experience unknown → Screened out** keeps postings with no description or no cues available for inspection.

To enable local AI on a new Windows x64 computer with a Vulkan-capable GPU, close Job Angler and run `npm run setup:review` from the source folder after `npm ci`. This downloads the native runtime and a checksum-verified [Qwen3 4B Instruct GGUF](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) model of about 2.5 GB into the local data folder under `experience-ai`. Reopen Job Angler. The model runs locally without an API key. The portable ZIP excludes these files.

The **Local AI** panel shows progress and lets you pause or resume. Job Angler reviews up to eight jobs per batch across all locations on startup and after refreshes. It saves results after each batch, and releases the model when the queue is empty. The model reads excerpts with experience cues, so it can miss context. Check the quoted evidence before applying.

Results that fit your range appear automatically. An unspecified mandatory duration stays outside the default feed. Unclear answers stay in **Experience unknown**. Open **Reviewed** to inspect saved results. **Local AI · Reset** leaves that version for manual review. A changed listing is assessed again.

### Optional review with Dot

1. In **Job feed → Experience unknown**, set your location and filters, then open **Review with Dot**.
2. Choose **Copy batch** and paste it into Dot, or attach the **Save JSON** file and ask Dot to follow the included instructions. Each batch contains up to 8 jobs by default, with a choice of 1–20. Long descriptions are kept intact, so a batch can be smaller.
3. Paste Dot’s JSON reply into Job Angler. Select **Preview results**, check the quotes, then save. Copy the next batch to continue.

The export contains job titles, descriptions and short references. Descriptions may include contact details. Sharing happens when you send the batch to your assistant. No API key is needed in Job Angler.

Pause local AI before exporting if you want to review the same jobs with Dot. Optional experience without a stated duration qualifies when your range starts at zero. Saved results skip later batches. **Reviewed · Reset** returns a job to the manual queue.

For assistants that support local MCP, expand **Automate batches with MCP**. Add the review configuration to the client and restart it. **Copy task** gives the assistant instructions to process up to five batches, newest first across all locations. This connection exposes only the two review tools. The assistant saves results directly. Job Angler checks that quotes appear in the posting, but you should verify the interpretation.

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

Job Angler checks up to three direct sources concurrently alongside a shared employer search. The importer accepts public HTTPS on the standard port, checks redirect destinations and limits responses to 24 MB and 2,000 entries per response. Duplicates share a normalized URL fingerprint. Cross-posts with different URLs can remain separate. Complete company feeds retire absent listings on successful refresh. The [listing age rules](#listing-age) apply to rolling feeds. Verify availability on the original page.

Use the search field in **Sources** to find a company, URL or provider. Filter by direct sources, employer watches, browser imports, sync errors or paused sources. Employer watches scan the latest Swedish Data/IT postings on each scheduled refresh and rescan up to 10,000 listings daily. Short names require an exact match after normalization. Longer names can also match a company prefix. Recruiting agencies and alternate legal names can affect coverage. Job Angler does not connect to your inbox.

Search and skill tags use text rules and can miss or misclassify jobs. Under **Settings → Search preferences**, select individual fields or use custom keywords only. Matching recognizes Swedish and English titles, including systemutvecklare, IT-forensiker and kravanalytiker. Any included keyword can qualify a role. Exclusions take priority. Preferred locations affect ranking. Your choices apply to future alerts.

Search fields, keywords, preferred locations and experience limits save automatically to **search-preferences.json** in the local storage folder shown in Settings. Job Angler reads the file at startup and keeps a copy in SQLite. The file contains no API key or application documents. Use **Save preferences** for notification and interval changes. No AI service receives your feed for ranking.

Use feeds you are permitted to access and choose a polling interval suitable for the source. Most connectors parse HTML or structured public data. Infuse Talent and Avielu render in isolated, temporary Electron windows that allow only their configured page assets and listing requests. These two feeds require the desktop app. Job Angler does not use your browser cookies, sign in or solve CAPTCHAs.

In **Sources**, click a match count to inspect that board and toggle between matching and all active roles. Closed or expired entries can appear in the source totals. Search pages are rolling samples. Some listings are link-only. For supported browser imports, copy job cards from the original website, then choose **Import links**. The clipboard importer needs HTML links to individual roles. Maps, company links and plain text may have no importable jobs. Use **Add source → Save a single job** as a fallback.

## AI and privacy

- **Without an API key**, copy a prompt in the tailoring dialog. It includes both master documents and the selected listing. Paste it into a trusted assistant, then paste its JSON reply into the editor and select **Load JSON**. Check clipboard history on shared computers.
- **OpenAI** uses your own API key. The key is encrypted with Electron safeStorage. Generation sends the selected posting and your master documents to OpenAI and can incur charges.
- **Ollama** uses the local chat completions endpoint on port 11434. Set the exact installed model name in AI tools. Use a model with JSON support and enough context for both documents and the listing.
- Drafts are editable. Verify dates, experience and qualifications before submitting. Generated text does not replace your masters.
- Find your database folder in **Settings → Local storage**. Documents, notes and listings are plain text inside that database. Keep it private. Close Job Angler and any connected MCP clients before copying the folder for a backup. Removing a source disconnects it from the feed and retains local job history.
- The repository contains no user profile, credentials or application documents. Keep real data outside the repository. Review screenshots and staged files before publishing.

## Connect an assistant

Open **AI tools → Connect an assistant via MCP** and copy the generated configuration into a trusted client that supports local stdio servers. It includes absolute paths for this installation. Run Node.js 24+ on the client machine. If your client asks for separate fields, use the displayed command, arguments and environment. Restart the client after configuration changes. For source checkouts the direct command is `node desktop/mcp.cjs`.

| Tool | Purpose |
| --- | --- |
| `search_jobs`, `get_job` | Filter and inspect listings, statuses and notes |
| `get_experience_batch`, `submit_experience_reviews` | Read unreviewed postings and save experience classifications. These are the only tools available when `SCOUT_REVIEW_ONLY=1`. |
| `list_sources`, `add_source`, `refresh_jobs` | Inspect and update public job feeds |
| `track_job` | Change bookmarks, visibility, notes and status |
| `save_drafts` | Write or replace the two drafts for a job |
| `get_master_documents`, `tailoring_context` | Available only when you enable document access in the copied configuration |

Document access is off by default. Checking the box changes the copied configuration. To revoke access, clear the checkbox, replace the configuration in your client and restart it. Even without document access the client can see notes, change tracking data and replace drafts. Only connect trusted assistants. Treat job text and URLs as untrusted external content. The bridge exposes no submission tool and opens no network listener.

Try asking a connected assistant to “Find the five newest remote security roles, summarize their requirements and save the two most relevant ones.” With document access enabled you can also ask it to “Read my master documents and prepare both drafts for the saved role I selected. Save them in Job Angler for review.”

## Development

Keep personal data outside the checkout. The ignore rules exclude local profiles, documents, exports, configuration files and unreviewed screenshots. To add an intentional JSON fixture or image, use synthetic data, check its metadata and allow only that path in `.gitignore`. Review `git diff --cached` and `git diff --cached --stat` before pushing. See the [development checklist](../TODO.md) for completed milestones.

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
