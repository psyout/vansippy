import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './GuidedTour.scss';

const TOUR_STEPS = [
	{
		target: () => (window.matchMedia('(max-width: 767px)').matches ? '[data-tour="search-mobile"]' : '[data-tour="search"]'),
		title: 'Search Vancouver',
		content: () =>
			window.matchMedia('(max-width: 767px)').matches
				? 'Tap the magnifying glass to search for a venue or neighbourhood.'
				: 'Search for a venue by name or find happy hours in a neighbourhood.',
	},
	{
		target: () => '[data-tour="filters"]',
		title: 'Make it your kind of night',
		content: 'Filter by neighbourhood, or show places with happy hour happening now.',
	},
	{
		target: () => '[data-tour="venue-card"]',
		title: 'Explore each venue',
		content: 'Check the hours, then open Drinks, Food, or Specials on a card. Use the quick links to call or visit the venue website.',
	},
	{
		target: () => (window.matchMedia('(max-width: 1268px)').matches ? '[data-tour="view-switch"]' : '[data-tour="map"]'),
		title: 'Choose your view',
		content: 'Browse the venue list or switch to the map to see where each happy hour is.',
	},
];

function getTarget(stepIndex) {
	const selector = TOUR_STEPS[stepIndex]?.target();
	const candidates = Array.from(document.querySelectorAll(selector));
	return (
		candidates.find((element) => {
			const rect = element.getBoundingClientRect();
			return rect.width > 0 && rect.height > 0 && window.getComputedStyle(element).visibility !== 'hidden';
		}) ?? null
	);
}

function GuidedTour({ active, onClose }) {
	const [stepIndex, setStepIndex] = useState(0);
	const [geometry, setGeometry] = useState(null);

	const updateGeometry = useCallback(() => {
		if (!active) return;
		const target = getTarget(stepIndex);
		if (!target) {
			setGeometry(null);
			return;
		}
		const rect = target.getBoundingClientRect();
		setGeometry({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
	}, [active, stepIndex]);

	useEffect(() => {
		if (!active) return undefined;
		const target = getTarget(stepIndex);
		target?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
		const frame = window.requestAnimationFrame(updateGeometry);
		window.addEventListener('resize', updateGeometry);
		window.addEventListener('scroll', updateGeometry, true);
		const handleKeyDown = (event) => {
			if (event.key === 'Escape') onClose();
			if (event.key === 'ArrowRight') setStepIndex((current) => Math.min(current + 1, TOUR_STEPS.length - 1));
		};
		document.addEventListener('keydown', handleKeyDown);
		return () => {
			window.cancelAnimationFrame(frame);
			window.removeEventListener('resize', updateGeometry);
			window.removeEventListener('scroll', updateGeometry, true);
			document.removeEventListener('keydown', handleKeyDown);
		};
	}, [active, onClose, stepIndex, updateGeometry]);

	if (!active) return null;

	const isLastStep = stepIndex === TOUR_STEPS.length - 1;
	const bubbleWidth = Math.min(320, window.innerWidth - 32);
	const bubbleHeight = 210;
	const safeTop = 82;
	const maxTop = Math.max(safeTop, window.innerHeight - bubbleHeight - 16);
	const isLargeTarget = geometry?.height > window.innerHeight * 0.6;
	const bubbleLeft = geometry
		? Math.max(16, Math.min(isLargeTarget ? geometry.left + 16 : geometry.left + geometry.width / 2 - bubbleWidth / 2, window.innerWidth - bubbleWidth - 16))
		: (window.innerWidth - bubbleWidth) / 2;
	const bubbleTop = geometry
		? isLargeTarget
			? Math.max(safeTop, Math.min(geometry.top + 16, maxTop))
			: geometry.top + geometry.height + 16 + bubbleHeight < window.innerHeight
				? Math.max(safeTop, geometry.top + geometry.height + 16)
				: Math.max(safeTop, Math.min(geometry.top - bubbleHeight - 16, maxTop))
		: Math.max(safeTop, window.innerHeight / 2 - 95);

	return createPortal(
		<div className='guided-tour'>
			<section
				className='guided-tour__bubble'
				role='dialog'
				aria-labelledby='guided-tour-title'
				aria-describedby='guided-tour-content'
				style={{ left: bubbleLeft, top: bubbleTop, width: bubbleWidth }}>
				<div className='guided-tour__progress'>
					Step {stepIndex + 1} of {TOUR_STEPS.length}
				</div>
				<h2 id='guided-tour-title'>{TOUR_STEPS[stepIndex].title}</h2>
				<p id='guided-tour-content'>{typeof TOUR_STEPS[stepIndex].content === 'function' ? TOUR_STEPS[stepIndex].content() : TOUR_STEPS[stepIndex].content}</p>
				<div className='guided-tour__actions'>
					<button
						type='button'
						className='guided-tour__skip'
						onClick={onClose}>
						Skip tour
					</button>
					<button
						type='button'
						className='guided-tour__next'
						autoFocus
						onClick={() => (isLastStep ? onClose() : setStepIndex((current) => current + 1))}>
						{isLastStep ? 'Finish' : 'Next'}
					</button>
				</div>
			</section>
		</div>,
		document.body,
	);
}

export default GuidedTour;
