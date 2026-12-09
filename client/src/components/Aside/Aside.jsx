import './Aside.scss';
import { useState, useEffect, useMemo } from 'react';
import Masonry, { ResponsiveMasonry } from 'react-responsive-masonry';
import SortByDropDown from '../SortByDropDown/SortByDropDown';
import Footer from '../Footer/Footer';
import Card from '../Card';
import { filters, hoodFilter } from './SearchBy';
import formatHours from './FormatHours';
import isBusinessOpen from '../../utils/isBusinessOpen';
import { normalizeBusinessCategory } from '../../constants/businessOptions';
import { distanceKm } from '../../utils/distance';

const EXCLUDE_COLUMNS = ['id'];

const filterAndSort = (features, search, filterBy, hoodBy, excludeColumns, userCenter, openNow) => {
	const q = search.toLowerCase();

	const filtered = features
		.filter(({ properties }) => !search || Object.keys(properties).some((key) => !excludeColumns.includes(key) && properties[key]?.toString().toLowerCase().includes(q)))
		.filter(({ properties }) => !filterBy || normalizeBusinessCategory(properties.category) === filterBy)
		.filter(({ properties }) => !hoodBy || properties.neighbourhoods === hoodBy)
		.filter(({ properties }) => !openNow || isBusinessOpen(properties.hours) === true);

	if (userCenter) {
		return filtered
			.map((f) => ({
				...f,
				distanceKm: distanceKm(userCenter, f.geometry.coordinates),
			}))
			.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
	}

	return filtered.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
};

function Aside({ selectedBusiness, geoJson, search, onClearSearch, businesses, userCenter, isLoading = false, error, onRetry, mobileHidden = false, onEndReachedChange }) {
	const [filterBy, setFilterBy] = useState('');
	const [hoodBy, setHoodBy] = useState('');
	const [openNow, setOpenNow] = useState(false);
	const [isFirstLoad, setIsFirstLoad] = useState(true);
	// Ensure geoJson is available before processing
	const sortedFeatures = useMemo(
		() => geoJson?.features ? filterAndSort(geoJson.features, search, filterBy, hoodBy, EXCLUDE_COLUMNS, userCenter, openNow) : [],
		[geoJson, search, filterBy, hoodBy, userCenter, openNow],
	);
	const hasActiveFilters = Boolean(search || filterBy || hoodBy || openNow);

	const clearAll = () => {
		setFilterBy('');
		setHoodBy('');
		setOpenNow(false);
		onClearSearch();
	};

	// Track if user has made a selection (not first load anymore)
	// Reset first load state when user selects a business (from map or card click)
	useEffect(() => {
		if (selectedBusiness) {
			setIsFirstLoad(false);
		}
	}, [selectedBusiness]);

	// Reveal the view switch again whenever the result set changes.
	useEffect(() => {
		onEndReachedChange?.(false);
	}, [sortedFeatures.length, isLoading, onEndReachedChange]);

	const handleListScroll = (event) => {
		const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
		const isScrollable = scrollHeight - clientHeight > 8;
		const isAtEnd = isScrollable && scrollTop > 0 && scrollHeight - scrollTop - clientHeight <= 24;

		onEndReachedChange?.(isAtEnd);
	};

	const skeletonCards = Array.from({ length: 4 }, (_, index) => (
		<Card
			key={`card-skeleton-${index}`}
			title=''
			address=''
			showSkeleton={true}
		/>
	));

	const renderCards = sortedFeatures
		.filter(({ properties }) => properties?.id && businesses.some((b) => (b?._id || b?.id) === properties.id))
		.map(({ properties, distanceKm: venueDistanceKm }) => {
			const isSelected = selectedBusiness === properties.id;
			// Only expand first card on initial load (when no selection has been made)
			const shouldExpandFirst = false;
			// Open the first available menu when the user selects a map pin.
			const shouldExpandSelected = Boolean(!isFirstLoad && isSelected);

			return (
				<Card
					key={properties.id}
					title={properties.name}
					address={properties.address}
					distanceKm={venueDistanceKm}
					neighbourhoods={properties.neighbourhoods}
					contact_number={properties.contact_number}
					time={formatHours(properties.hours)}
					hours={properties.hours}
					drinks={properties.drinks}
					food={properties.food}
					specials={properties.specials}
					website={properties.website}
					url={properties.url}
					image={properties.image}
					defaultExpandedDrinks={shouldExpandFirst}
					isSelected={isSelected}
					autoExpandDrinks={shouldExpandSelected}
					hasUserSelected={!isFirstLoad}
				/>
			);
		});

	// Highlight the selected business card
	if (selectedBusiness) {
		const selectedIndex = sortedFeatures.findIndex(({ properties }) => properties.id === selectedBusiness);
		if (selectedIndex > -1) {
			const selectedCard = renderCards.splice(selectedIndex, 1)[0];
			renderCards.unshift(selectedCard);
		}
	}

	return (
		<main
			aria-labelledby='happy-hours-title'
			className={`aside ${mobileHidden ? 'aside--mobile-hidden' : ''}`}
			onScroll={handleListScroll}>
			<section className='aside__intro' aria-labelledby='happy-hours-title'>
				<h1 id='happy-hours-title'>Find happy hours in Vancouver</h1>
				<p>Explore food and drink deals, menus and daily specials at Vancouver bars, pubs and restaurants. Search by venue or neighbourhood, check happy hour times, and switch between the list and map.</p>
			</section>
			<SortByDropDown
				filters={filters}
				filterByValue={filterBy}
				onFilterByChange={(e) => setFilterBy(e.target.value)}
				hoodFilters={hoodFilter}
				hoodByValue={hoodBy}
				onHoodByChange={(e) => setHoodBy(e.target.value)}
				openNow={openNow}
				onOpenNowChange={(e) => setOpenNow(e.target.checked)}
				onClear={clearAll}
				hasActiveFilters={hasActiveFilters}
			/>
			<div className='aside__list'>
				{error && !isLoading ? (
					<div className='aside__state' role='alert'>
						<span className='aside__state-icon' aria-hidden='true'>!</span>
						<h3>We couldn't load the happy hours</h3>
						<p>Check your connection and try again.</p>
						<button type='button' onClick={onRetry}>Try again</button>
					</div>
				) : !isLoading && renderCards.length === 0 ? (
					<div className='aside__state' aria-live='polite'>
						<span className='aside__state-icon' aria-hidden='true'>⌕</span>
						<h3>No happy hours match</h3>
						<p>Try a different search or remove a filter.</p>
						{hasActiveFilters && <button type='button' onClick={clearAll}>Clear filters</button>}
					</div>
				) : (
				<ResponsiveMasonry columnsCountBreakPoints={{ 450: 1, 690: 2, 1050: 3, 1269: 2 }}>
					<Masonry
						containerWidth={800}
						gutter='30px'>
						{isLoading ? skeletonCards : renderCards}
					</Masonry>
				</ResponsiveMasonry>
				)}
			</div>
			<Footer />
		</main>
	);
}

export default Aside;
