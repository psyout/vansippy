import nodemailer from 'nodemailer';

const priceText = (item) =>
	(item?.prices || []).map((price) => `${price.label ? `${price.label}: ` : ''}$${Number(price.amount).toFixed(2)}`).join(', ') || 'no price';

const changeLine = (change) => {
	const before = change.oldItem ? `${change.oldItem.name} (${priceText(change.oldItem)})` : 'none';
	const after = change.newItem ? `${change.newItem.name} (${priceText(change.newItem)})` : 'none';
	return `• ${change.type.replaceAll('_', ' ')}: ${before} → ${after} [${Math.round(change.confidence * 100)}% confidence]`;
};

export const sendChangeAlert = async ({ businessName, sourceUrl, changes }) => {
	if (!changes.length) return { sent: false, reason: 'no_changes' };
	const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MENU_ALERT_EMAIL'];
	const missing = required.filter((name) => !process.env[name]);
	if (missing.length) {
		console.warn(`Email alert skipped; missing ${missing.join(', ')}`);
		return { sent: false, reason: 'not_configured' };
	}

	const transporter = nodemailer.createTransport({
		host: process.env.SMTP_HOST,
		port: Number(process.env.SMTP_PORT || 587),
		secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
		auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
	});

	const text = [
		`${changes.length} proposed menu change(s) detected for ${businessName}.`,
		'',
		...changes.map(changeLine),
		'',
		`Source: ${sourceUrl}`,
		'',
		'No live menu data was changed. Review these proposals in the admin workflow.',
	].join('\n');

	await transporter.sendMail({
		from: process.env.SMTP_FROM || process.env.SMTP_USER,
		to: process.env.MENU_ALERT_EMAIL,
		subject: `[VanSippy] ${changes.length} proposed menu change(s): ${businessName}`,
		text,
	});

	return { sent: true };
};

export const sendListingAlert = async ({ businessName, sourceUrl, issues }) => {
	if (!issues.length) return { sent: false, reason: 'no_issues' };
	const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MENU_ALERT_EMAIL'];
	const missing = required.filter((name) => !process.env[name]);
	if (missing.length) {
		console.warn(`Listing alert skipped; missing ${missing.join(', ')}`);
		return { sent: false, reason: 'not_configured' };
	}
	const transporter = nodemailer.createTransport({
		host: process.env.SMTP_HOST,
		port: Number(process.env.SMTP_PORT || 587),
		secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
		auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
	});
	const lines = issues.map((issue) => `• ${issue.type.replaceAll('_', ' ')}: VanSippy: ${issue.listingValue}; restaurant: ${issue.sourceValue}${issue.sourceEvidence ? `; evidence: ${issue.sourceEvidence}` : ''} [${Math.round(issue.confidence * 100)}% confidence]`);
	await transporter.sendMail({
		from: process.env.SMTP_FROM || process.env.SMTP_USER,
		to: process.env.MENU_ALERT_EMAIL,
		subject: `[VanSippy] ${issues.length} listing discrepancy(s): ${businessName}`,
		text: [`${issues.length} discrepancy(s) need review for ${businessName}.`, '', ...lines, '', `Restaurant source: ${sourceUrl}`, '', 'The published VanSippy listing has not been changed.'].join('\n'),
	});
	return { sent: true };
};

export const sendMonitorFailureAlert = async ({ businessName, sourceUrl, error }) => {
	const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MENU_ALERT_EMAIL'];
	const missing = required.filter((name) => !process.env[name]);
	if (missing.length) return { sent: false, reason: 'not_configured' };
	const transporter = nodemailer.createTransport({
		host: process.env.SMTP_HOST,
		port: Number(process.env.SMTP_PORT || 587),
		secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
		auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
	});
	await transporter.sendMail({
		from: process.env.SMTP_FROM || process.env.SMTP_USER,
		to: process.env.MENU_ALERT_EMAIL,
		subject: `[VanSippy] Menu check failed: ${businessName}`,
		text: [`The daily menu check could not verify ${businessName}.`, '', `Source: ${sourceUrl}`, `Error: ${error}`, '', 'The last saved menu may be out of date. The live VanSippy listing was not changed.'].join('\n'),
	});
	return { sent: true };
};
