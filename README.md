# <img src="public/job-angler.png" width="36" alt=""> Job Angler

Job Angler brings job boards together in one Windows app. It groups duplicate listings and alerts you when new jobs match your search.

<a href="docs/feed-dark.png"><img src="docs/feed-dark.png" width="49%" alt="Job feed with a selected role and links to the boards that posted it"></a>
<a href="docs/map.png"><img src="docs/map.png" width="49%" alt="Map showing where jobs are concentrated across Sweden"></a>

Filter by experience, location, or field. Explore the map, bookmark jobs, and track applications. You can also use AI to tailor your résumé and cover letter.

<details>
<summary>More screenshots · sample data</summary>

<a href="docs/applications.png"><img src="docs/applications.png" width="49%" alt="Applications with interview, applied, and preparing statuses"></a>
<a href="docs/preferences.png"><img src="docs/preferences.png" width="49%" alt="Search preferences with Swedish job titles and ten fields of interest"></a>
<a href="docs/refresh.png"><img src="docs/refresh.png" width="49%" alt="Fishing for jobs with source progress and fetched listings"></a>
<a href="docs/globe.png"><img src="docs/globe.png" width="49%" alt="Interactive globe showing openings by city"></a>

</details>

## Install on Windows

Install [Git](https://git-scm.com/downloads/win) and [Node.js 24](https://nodejs.org/), then run these commands in PowerShell.

```powershell
git clone https://github.com/faivern/job-angler.git
cd job-angler
npm ci
npm start
```

Open **Set up Job Angler** to add your job boards and documents.

[User guide](docs/guide.md) · [Privacy](docs/guide.md#ai-and-privacy) · [MIT license](LICENSE)
