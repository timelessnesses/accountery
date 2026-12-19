import * as Sentry from '@sentry/sveltekit';

Sentry.init({
	dsn: 'https://2037a96608a3173376dbf3b8df7aa08d@o1362606.ingest.us.sentry.io/4512627240271872',

	integrations: [
		Sentry.extraErrorDataIntegration()
	],

	tracesSampleRate: 1.0
});

export const handleError = Sentry.handleErrorWithSentry();