import { error } from '@sveltejs/kit';
import { parseDateInput, unixTimestampToDate } from '$lib/date';
import { positiveId } from '$lib/logTargets';
import type { Transaction } from '$lib/types/AccountingDatabaseTypes';
import type { PageServerLoad } from './$types';

const pageSize = 25;
const bangkokOffset = 7 * 60 * 60;

export const load: PageServerLoad = async ({ platform, url }) => {
	const accountingDatabase = platform!.env.AccountingDatabase;
	const date = url.searchParams.get('date') ?? '';
	if (date && parseDateInput(date) === null) error(400, 'Invalid transaction date');
	const search = (url.searchParams.get('search') ?? '').trim();
	const requestedOffset = Number(url.searchParams.get('offset') || '0');
	const highlightedId = positiveId(url.searchParams.get('highlightTransactionId'));
	if (!Number.isSafeInteger(requestedOffset) || requestedOffset < 0) error(400, 'Invalid page');

	const clauses: string[] = [];
	const params: (string | number)[] = [];
	if (date) {
		const parsed = parseDateInput(date)!;
		clauses.push('date >= ?', 'date < ?');
		params.push(parsed - bangkokOffset, parsed - bangkokOffset + 86400);
	}
	if (search) {
		clauses.push(
			'(email LIKE ? OR description LIKE ? OR type LIKE ? OR approved LIKE ? OR processor LIKE ? OR reject_reason LIKE ? OR void_reason LIKE ?)'
		);
		params.push(
			`%${search}%`,
			`%${search}%`,
			`%${search}%`,
			`%${search}%`,
			`%${search}%`,
			`%${search}%`,
			`%${search}%`
		);
	}
	const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

	const allTransactionsCount =
		(
			await accountingDatabase
				.prepare('SELECT COUNT(*) AS count FROM transactions')
				.first<{ count: number }>()
		)?.count ?? 0;
	const count = await accountingDatabase
		.prepare(`SELECT COUNT(*) AS count FROM transactions ${where}`)
		.bind(...params)
		.first<{ count: number }>();
	const totalTransactionsCount = count?.count ?? 0;
	console.log(totalTransactionsCount, allTransactionsCount, where, params);
	const totalPages = Math.max(1, Math.ceil(totalTransactionsCount / pageSize));
	let offset = Math.min(requestedOffset, totalPages - 1);
	let highlightedTransactionFound = false;
	if (highlightedId !== null) {
		const target = await accountingDatabase
			.prepare(
				`SELECT date FROM transactions WHERE id = ? ${clauses.length ? `AND ${clauses.join(' AND ')}` : ''}`
			)
			.bind(highlightedId, ...params)
			.first<{ date: number }>();
		if (target) {
			highlightedTransactionFound = true;
			const before = await accountingDatabase
				.prepare(
					`SELECT COUNT(*) AS count FROM transactions ${where ? `${where} AND` : 'WHERE'} (date > ? OR (date = ? AND id > ?))`
				)
				.bind(...params, target.date, target.date, highlightedId)
				.first<{ count: number }>();
			offset = Math.floor((before?.count ?? 0) / pageSize);
		}
	}
	const transactions = (
		await accountingDatabase
			.prepare(`SELECT * FROM transactions ${where} ORDER BY date DESC, id DESC LIMIT ? OFFSET ?`)
			.bind(...params, pageSize, offset * pageSize)
			.all<Transaction>()
	).results.map((transaction) => ({
		...transaction,
		date: unixTimestampToDate(transaction.date)
	})) as Transaction[];

	return {
		transactions,
		highlightedId,
		highlightedTransactionFound,
		totalTransactionsCount,
		allTransactionsCount,
		totalPages,
		pageSize,
		offset,
		filters: { date, search }
	};
};
