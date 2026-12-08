import nodemailer from 'nodemailer';

const ALERT_RECIPIENT = 'cheers@vansippy.com';

export const formatListingAlert = ({ businessName, sourceUrl, issues }) => ({
	subject: `VanSippy: ${issues.length} listing update${issues.length === 1 ? '' : 's'} to review — ${businessName}`,
	text: [
		`${businessName}: update the VanSippy listing`,
		'',
		...issues.map((issue, index) => {
			const action = issue.type === 'hours_mismatch'
				? `Change happy-hour hours from "${issue.listingValue}" to "${issue.sourceValue}".`
				: issue.type === 'price_mismatch'
					? `Change price: ${issue.listingValue} → ${issue.sourceValue}.`
					: issue.type === 'item_missing_from_listing'
						? `Add to VanSippy: ${issue.sourceValue}.`
						: `Review: ${issue.listingValue || issue.sourceValue}.`;
			return `${index + 1}. ${action}`;
		}),
		'',
		`Check the restaurant menu: ${sourceUrl}`,
		'Please review before editing the listing; no changes were made automatically.',
	].join('\n'),
});

export const sendListingAlert = async ({ businessName, sourceUrl, issues }) => {
	if (!issues.length) return { sent: false, reason: 'no_issues' };
	const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'];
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
	const message = formatListingAlert({ businessName, sourceUrl, issues });
	await transporter.sendMail({
		from: process.env.SMTP_FROM || process.env.SMTP_USER,
		to: ALERT_RECIPIENT,
		...message,
	});
	return { sent: true };
};

export const sendMonitorFailureAlert = async ({ businessName, sourceUrl, error }) => {
	const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'];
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
		to: ALERT_RECIPIENT,
		subject: `[VanSippy] Menu check failed: ${businessName}`,
		text: [`The daily menu check could not verify ${businessName}.`, '', `Source: ${sourceUrl}`, `Error: ${error}`, '', 'The last saved menu may be out of date. The live VanSippy listing was not changed.'].join('\n'),
	});
	return { sent: true };
};
