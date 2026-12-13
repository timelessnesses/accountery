import { env } from '$env/dynamic/private';
import { approveVerifiedSlip, checkAndCacheSlip } from '$lib/server/slipProcessing';
import type { Transaction } from '$lib/types/AccountingDatabaseTypes';
import type { SlipVerification } from '$lib/types/SlipVerification';
import { error, json } from '@sveltejs/kit';
import path from 'path';
import { getPromptPayTarget } from '$lib/server/promptpayQrCreator';
import { verifySlipRecipient } from '$lib/server/slipVerification';

export const POST = async ({ locals, params, platform }) => {
	if (!locals.user) {
		throw error(401, 'Unauthorized');
	}

	if (!locals.user.admin) {
		throw error(403, 'Forbidden');
	}

	const transactionId = Number(params.transaction);

	if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
		throw error(400, 'Invalid transaction id');
	}

	const accountingDatabase = platform?.env.AccountingDatabase as D1Database;
	const transaction = await accountingDatabase
		.prepare('SELECT * FROM transactions WHERE id = ?')
		.bind(transactionId)
		.first<Transaction>();

	if (!transaction) {
		throw error(404, 'Transaction not found');
	}

	// SlipOK is opt-in: without SLIPOK_ENABLED=true in the environment, skip the SlipOK
	// bank check entirely and only confirm that the transaction is the one requested.
	// The response keeps the same shape the admin UI expects for a failed verification.
	if (env.SLIPOK_ENABLED !== 'true') {
		const verification: SlipVerification = {
			configured: false,
			recipientTypeMatches: false,
			recipientValueMatches: false,
			recipientValueMasked: false,
			amountMatches: false,
			duplicateSlip: false,
			allChecksPassed: false
		};
		const transactionIdMatches = transaction.id === transactionId;
		return json({
			success: false,
			message: transactionIdMatches
				? `SlipOK verification is disabled. Transaction #${transaction.id} matches the requested ID; review the slip image and approve or reject manually.`
				: 'Verified transaction does not match the requested transaction ID.',
			verification,
			automaticallyApproved: false
		});
	}

	const recipient = await getPromptPayTarget(accountingDatabase);
	if (!recipient)
		error(409, 'Configure the receiving PromptPay QR in Admin → PromptPay before verifying slips.');

	if (!transaction.image) {
		throw error(400, 'Transaction has no slip image');
	}

	const slipKey = path.basename(transaction.image);
	const slipObject = (await platform?.env.AccountingReceipts.get(slipKey)) as R2ObjectBody;
	if (!slipObject) error(404, 'Slip image not found.');
	if (!platform?.env.CloudflareImageManipulator5000)
		error(503, 'Cloudflare Image Manipulator is not configured.');
	let result;
	try {
		result = await checkAndCacheSlip(
			accountingDatabase,
			transaction.id,
			transaction.amount,
			() => slipObject.arrayBuffer(),
			locals.user.email,
			'user',
			platform?.env.CloudflareImageManipulator5000
		);
	} catch (err) {
		error(502, `SlipOK API isn't setup correctly or unreachable: ${err}`);
	}
	const verification = await verifySlipRecipient(
		accountingDatabase,
		transaction.id,
		transaction.amount,
		result,
		recipient
	);
	const automaticallyApproved =
		verification.allChecksPassed &&
		(await approveVerifiedSlip(accountingDatabase, transaction.id, result));
	return json({ ...result, verification, automaticallyApproved });
};
