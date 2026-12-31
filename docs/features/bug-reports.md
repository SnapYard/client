# Bug reports

**Bug reports** (`src/game/reporting.ts`, `src/ui/report.ts`, `relay/reports.ts`): Report a bug in the menu sends what somebody writes, with the build, the place, the browser, recent errors and a picture taken as the menu opened.
The relay keeps reports as files when `REPORTS` names a folder, for example `REPORTS=test-results/reports npm run relay`.
The build is the number of commits, set in `vite.config.ts` and shown while playing.
