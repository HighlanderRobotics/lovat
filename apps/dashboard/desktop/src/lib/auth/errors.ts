/** Only an explicit sign-in action may open the provider's login UI. */
export class SignInRequiredError extends Error {
	constructor() {
		super('Your session has expired. Sign in to continue.');
		this.name = 'SignInRequiredError';
	}
}
export interface LoginOptions {
	screenHint?: 'signup';
}
