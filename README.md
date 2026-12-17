# <img src="public/job-angler.png" width="36" alt=""> Job Angler

Job Angler brings job boards together in one Windows app. It groups duplicate listings and alerts you when new jobs match your search.

<a href="docs/feed-dark.png"><img src="docs/feed-dark.png" width="49%" alt="Dark job feed with filters, color-coded experience badges, and a selected listing"></a>
<a href="docs/feed-light.png"><img src="docs/feed-light.png" width="49%" alt="Light job feed with the same filters and selected listing"></a>

Filter by experience, location, or field. Explore the map, bookmark jobs, and track applications. The job feed is paginated, with locally cached logos for supported employers.

<details>
<summary>More screenshots</summary>

<a href="docs/applications.png"><img src="docs/applications.png" width="49%" alt="Application tracker with preparing, applied, and interview stages"></a>
<a href="docs/map.png"><img src="docs/map.png" width="49%" alt="Map showing sample job locations across Sweden"></a>
<a href="docs/sources.png"><img src="docs/sources.png" width="49%" alt="Connected source dashboard showing refresh status"></a>

</details>

All screenshots use fictional listings and application data.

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
