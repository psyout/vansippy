import { createHash } from 'node:crypto';
import MenuListingAudit from '../../models/menuListingAudit.model.js';
import { sendListingAlert } from './sendAlert.js';
import { normalizeName } from './compareMenus.js';

const ISSUE_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['issues'],
	properties: {
		issues: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['type', 'listing_value', 'source_value', 'source_evidence', 'confidence'],
				properties: {
					type: {
						type: 'string',
						enum: ['hours_mismatch', 'price_mismatch', 'item_missing_from_listing', 'item_missing_from_source'],
					},
					listing_value: { type: 'string' },
					source_value: { type: 'string' },
					source_evidence: { type: 'string' },
					confidence: { type: 'number', minimum: 0, maximum: 1 },
				},
			},
		},
	},
};

const plainMap = (value) => value instanceof Map ? Object.fromEntries(value) : (value || {});

export const listingForAudit = (location) => ({
	name: location.name,
	address: location.address,
	happyHourTimes: plainMap(location.hours),
	food: plainMap(location.food),
	drinks: plainMap(location.drinks),
});

export const hashListing = (listing) => createHash('sha256').update(JSON.stringify(listing)).digest('hex');

const outputText = (payload) => {
	for (const item of payload.output || []) {
		for (const content of item.content || []) {
			if (content.type === 'output_text' && content.text) return content.text;
		}
	}
	throw new Error('OpenAI returned no listing audit output');
};

export const compareListingToSource = async ({ listing, snapshot }) => {
	if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not configured');
	const model = process.env.OPENAI_MENU_MODEL || 'gpt-6-luna';
	const source = {
		url: snapshot.sourceUrl,
		happyHourTimes: snapshot.happyHourHours || '',
		items: snapshot.items.map((item) => ({
			kind: item.kind,
			name: item.name,
			description: item.description,
			prices: item.prices.map((price) => ({ label: price.label, amount: price.amount, currency: price.currency })),
			sourceEvidence: item.sourceEvidence,
		})),
	};

	const response = await fetch('https://api.openai.com/v1/responses', {
		method: 'POST',
		signal: AbortSignal.timeout(120_000),
		headers: {
			Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			model,
			store: false,
			instructions: `Compare the restaurant's current happy-hour menu with the published VanSippy happy-hour listing for that same venue. Return only concrete discrepancies supported by the restaurant source. Compare hours, items, prices, and explicit discount terms. A relative discount such as "$2 off" is not a final price; equivalent wording is not a mismatch. Grouped listing names and nested items can represent the same source item; match aliases, size variants, and punctuation before reporting a difference. A changed recipe or a different named item is not automatically a price change. Do not report an item missing from the restaurant source: a single page or extraction cannot prove the item was removed. Do not compare daily specials unless a separate source covers those specials. If the source gives no happy-hour hours, do not report an hours mismatch. For source_evidence, copy the exact sourceEvidence of the relevant source item, or the exact happyHourTimes string for an hours mismatch. Do not invent menu data or recommend automatic updates.`,
			input: [{ role: 'user', content: [{ type: 'input_text', text: JSON.stringify({ listing, source }) }] }],
			text: { format: { type: 'json_schema', name: 'listing_audit', strict: true, schema: ISSUE_SCHEMA } },
		}),
	});
	const payload = await response.json();
	if (!response.ok) throw new Error(`OpenAI listing audit failed (${response.status}): ${payload?.error?.message || 'unknown error'}`);
	const parsed = JSON.parse(outputText(payload));
	const evidence = new Set([source.happyHourTimes, ...source.items.map((item) => item.sourceEvidence)].filter(Boolean));
	const issues = newIssuesSince(parsed.issues
		.filter((issue) => issue.confidence >= 0.75)
		.filter((issue) => issue.type !== 'item_missing_from_source' && evidence.has(issue.source_evidence))
		.map((issue) => ({
			type: issue.type,
			listingValue: issue.listing_value.trim(),
			sourceValue: issue.source_value.trim(),
			sourceEvidence: issue.source_evidence.trim(),
			confidence: issue.confidence,
		})));
	return { model, issues };
};

const issueKey = (issue) => [issue.type, issue.listingValue, issue.sourceValue]
	.map((value) => normalizeName(String(value || ''))).join('|');

export const newIssuesSince = (issues, previousIssues = []) => {
	const reported = new Set(previousIssues.map(issueKey));
	return issues.filter((issue) => {
		const key = issueKey(issue);
		if (reported.has(key)) return false;
		reported.add(key);
		return true;
	});
};

export const auditListing = async ({ monitor, location, snapshot }) => {
	const listing = listingForAudit(location);
	const listingHash = hashListing(listing);
	const identity = { monitor: monitor._id, snapshot: snapshot._id, listingHash };
	let audit = await MenuListingAudit.findOne(identity);
	let fresh = false;
	if (!audit) {
		const { model, issues } = await compareListingToSource({ listing, snapshot });
		audit = await MenuListingAudit.findOneAndUpdate(
			identity,
			{ $setOnInsert: { location: location._id, sourceUrl: snapshot.sourceUrl, issues, model, auditVersion: 2 } },
			{ upsert: true, new: true, runValidators: true },
		);
		fresh = true;
	}
	audit.issues = audit.issues.filter((issue) => issue.type !== 'item_missing_from_source');
	audit.lastCheckedAt = new Date();
	await audit.save();

	let alert = { sent: false, reason: 'no_issues' };
	let alertError;
	if (audit.issues.length && !audit.alertSentAt) {
		try {
			const previous = await MenuListingAudit.findOne({ monitor: monitor._id, _id: { $ne: audit._id }, alertSentAt: { $exists: true } }).sort({ createdAt: -1 });
			const issuesToAlert = newIssuesSince(audit.issues, previous?.issues);
			alert = issuesToAlert.length
				? await sendListingAlert({ businessName: location.name, sourceUrl: snapshot.sourceUrl, issues: issuesToAlert })
				: { sent: false, reason: 'already_reported' };
			if (alert.sent) {
				audit.alertSentAt = new Date();
				await audit.save();
			} else if (alert.reason === 'already_reported') {
				audit.alertSkippedReason = 'already_reported';
				await audit.save();
			}
		} catch (error) {
			alertError = error.message;
		}
	}
	return { auditId: audit.id, issues: audit.issues.length, fresh, alert, alertError };
};
