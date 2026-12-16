export type RegistrationStatus = 'NOT_STARTED' | 'PENDING' | 'PENDING_EMAIL_VERIFICATION' | 'PENDING_WEBSITE' |
  'PENDING_TEAM_VERIFICATION' | 'REGISTERED_OFF_TEAM' | 'REGISTERED_ON_TEAM';

export type SetupPhase = 'name' | 'team' | 'register' | 'email' | 'verify-email' | 'website' |
  'verify-team' | 'team-code' | 'pending' | 'data' | 'ready';

export function registrationPhase(status: RegistrationStatus, choseTeam: boolean): SetupPhase {
  switch (status) {
    case 'NOT_STARTED': return 'register';
    case 'PENDING': return 'pending';
    case 'PENDING_EMAIL_VERIFICATION': return 'verify-email';
    case 'PENDING_WEBSITE': return 'website';
    case 'PENDING_TEAM_VERIFICATION': return 'verify-team';
    case 'REGISTERED_OFF_TEAM': return 'team-code';
    case 'REGISTERED_ON_TEAM': return choseTeam ? 'data' : 'ready';
    default: throw new Error('Team registration is unavailable.');
  }
}
