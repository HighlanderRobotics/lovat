// Public contracts and resource helpers; only named API modules can use the transports.
export type { Team, Event, Person, Profile, Ranking, Scout, Slot, Match, Resource } from './api/types';
export { ApiError } from './request-error';
export { schedule } from './api/competition';
export { workspacePage, workspace, saveWorkspaceResource } from './api/workspace';
