import type {OperationInput, OperationOutput} from "@lovat/contracts";
import { request } from './client';
import { apiOrigin } from '../api-origin';
export { setTeamContext, observeTeamContext } from './client';
import type { Person, Profile } from './types';
import { requestApp } from './session-client';
import { workspacePath } from '../app-api-contract';
import type { SourceRules } from '../../features/settings/source-rules';

const manager = '/v1/manager/';
const user = (id: string) => manager + 'users/' + encodeURIComponent(id);
const keyPath = manager + 'apikey';
const sourcePath = manager + 'settings/sources';
export type ApiKey = { uuid: string; name: string; createdAt?: string };

export function googleLinkUrl() {
  const url = new URL('/v1/account-link/google', apiOrigin);
  if (url.protocol !== 'https:') throw new Error('Account linking requires HTTPS.');
  return url.href;
}
export const getProfile = () => request<Profile | null>(manager + 'profile');
export const switchTeam = (teamNumber: number) => request<{ teamNumber: number; revision: number }>(manager + 'team-switch', { method: 'POST', body: { teamNumber } });
export const requireProfile = () => request<Profile>(manager + 'profile');
export const deleteAccount = () => request(manager + 'user', { method: 'DELETE' });
export const teamEmail = (signal: AbortSignal) => request<string | null>(manager + 'settings/teamemail', { signal });
export const members = (signal: AbortSignal) => request<Person[]>(manager + 'users', { signal });
export const analysts = (signal: AbortSignal) => request<Person[]>(manager + 'analysts', { signal });
export const registration = <T = { status: string }>(number: number | string, signal?: AbortSignal) =>
  request<T>(manager + 'registeredteams/' + number + '/registrationstatus', { signal });
export const resendVerification = () => request(manager + 'onboarding/resendverificationemail', { method: 'POST' });
export const setTeamEmail = (email: string) => request(manager + 'settings/teamemail', { method: 'PUT', body: { email } });
export const setUsername = (username: string) => request(manager + 'onboarding/username', { method: 'POST', body: { username } });
export const skipTeam = () => request(manager + 'noteam', { method: 'POST' });
export const registerTeam = (number: number, email: string) =>
  request(manager + 'onboarding/team', { method: 'POST', body: { number, email } });
export const setTeamWebsite = (website: string) =>
  request(manager + 'onboarding/teamwebsite', { method: 'POST', body: { website } });
export const joinTeam = (team: number, code: string) =>
  request(manager + 'onboarding/teamcode', { method: 'POST', body: { team, code } });
export const emailTeamCode = (team: number) =>
  request<{ email: string }>(manager + 'emailTeamCode?teamNumber=' + team, { method: 'POST' });
export const promote = (user: string) => request(manager + 'upgradeuser', { method: 'POST', body: { user } });
export const renameMember = (id: string, username: string) => request(user(id), { method: 'PUT', body: { username } });
export const removeMember = (id: string) => request(user(id), { method: 'DELETE' });
export const listKeys = <T = ApiKey>(signal: AbortSignal) => request<T[] | { apiKeys: T[] }>(keyPath, { signal });
export const createKey = (name: string) => request<{ apiKey: string }>(
  keyPath + '?' + new URLSearchParams({ name }), { method: 'POST' });
export const renameKey = (uuid: string, name: string) => request(
  keyPath + '?' + new URLSearchParams({ uuid, name }), { method: 'PATCH' });
export const deleteKey = (uuid: string) => request(keyPath + '?' + new URLSearchParams({ uuid }), { method: 'DELETE' });
export const loadSourceRules = (signal?: AbortSignal) => request<SourceRules>(sourcePath, { signal });
export const saveSourceRules = (body: SourceRules) => request(sourcePath, { method: 'PUT', body });
export const workspaceSummary = (profileId: string, event: string | undefined, signal: AbortSignal) =>
  requestApp<OperationOutput<"workspace.get">>(
    workspacePath(event), profileId, { signal });
export const sendContact = (profileId: string, body: OperationInput<"contact.create">, key: string) =>
  requestApp<OperationOutput<"contact.create">>('/contact', profileId, { method: 'POST', body, key });
