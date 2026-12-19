import { json } from '@sveltejs/kit';
import { validateAmount } from '$lib/promptpay';
import { submitPayment } from '$lib/server/paymentSubmission';

export const POST = async ({ locals, platform, request }) => {
	const env = platform?.env as Env | undefined;
	const accountingDatabase = env?.AccountingDatabase;

	if (!locals.user || !accountingDatabase) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const body = await request.formData().catch(() => null);
	if (!body) return json({ error: 'Invalid payment' }, { status: 400 });
	const amount = Number(body.get('amount'));
	try {
		validateAmount(amount);
	} catch {
		return json({ error: 'Invalid amount' }, { status: 400 });
	}

	if (!Number.isFinite(amount) || amount <= 0 || !body.get('note') || !body.get('proof')) {
		return json({ error: 'Invalid amount' }, { status: 400 });
	}

	const imageBytes = body.get('proof') as File | null;
	if (!imageBytes || !(imageBytes instanceof File)) {
		return json({ error: 'Invalid proof' }, { status: 400 });
	}

	if (!['image/png', 'image/jpeg', 'image/webp'].includes(imageBytes.type)) {
		return json({ error: 'Invalid proof format' }, { status: 400 });
	}
	if (imageBytes.size > 10 * 1024 * 1024)
		return json({ error: 'Image must be at most 10 MB.' }, { status: 413 });
	return json(
		await submitPayment(
			env!,
			platform?.ctx,
			locals.user.email,
			amount,
			body.get('note'),
			imageBytes
		)
	);
};
