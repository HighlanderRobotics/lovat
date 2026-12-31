import { defineEnvVars } from '@sveltejs/kit/env';

// All existing integrations are optional: their handlers fail closed if unconfigured.
const optional = (value: string | undefined) => value;
export const variables = defineEnvVars({
	LOVAT_API_BASE: { schema: optional },
	LOVAT_PUBLIC_API_BASE: { schema: optional },
	LOVAT_SIGNING_KEY: { schema: optional },
	RAILWAY_SERVICE_API_URL: { schema: optional },
	RECAPTCHA_SITE_KEY: { schema: optional },
	RECAPTCHA_SECRET_KEY: { schema: optional },
	RESEND_KEY: { schema: optional },
	SLACK_SIGNING_SECRET: { schema: optional },
	SLACK_WEBHOOK: { schema: optional },
	PUBLIC_DASHBOARD_URL: { public: true, schema: optional },
	PUBLIC_LEARN_URL: { public: true, schema: optional },
	PUBLIC_WEBSITE_URL: { public: true, schema: optional }
});
