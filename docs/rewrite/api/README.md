# App API index

**Base URL:** `https://api.lovat.app/v2/app`. This index contains **131 operation contracts** for the current mobile page set and its shared infrastructure. It is a documentation contract, not a claim that routes are deployed.

Read [API conventions](conventions.md) before implementing any operation: authentication/session binding, scope, stable JSON envelopes, ETags, idempotency, errors, limits and consistency barriers apply to every resource. Resource documents contain the exact fields, policies, status codes and acceptance cases; this index avoids duplicating those definitions.

## Organization and consumers

| Resource document | Operations | Designed consumer |
| --- | ---: | --- |
| [Authentication and sessions](auth.md) | 7 | App shell and login/session entry/exit |
| [Onboarding and team registration](onboarding.md) | 10 | Name/team setup, code, claim verification and source introduction |
| [Events](events.md) | 5 | Home, schedule, rankings, alliances |
| [Team lookup](team.md) | 10 | Team Overview, Data and Matches |
| [Matches and reports](matches-and-reports.md) | 8 | Match preview/results and raw reports |
| [Scouting management](scouting.md) | 7 | Schedule, scouter roster, responses and shared shift manager |
| [Forms](forms.md) | 26 | Definitions, assignments, shifts, responses, settings |
| [Preferences and administration](settings-and-administration.md) | 23 | Settings, profile, members, keys, contact |
| [Media and export jobs](media-and-jobs.md) | 4 | Shared page dependency; export progress/download |
| [Picklists](picklists.md) | 14 | Library, weights, ranking, contribution and actions |
| [Strategy](strategy.md) | 15 | Home, saved plans, boards, notes and three analytical tools |

