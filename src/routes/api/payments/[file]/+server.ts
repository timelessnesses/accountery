import { auditLogStatement } from '$lib/server/auditLog.js';
import type { Transaction } from '$lib/types/AccountingDatabaseTypes';
import { AwsClient } from 'aws4fetch';

export const GET = async ({ params, platform, locals, url }) => {
	const requiresThumb = Boolean(url.searchParams.get("thumb"));
	const target_user_slip = await platform?.env.AccountingDatabase.prepare(
		`
		SELECT * FROM transactions WHERE image = ? AND (? = 1 OR email = ?) LIMIT 1
	`
	)
		.bind(`/api/payments/${params.file}`, locals.user?.admin ? 1 : 0, locals.user?.email)
		.first<Transaction | null>();
	if (!target_user_slip) {
		return new Response('Not Found', { status: 404 });
	}
	if (locals.user?.admin !== true && target_user_slip.email !== locals.user?.email) {
		return new Response('Unauthorized', { status: 401 });
	}
	/* platform?.env.AccountingDatabase.prepare(
			'INSERT INTO logs (email, action, timestamp) VALUES (?, ?, ?)'
		)
			.bind(
				locals.user?.email,
				`User ${locals.user?.email} requested payment slip image with key: ${params.file} And is the file exist: ${(file !== null)}`,
				Math.floor(Date.now() / 1000)
			)
			.run() */
	auditLogStatement(
		platform?.env.AccountingDatabase,
		{
			email: locals.user?.email ?? 'unknown',
			action: `User ${locals.user?.email} requested payment slip image with key: ${params.file} And is the file exist: ${(target_user_slip !== null)}`,
			targets: [{ type: 'transaction', id: target_user_slip.id }],
			actorType: 'user'
		},
		platform?.ctx
	);

	if (requiresThumb) {
		const thumbExists = await platform?.env.AccountingReceipts.head(`${params.file}-thumb`);
		if (!thumbExists) { 
			const originalFile = await platform?.env.AccountingReceipts.get(params.file);
			if (!originalFile) {
				return new Response('Not Found', { status: 404 });
			}
			const resized = await platform?.env.CloudflareImageManipulator5000.input(originalFile.body)
				.transform({ width: 50 })
				.output({
					format: 'image/webp',
					quality: 80
				});
			if (!resized) {
				return new Response('Failed to resize image', { status: 500 });
			}
			const image = await new Response(await resized.image()).arrayBuffer();
			await platform?.env.AccountingReceipts.put(`${params.file}-thumb`, image, {
				httpMetadata: {
					contentType: "image/webp"
				}
			});
		}
	}

	if (platform?.env.CLOUDFLARE_R2_ACCESS_KEY && platform?.env.CLOUDFLARE_R2_SECRET_KEY && platform?.env.CLOUDFLARE_R2_BUCKET_NAME) { 
		const client = new AwsClient({
			accessKeyId: platform?.env.CLOUDFLARE_R2_ACCESS_KEY,
			secretAccessKey: platform?.env.CLOUDFLARE_R2_SECRET_KEY,
			region: "auto"
		});

		const R2_URL = `https://${platform?.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com/`;
		if (requiresThumb) {
			const thumb = (await client.sign(new URL(`/${platform.env.CLOUDFLARE_R2_BUCKET_NAME}/${params.file}-thumb?X-Amz-Expires=30`, R2_URL), { aws: { signQuery: true } })).url;
			return new Response(null, {
				status: 302,
				headers: {
					'Location': thumb,
					'Cache-Control': 'private, no-cache, no-store, must-revalidate',
					'Referrer-Policy': 'no-referrer'
				}
			});
		}
		const getUrl = (await client.sign(new URL(`/${platform.env.CLOUDFLARE_R2_BUCKET_NAME}/${params.file}?X-Amz-Expires=30`, R2_URL), { aws: { signQuery: true } })).url;
		return new Response(null, {
			status: 302,
			headers: {
				'Location': getUrl,
				'Cache-Control': 'private, no-cache, no-store, must-revalidate',
				'Referrer-Policy': 'no-referrer'
			}
		});
	}
	const file = requiresThumb ? await platform?.env.AccountingReceipts.get(`${params.file}-thumb`) : await platform?.env.AccountingReceipts.get(params.file);
	return new Response(file?.body, {
		status: file ? 200 : 404,
		headers: {
			'Content-Type': file?.httpMetadata ? file.httpMetadata.contentType ?? 'application/octet-stream' : 'application/octet-stream',
			'Cache-Control': 'private, no-cache, no-store, must-revalidate',
			'Referrer-Policy': 'no-referrer'
		}
	});
};
