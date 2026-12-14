# <img src="public/job-angler.png" width="36" alt=""> Job Angler

Job Angler brings listings from multiple job boards into one Windows app. It groups duplicate ads and alerts you when new jobs match your search.

<a href="docs/feed-dark.png"><img src="docs/feed-dark.png" width="49%" alt="Job feed with a selected role and links to the boards that posted it"></a>
<a href="docs/map.png"><img src="docs/map.png" width="49%" alt="Map showing where jobs are concentrated across Sweden"></a>

Filter by experience or location, explore openings on the map, and track where you’ve applied. You can also use AI to tailor your résumé and cover letter for each role.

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