All operations apply the [admin/member permission matrix](../architecture/auth-and-permissions.md#roles-and-capability-policy). Members read shared Forms, Picklists and Match Strategy; shared writes require an admin. Source preferences preserve the [legacy mode/items contracts](conventions.md#source-rule-contracts), independently from authorization and resolved snapshot IDs.

Use resource operation IDs for generated clients, telemetry and test traceability. A page composes these methods through its feature repository; it does not construct URLs ad hoc. Canonical app navigation uses `/dashboard/...`, with `/auth/...` and `/onboarding/...` for account entry; navigation is separate from this API namespace. Public developer API endpoints and internal health/service routes are separate contracts.

Infrastructure operations such as session listing/revocation, authorized media resolution, export status and schedule acknowledgement do not create additional product pages. There is no Collection ingestion, generic database-sync, MDEF or Analysis Studio router in this phase.

## Authentication and sessions

| Operation | Method | Path |
| --- | --- | --- |
| [auth.createChallenge](auth.md#authcreatechallenge) | POST | `/v2/app/auth/challenges` |
| [auth.registerSession](auth.md#authregistersession) | POST | `/v2/app/auth/sessions` |
| [auth.getBootstrap](auth.md#authgetbootstrap) | GET | `/v2/app/auth/bootstrap` |
| [auth.listSessions](auth.md#authlistsessions) | GET | `/v2/app/auth/sessions` |
| [auth.revokeSession](auth.md#authrevokesession) | DELETE | `/v2/app/auth/sessions/{sessionId}` |
| [auth.revokeOtherSessions](auth.md#authrevokeothersessions) | POST | `/v2/app/auth/sessions/revoke-others` |
| [auth.logout](auth.md#authlogout) | POST | `/v2/app/auth/logout` |

## Onboarding and team registration

| Operation | Method | Path |
| --- | --- | --- |
| [onboarding.teams.search](onboarding.md#onboardingteamssearch) | GET | `/v2/app/onboarding/teams` |
| [onboarding.join](onboarding.md#onboardingjoin) | POST | `/v2/app/onboarding/join` |
| [onboarding.requestCode](onboarding.md#onboardingrequestcode) | POST | `/v2/app/onboarding/code-requests` |
| [onboarding.skipTeam](onboarding.md#onboardingskipteam) | POST | `/v2/app/onboarding/skip-team` |
| [onboarding.claims.create](onboarding.md#onboardingclaimscreate) | POST | `/v2/app/onboarding/claims` |
| [onboarding.claims.get](onboarding.md#onboardingclaimsget) | GET | `/v2/app/onboarding/claims/{claimId}` |
| [onboarding.claims.resend](onboarding.md#onboardingclaimsresend) | POST | `/v2/app/onboarding/claims/{claimId}/resend` |
| [onboarding.claims.verify](onboarding.md#onboardingclaimsverify) | POST | `/v2/app/onboarding/claims/{claimId}/verify` |
| [onboarding.claims.cancel](onboarding.md#onboardingclaimscancel) | DELETE | `/v2/app/onboarding/claims/{claimId}` |
| [onboarding.complete](onboarding.md#onboardingcomplete) | POST | `/v2/app/onboarding/complete` |

## Events

| Operation | Method | Path |
| --- | --- | --- |
| [events.home](events.md#eventshome) | GET | `/v2/app/events/{eventId}/home` |
| [events.teams](events.md#eventsteams) | GET | `/v2/app/events/{eventId}/teams` |
| [events.matches](events.md#eventsmatches) | GET | `/v2/app/events/{eventId}/matches` |
| [events.rankings](events.md#eventsrankings) | GET | `/v2/app/events/{eventId}/rankings` |
| [events.alliances](events.md#eventsalliances) | GET | `/v2/app/events/{eventId}/alliances` |

## Team lookup

| Operation | Method | Path |
| --- | --- | --- |
| [team.overview](team.md#teamoverview) | GET | `/v2/app/team/{teamId}/overview` |
| [team.metrics](team.md#teammetrics) | GET | `/v2/app/team/{teamId}/metrics` |
| [team.metric.detail](team.md#teammetricdetail) | GET | `/v2/app/team/{teamId}/metrics/{metricId}` |
| [team.breakdowns](team.md#teambreakdowns) | GET | `/v2/app/team/{teamId}/breakdowns` |
| [team.breakdown.detail](team.md#teambreakdowndetail) | GET | `/v2/app/team/{teamId}/breakdowns/{metricId}` |
| [team.notes](team.md#teamnotes) | GET | `/v2/app/team/{teamId}/notes` |
| [team.forms](team.md#teamforms) | GET | `/v2/app/team/{teamId}/forms` |
| [team.matches](team.md#teammatches) | GET | `/v2/app/team/{teamId}/matches` |
| [team.favorite.get](team.md#teamfavoriteget) | GET | `/v2/app/team/{teamId}/favorite` |
| [team.favorite.set](team.md#teamfavoriteset) | PUT | `/v2/app/team/{teamId}/favorite` |

## Matches and reports

| Operation | Method | Path |
| --- | --- | --- |
| [matches.detail](matches-and-reports.md#matchesdetail) | GET | `/v2/app/matches/{matchId}` |
| [matches.reports](matches-and-reports.md#matchesreports) | GET | `/v2/app/matches/{matchId}/reports` |
| [reports.detail](matches-and-reports.md#reportsdetail) | GET | `/v2/app/reports/{reportId}` |
| [reports.timeline](matches-and-reports.md#reportstimeline) | GET | `/v2/app/reports/{reportId}/timeline` |
| [reports.flag.get](matches-and-reports.md#reportsflagget) | GET | `/v2/app/reports/{reportId}/flag` |
| [reports.flag.set](matches-and-reports.md#reportsflagset) | PUT | `/v2/app/reports/{reportId}/flag` |
| [reports.notes.get](matches-and-reports.md#reportsnotesget) | GET | `/v2/app/reports/{reportId}/notes` |
| [reports.notes.update](matches-and-reports.md#reportsnotesupdate) | PATCH | `/v2/app/reports/{reportId}/notes` |

## Scouting management

| Operation | Method | Path |
| --- | --- | --- |
| [scouting.coverage](scouting.md#scoutingcoverage) | GET | `/v2/app/scouting/{eventId}/coverage` |
| [scouting.scouters](scouting.md#scoutingscouters) | GET | `/v2/app/scouting/{eventId}/scouters` |
| [scouting.responses](scouting.md#scoutingresponses) | GET | `/v2/app/scouting/{eventId}/responses` |
| [scouting.assignees](scouting.md#scoutingassignees) | GET | `/v2/app/scouting/{eventId}/assignees` |
| [scouting.alliance.get](scouting.md#scoutingallianceget) | GET | `/v2/app/scouting/{eventId}/alliance` |
| [scouting.alliance.update](scouting.md#scoutingallianceupdate) | POST | `/v2/app/scouting/{eventId}/alliance` |
| [scouting.shifts.get](scouting.md#scoutingshiftsget) | GET | `/v2/app/scouting/{eventId}/shifts` |
| [scouting.shifts.preview](scouting.md#scoutingshiftspreview) | POST | `/v2/app/scouting/{eventId}/shifts/preview` |
| [scouting.shifts.replace](scouting.md#scoutingshiftsreplace) | PUT | `/v2/app/scouting/{eventId}/shifts` |

## Forms

| Operation | Method | Path |
| --- | --- | --- |
| [forms.list](forms.md#formslist) | GET | `/v2/app/forms` |
| [forms.create](forms.md#formscreate) | POST | `/v2/app/forms` |
| [forms.get](forms.md#formsget) | GET | `/v2/app/forms/{formId}` |
| [forms.update](forms.md#formsupdate) | PATCH | `/v2/app/forms/{formId}` |
| [forms.delete](forms.md#formsdelete) | DELETE | `/v2/app/forms/{formId}` |
| [forms.duplicate](forms.md#formsduplicate) | POST | `/v2/app/forms/{formId}/duplicate` |
| [forms.versions.list](forms.md#formsversionslist) | GET | `/v2/app/forms/{formId}/versions` |
| [forms.versions.get](forms.md#formsversionsget) | GET | `/v2/app/forms/{formId}/versions/{versionId}` |
| [forms.versions.create](forms.md#formsversionscreate) | POST | `/v2/app/forms/{formId}/versions` |
| [forms.questions.list](forms.md#formsquestionslist) | GET | `/v2/app/forms/{formId}/questions` |
| [forms.templates.list](forms.md#formstemplateslist) | GET | `/v2/app/forms/templates` |
| [forms.templates.get](forms.md#formstemplatesget) | GET | `/v2/app/forms/templates/{templateId}` |
| [forms.templates.publish](forms.md#formstemplatespublish) | POST | `/v2/app/forms/{formId}/template` |
| [forms.assignees.list](forms.md#formsassigneeslist) | GET | `/v2/app/forms/{formId}/assignees` |
| [forms.coverage.get](forms.md#formscoverageget) | GET | `/v2/app/forms/{formId}/coverage` |
| [forms.assignments.get](forms.md#formsassignmentsget) | GET | `/v2/app/forms/{formId}/assignments` |
| [forms.assignments.replace](forms.md#formsassignmentsreplace) | PUT | `/v2/app/forms/{formId}/assignments` |
| [forms.assignments.preview](forms.md#formsassignmentspreview) | POST | `/v2/app/forms/{formId}/assignments/preview` |
| [forms.shifts.list](forms.md#formsshiftslist) | GET | `/v2/app/forms/{formId}/shifts` |
| [forms.shifts.replace](forms.md#formsshiftsreplace) | PUT | `/v2/app/forms/{formId}/shifts` |
| [forms.responses.list](forms.md#formsresponseslist) | GET | `/v2/app/forms/{formId}/responses` |
| [forms.responses.get](forms.md#formsresponsesget) | GET | `/v2/app/forms/{formId}/responses/{responseId}` |
| [forms.responses.correct](forms.md#formsresponsescorrect) | PATCH | `/v2/app/forms/{formId}/responses/{responseId}` |
| [forms.responses.void](forms.md#formsresponsesvoid) | POST | `/v2/app/forms/{formId}/responses/{responseId}/void` |
| [forms.responses.history](forms.md#formsresponseshistory) | GET | `/v2/app/forms/{formId}/responses/{responseId}/history` |
| [forms.exports.create](forms.md#formsexportscreate) | POST | `/v2/app/forms/{formId}/exports` |

## Preferences and administration

| Operation | Method | Path |
| --- | --- | --- |
| [preferences.get](settings-and-administration.md#preferencesget) | GET | `/v2/app/preferences` |
| [preferences.options](settings-and-administration.md#preferencesoptions) | GET | `/v2/app/preferences/options` |
| [preferences.update](settings-and-administration.md#preferencesupdate) | PATCH | `/v2/app/preferences` |
| [profile.get](settings-and-administration.md#profileget) | GET | `/v2/app/me` |
| [profile.update](settings-and-administration.md#profileupdate) | PATCH | `/v2/app/me` |
| [profile.delete](settings-and-administration.md#profiledelete) | DELETE | `/v2/app/me` |
| [workspace.get](settings-and-administration.md#workspaceget) | GET | `/v2/app/workspace` |
| [workspace.requestEmailChange](settings-and-administration.md#workspacerequestemailchange) | POST | `/v2/app/workspace/email-changes` |
| [workspace.emailChangeStatus](settings-and-administration.md#workspaceemailchangestatus) | GET | `/v2/app/workspace/email-changes/{changeId}` |
| [workspace.resendEmailChange](settings-and-administration.md#workspaceresendemailchange) | POST | `/v2/app/workspace/email-changes/{changeId}/resend` |
| [workspace.cancelEmailChange](settings-and-administration.md#workspacecancelemailchange) | DELETE | `/v2/app/workspace/email-changes/{changeId}` |
| [workspace.verifyEmailChange](settings-and-administration.md#workspaceverifyemailchange) | POST | `/v2/app/workspace/email-changes/{changeId}/verify` |
| [members.list](settings-and-administration.md#memberslist) | GET | `/v2/app/members` |
| [members.get](settings-and-administration.md#membersget) | GET | `/v2/app/members/{membershipId}` |
| [members.update](settings-and-administration.md#membersupdate) | PATCH | `/v2/app/members/{membershipId}` |
| [members.promote](settings-and-administration.md#memberspromote) | POST | `/v2/app/members/promotions` |
| [members.remove](settings-and-administration.md#membersremove) | DELETE | `/v2/app/members/{membershipId}` |
| [apiKeys.list](settings-and-administration.md#apikeyslist) | GET | `/v2/app/api-keys` |
| [apiKeys.get](settings-and-administration.md#apikeysget) | GET | `/v2/app/api-keys/{keyId}` |
| [apiKeys.create](settings-and-administration.md#apikeyscreate) | POST | `/v2/app/api-keys` |
| [apiKeys.rename](settings-and-administration.md#apikeysrename) | PATCH | `/v2/app/api-keys/{keyId}` |
| [apiKeys.revokeMany](settings-and-administration.md#apikeysrevokemany) | POST | `/v2/app/api-keys/revocations` |
| [contact.create](settings-and-administration.md#contactcreate) | POST | `/v2/app/contact` |

## Media and export jobs

| Operation | Method | Path |
| --- | --- | --- |
| [media.get](media-and-jobs.md#mediaget) | GET | `/v2/app/media/{mediaId}` |
| [exports.create](media-and-jobs.md#exportscreate) | POST | `/v2/app/exports` |
| [exports.get](media-and-jobs.md#exportsget) | GET | `/v2/app/exports/{exportId}` |
| [exports.download](media-and-jobs.md#exportsdownload) | GET | `/v2/app/exports/{exportId}/download` |

## Picklists

| Operation | Method | Path |
| --- | --- | --- |
| [picklists.catalog](picklists.md#picklistscatalog) | GET | `/v2/app/picklists/catalog` |
| [picklists.list](picklists.md#picklistslist) | GET | `/v2/app/picklists` |
| [picklists.create](picklists.md#picklistscreate) | POST | `/v2/app/picklists` |
| [picklists.get](picklists.md#picklistsget) | GET | `/v2/app/picklists/{picklistId}` |
| [picklists.ranking](picklists.md#picklistsranking) | GET | `/v2/app/picklists/{picklistId}/ranking` |
| [picklists.team](picklists.md#pickliststeam) | GET | `/v2/app/picklists/{picklistId}/team/{teamId}` |
| [picklists.preview](picklists.md#picklistspreview) | POST | `/v2/app/picklists/preview` |
| [picklists.update](picklists.md#picklistsupdate) | PATCH | `/v2/app/picklists/{picklistId}` |
| [picklists.setMode](picklists.md#picklistssetmode) | PUT | `/v2/app/picklists/{picklistId}/mode` |
| [picklists.reorder](picklists.md#picklistsreorder) | PUT | `/v2/app/picklists/{picklistId}/order` |
| [picklists.share](picklists.md#picklistsshare) | PUT | `/v2/app/picklists/{picklistId}/sharing` |
| [picklists.duplicate](picklists.md#picklistsduplicate) | POST | `/v2/app/picklists/{picklistId}/duplicates` |
| [picklists.export](picklists.md#picklistsexport) | POST | `/v2/app/picklists/{picklistId}/exports` |
| [picklists.delete](picklists.md#picklistsdelete) | DELETE | `/v2/app/picklists/{picklistId}` |

## Strategy

| Operation | Method | Path |
| --- | --- | --- |
| [strategy.home](strategy.md#strategyhome) | GET | `/v2/app/strategy/home` |
| [strategy.createPlan](strategy.md#strategycreateplan) | POST | `/v2/app/strategy/plans` |
| [strategy.getPlan](strategy.md#strategygetplan) | GET | `/v2/app/strategy/plans/{planId}` |
| [strategy.boards](strategy.md#strategyboards) | GET | `/v2/app/strategy/plans/{planId}/boards` |
| [strategy.getBoard](strategy.md#strategygetboard) | GET | `/v2/app/strategy/boards/{boardId}` |
| [strategy.saveBoard](strategy.md#strategysaveboard) | PUT | `/v2/app/strategy/boards/{boardId}` |
| [strategy.createQuickBoard](strategy.md#strategycreatequickboard) | POST | `/v2/app/strategy/quick-boards` |
| [strategy.notes](strategy.md#strategynotes) | GET | `/v2/app/strategy/plans/{planId}/notes` |
| [strategy.getNote](strategy.md#strategygetnote) | GET | `/v2/app/strategy/plans/{planId}/notes/{teamId}` |
| [strategy.saveNote](strategy.md#strategysavenote) | PUT | `/v2/app/strategy/plans/{planId}/notes/{teamId}` |
| [strategy.acknowledgeSchedule](strategy.md#strategyacknowledgeschedule) | POST | `/v2/app/strategy/plans/{planId}/schedule-acknowledgements` |
| [strategy.plans.list](strategy.md#strategyplanslist) | GET | `/v2/app/strategy/plans` |
| [strategy.tools.predictMatch](strategy.md#strategytoolspredictmatch) | GET | `/v2/app/strategy/tools/match-prediction` |
| [strategy.tools.allianceView](strategy.md#strategytoolsallianceview) | GET | `/v2/app/strategy/tools/alliance-view` |
| [strategy.tools.predictedRankings](strategy.md#strategytoolspredictedrankings) | GET | `/v2/app/strategy/tools/predicted-rankings` |

## Contract completion and change rules

Every operation must have an OpenAPI operationId matching this index, runtime request/response validation, a generated client method and an entry in the implementation verification manifest. Generated OpenAPI is an implementation deliverable; these Markdown contracts are the draft authority until that schema exists. Do not silently change a field shape in a page implementation.

A contract change updates the resource schema, affected page references, fixtures, generated client and verification matrix in the same change. Preserve `/v2/app` compatibility for released clients, use additive optional fields where safe, and document an explicit migration for changed semantics. Rebuild this index from operation headings after adding/removing routes; names and method/path pairs must remain unique.
