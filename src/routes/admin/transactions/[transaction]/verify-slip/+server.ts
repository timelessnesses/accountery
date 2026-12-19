import { env } from '$env/dynamic/private';
import { approveVerifiedSlip, checkAndCacheSlip } from '$lib/server/slipProcessing';
import type { Transaction } from '$lib/types/AccountingDatabaseTypes';
import type { SlipVerification } from '$lib/types/SlipVerification';
import { error, json } from '@sveltejs/kit';
import path from 'path';
import { getPromptPayTarget } from '$lib/server/promptpayQrCreator';
import { verifySlipRecipient } from '$lib/server/slipVerification';
import { qrImageToData } from '$lib/slipOKAPI.js';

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
		const transactionId = await qrImageToData(
			await slipObject.arrayBuffer(),
			platform?.env.CloudflareImageManipulator5000
		);
		if (transactionId) {
			const matches = await accountingDatabase
				.prepare('SELECT transaction_id FROM slip_image_ref_id WHERE slip_serial_number = ?')
				.bind(transactionId.data)
				.first<{ transaction_id: number }>();
			if (!matches) {
				await accountingDatabase
					.prepare(
						'INSERT INTO slip_image_ref_id (slip_serial_number, transaction_id) VALUES (?, ?)'
					)
					.bind(transactionId.data, transaction.id)
					.run();
			}
			return json({
				success: false,
				message:
					matches && matches.transaction_id !== transaction.id
						? `SlipOK verification is disabled. Transaction #${transaction.id} matches the requested ID; review the slip image and approve or reject manually.\nRequested transaction ID: ${transaction.id}, SlipOK QR code transaction ID: ${matches.transaction_id}, Slip Scanned Serial Number: ${transactionId.data}, Slip Detected in db: ${matches.transaction_id}`
						: 'Verified transaction does not match the requested transaction ID.',
				verification,
				automaticallyApproved: false
			});
		}
		return json({
			success: false,
			message:
				"SlipOK verification is disabled and can't fallback to QR code verification. Review the slip image and approve or reject manually.",
			verification,
			automaticallyApproved: false
		});
	}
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
