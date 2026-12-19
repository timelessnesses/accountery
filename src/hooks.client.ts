import * as Sentry from '@sentry/sveltekit';

const forceReplay = new URLSearchParams(location.search).get('force-replay') === 'true';

Sentry.init({
	dsn: 'https://2037a96608a3173376dbf3b8df7aa08d@o1362606.ingest.us.sentry.io/4512627240271872',

	integrations: [
		Sentry.browserTracingIntegration(),
		Sentry.replayIntegration({
			maskAllInputs: true,
			blockAllMedia: true,
			maskAllText: true
		}),
		Sentry.httpClientIntegration(),
		Sentry.reportingObserverIntegration(),
		Sentry.extraErrorDataIntegration(),
		Sentry.contextLinesIntegration()
	],

	tracesSampleRate: 1.0,
	replaysSessionSampleRate: forceReplay ? 1.0 : 0.1,
	replaysOnErrorSampleRate: 1.0
});

export const handleError = Sentry.handleErrorWithSentry();

const token = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith('session='))
    ?.split('=')[1];

if (token) {
    const payload = JSON.parse(
        atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    );

    Sentry.setUser({
		role: payload.role,
		email: payload.email,
		name: payload.name
	});
}