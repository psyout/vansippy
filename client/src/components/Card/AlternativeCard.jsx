import './AlternativeCard.scss';
import { useEffect, useMemo, useState } from 'react';
import { FiClock, FiGlobe, FiMapPin, FiPhone } from 'react-icons/fi';
import { FaWalking } from 'react-icons/fa';
import { TbBeer, TbBurger, TbCalendarEvent } from 'react-icons/tb';
import DrinksMenu from './DrinksMenu';
import FoodMenu from './FoodMenu';
import SpecialMenu, { hasDailySpecials } from './SpecialMenu';
import hasMenuItems from './hasMenuItems';
import isBusinessOpen from '../../utils/isBusinessOpen';
import PlaceHolder from '../../assets/images/placeholder.jpg';

function AlternativeCard({
	title,
	address,
	distanceKm,
	time,
	hours,
	contact_number,
	drinks,
	food,
	specials,
	website,
	image,
	showSkeleton,
	onImageLoad,
	defaultExpandedDrinks = false,
	isSelected = false,
	autoExpandDrinks = false,
	hasUserSelected = false,
	compact = false,
	onViewDetails,
}) {
	const [expanded, setExpanded] = useState(defaultExpandedDrinks && hasMenuItems(drinks) ? 'drinks' : null);
	const [cardImage, setCardImage] = useState(image || PlaceHolder);
	const [imageLoaded, setImageLoaded] = useState(false);
	const isOpen = useMemo(() => isBusinessOpen(hours), [hours]);
	const hasSpecials = useMemo(() => hasDailySpecials(specials), [specials]);
	const hasDrinks = useMemo(() => hasMenuItems(drinks), [drinks]);
	const hasFood = useMemo(() => hasMenuItems(food), [food]);
	const distanceLabel = Number.isFinite(distanceKm)
		? distanceKm < 1 ? `${Math.max(100, Math.round(distanceKm * 10) * 100)} m away` : `${distanceKm.toFixed(1)} km away`
		: null;

	useEffect(() => {
		setCardImage(image || PlaceHolder);
		setImageLoaded(false);
	}, [image]);

	useEffect(() => {
		if (isSelected && autoExpandDrinks) setExpanded(hasDrinks ? 'drinks' : hasFood ? 'food' : hasSpecials ? 'specials' : null);
		else if (!isSelected && hasUserSelected) setExpanded(null);
	}, [isSelected, autoExpandDrinks, hasDrinks, hasFood, hasSpecials, hasUserSelected]);

	const handleImageComplete = () => {
		setImageLoaded(true);
		onImageLoad?.();
	};

	const toggleExpanded = (section) => {
		setExpanded((current) => (current === section ? null : section));
	};

	const openMaps = () => {
		if (!address) return;
		window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, '_blank', 'noopener,noreferrer');
	};

	const openWebsite = () => {
		if (!website) return;
		window.open(website.startsWith('http') ? website : `https://${website}`, '_blank', 'noopener,noreferrer');
	};

	if (showSkeleton) {
		return (
			<article
				className='alternative-card alternative-card--skeleton'
				aria-hidden='true'>
				<div className='alternative-card__skeleton-image' />
				<div className='alternative-card__skeleton-copy'>
					<span className='alternative-card__skeleton-line alternative-card__skeleton-line--title' />
					<span className='alternative-card__skeleton-line' />
					<span className='alternative-card__skeleton-line alternative-card__skeleton-line--short' />
				</div>
				<div className='alternative-card__skeleton-actions' />
			</article>
		);
	}

	return (
		<article className={`alternative-card${compact ? ' alternative-card--compact' : ''}`}>
			<div className='alternative-card__summary'>
				<div className='alternative-card__media'>
					{!imageLoaded && <span className='alternative-card__image-placeholder' />}
					<img
						src={cardImage}
						alt=''
						className={imageLoaded ? 'alternative-card__image' : 'alternative-card__image alternative-card__image--loading'}
						onLoad={handleImageComplete}
						onError={() => {
							if (cardImage !== PlaceHolder) setCardImage(PlaceHolder);
							else handleImageComplete();
						}}
					/>
					{isOpen !== null && (
						<span className={`alternative-card__status alternative-card__status--${isOpen ? 'open' : 'closed'}`}>
							<span aria-hidden='true' />
							{compact ? (isOpen ? 'Happy hour' : 'Ended') : isOpen ? `Happy hour\u2019s on!` : `Your hour\u2019s coming`}
						</span>
					)}
				</div>

				<div className='alternative-card__details'>
					<div className='alternative-card__title-row'>
						<h2 className='alternative-card__title'>{title}</h2>
						{/* </div></div>span
							className='alternative-card__rating'
							aria-label='Rated 4.6 out of 5'>
							<span aria-hidden='true'>★</span> 4.6/5
						</!> */}
					</div>

					<div className='alternative-card__location'>
						<button
							type='button'
							className='alternative-card__address'
							onClick={openMaps}
							disabled={!address}>
							<FiMapPin aria-hidden='true' />
							<span>{address || 'Address unavailable'}</span>
						</button>
						{distanceLabel && <span className='alternative-card__distance' title='Approximate straight-line distance from your location'><FaWalking aria-hidden='true' /> {distanceLabel}</span>}
					</div>

					<div className='alternative-card__hours'>
						<FiClock aria-hidden='true' />
						<div>{time?.length ? compact ? time[0] : time : <span>Hours unavailable</span>}</div>
					</div>

					{compact && (
						<div className='alternative-card__compact-actions'>
							<div className='alternative-card__quick-actions'>
								<a
									href={contact_number ? `tel:${contact_number}` : undefined}
									aria-disabled={!contact_number}
									aria-label='Call venue'>
									<FiPhone aria-hidden='true' />
								</a>
								{website && (
									<button
										type='button'
										onClick={openWebsite}
										aria-label='Open venue website'>
										<FiGlobe aria-hidden='true' />
									</button>
								)}
							</div>
							<button
								type='button'
								className='alternative-card__details-button'
								onClick={onViewDetails}>
								View details
							</button>
						</div>
					)}
				</div>
			</div>

			{!compact && (
				<div className='alternative-card__actions'>
					<div
						className='alternative-card__menu-actions'
						aria-label='Venue menus'>
						{hasDrinks && (
							<button
								type='button'
								className={`alternative-card__menu-button--primary ${expanded === 'drinks' ? 'is-active' : ''}`}
								onClick={() => toggleExpanded('drinks')}
								aria-expanded={expanded === 'drinks'}>
								<TbBeer aria-hidden='true' /> Drinks
							</button>
						)}
						{hasFood && (
							<button
								type='button'
								className={`alternative-card__menu-button--primary ${expanded === 'food' ? 'is-active' : ''}`}
								onClick={() => toggleExpanded('food')}
								aria-expanded={expanded === 'food'}>
								<TbBurger aria-hidden='true' /> Food
							</button>
						)}
						{hasSpecials && (
							<button
								type='button'
								className={`alternative-card__menu-button--primary ${expanded === 'specials' ? 'is-active' : ''}`}
								onClick={() => toggleExpanded('specials')}
								aria-expanded={expanded === 'specials'}>
								<TbCalendarEvent aria-hidden='true' /> Specials
							</button>
						)}
					</div>

					<div className='alternative-card__quick-actions'>
						<a
							href={contact_number ? `tel:${contact_number}` : undefined}
							aria-disabled={!contact_number}
							aria-label='Call venue'>
							<FiPhone aria-hidden='true' />
						</a>
						{website && (
							<button
								type='button'
								onClick={openWebsite}
								aria-label='Open venue website'>
								<FiGlobe
									aria-hidden='true'
									aria-label='Open venue website'
									size={16}
								/>
							</button>
						)}
					</div>
				</div>
			)}

			{!compact && expanded && (
				<div className='alternative-card__drawer'>
					{expanded === 'specials' && <SpecialMenu specials={specials} />}
					{expanded === 'drinks' && (
						<DrinksMenu
							drinks={drinks}
							website={website}
						/>
					)}
					{expanded === 'food' && (
						<FoodMenu
							food={food}
							website={website}
						/>
					)}
				</div>
			)}
		</article>
	);
}

export default AlternativeCard;
