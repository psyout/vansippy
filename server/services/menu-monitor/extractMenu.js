const MENU_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['items', 'happy_hour_hours', 'overall_confidence'],
	properties: {
		happy_hour_hours: { type: 'string' },
		items: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['section', 'kind', 'name', 'description', 'prices', 'source_evidence', 'confidence'],
				properties: {
					section: { type: 'string' },
					kind: { type: 'string', enum: ['food', 'drink', 'unknown'] },
					name: { type: 'string' },
					description: { type: 'string' },
					prices: {
						type: 'array',
						items: {
							type: 'object',
							additionalProperties: false,
							required: ['label', 'amount', 'currency', 'raw'],
							properties: {
								label: { type: 'string' },
								amount: { type: 'number' },
								currency: { type: 'string' },
								raw: { type: 'string' },
							},
						},
					},
					source_evidence: { type: 'string' },
					confidence: { type: 'number', minimum: 0, maximum: 1 },
				},
			},
		},
		overall_confidence: { type: 'number', minimum: 0, maximum: 1 },
	},
};

const extractionInstructions = (currency) => `
You extract restaurant menu items for change monitoring.

Return only actual products or happy-hour specials with an identifiable price or an explicit discount. Ignore navigation, addresses, legal text, event listings, entertainment/game lists, and prose that is not a purchasable menu item.
If the source contains both happy-hour and regular or lunch sections, include only items clearly within the happy-hour section. If the whole source is a happy-hour menu, include all its priced items.

Rules:
- Preserve the displayed item name, but repair obvious PDF letter-spacing such as "M A R G A R I T A" to "Margarita".
- Do not invent missing prices, descriptions, serving sizes, or categories.
- If an offer has only a relative discount, keep the offer with an empty prices array. Put the exact discount in description and source_evidence. Never invent a final item price.
- Keep multiple prices as separate price objects and put the variant or serving size in label.
- Treat add-ons as their own item only when they have an explicit name and price.
- Collapse exact duplicate items caused by responsive or repeated page markup.
- source_evidence must be a short exact fragment identifying the item and its price or discount.
- Use ${currency} unless the source explicitly identifies another currency.
- Confidence must reflect ambiguity in the association between name, description, and price.
- Return the explicitly stated happy hour days and time ranges in happy_hour_hours, or an empty string if none are shown. Preserve the source wording; do not infer hours.
`.trim();

const getOutputText = (response) => {
	for (const item of response.output || []) {
		for (const content of item.content || []) {
			if (content.type === 'output_text' && content.text) return content.text;
		}
	}
	throw new Error('OpenAI returned no structured menu output');
};

export const extractMenu = async ({ inputParts, currency = 'CAD' }) => {
	if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not configured');
	const model = process.env.OPENAI_MENU_MODEL || 'gpt-6-luna';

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
			instructions: extractionInstructions(currency),
			input: [{ role: 'user', content: inputParts }],
			text: {
				format: {
					type: 'json_schema',
					name: 'restaurant_menu',
					strict: true,
					schema: MENU_SCHEMA,
				},
			},
		}),
	});

	const payload = await response.json();
	if (!response.ok) {
		throw new Error(`OpenAI extraction failed (${response.status}): ${payload?.error?.message || 'unknown error'}`);
	}

	const parsed = JSON.parse(getOutputText(payload));
	return {
		model,
		happyHourHours: parsed.happy_hour_hours.trim(),
		overallConfidence: parsed.overall_confidence,
		items: parsed.items.map((item) => ({
			section: item.section.trim(),
			kind: item.kind,
			name: item.name.trim(),
			description: item.description.trim(),
			prices: item.prices,
			sourceEvidence: item.source_evidence.trim(),
			confidence: item.confidence,
		})),
	};
};
