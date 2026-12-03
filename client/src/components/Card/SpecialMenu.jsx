import { useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { TbBeer, TbBurger } from 'react-icons/tb';
import MenuItems from './MenuItems';
import './Card.scss';

export const SPECIAL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const entries = (value) => (value instanceof Map ? Array.from(value.entries()) : value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : []);

export const hasDailySpecials = (specials) =>
	SPECIAL_DAYS.some((day) => {
		const menu = specials instanceof Map ? specials.get(day) : specials?.[day];
		return entries(menu?.drinks).length > 0 || entries(menu?.food).length > 0;
	});

function SpecialMenu({ specials = {} }) {
	const today = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'America/Vancouver' }).format(new Date());
	const availableDays = SPECIAL_DAYS.filter((day) => {
		const menu = specials instanceof Map ? specials.get(day) : specials?.[day];
		return entries(menu?.drinks).length > 0 || entries(menu?.food).length > 0;
	});
	const [expanded, setExpanded] = useState(availableDays.includes(today) ? today : availableDays[0] || false);
	const notes = specials instanceof Map ? specials.get('notes') : specials?.notes;

	if (!availableDays.length) return null;

	return (
		<div className='special-menu restaurant-card__menu'>
			{availableDays.map((day) => {
				const menu = specials instanceof Map ? specials.get(day) : specials[day];
				return (
					<Accordion
						key={day}
						expanded={expanded === day}
						onChange={(_, open) => setExpanded(open ? day : false)}
						disableGutters
						elevation={0}
						className='special-menu__accordion'>
						<AccordionSummary
							expandIcon={<ExpandMoreIcon />}
							aria-controls={`specials-${day}-content`}
							id={`specials-${day}-header`}>
							<span>{day}</span>
							{day === today && <span className='special-menu__today'>Today</span>}
						</AccordionSummary>
						<AccordionDetails id={`specials-${day}-content`}>
							{entries(menu?.drinks).length > 0 && (
								<section className='special-menu__section'>
									<h4>
										<TbBeer aria-hidden='true' /> Drinks
									</h4>
									<MenuItems
										menu={menu.drinks}
										type='drinks'
									/>
								</section>
							)}
							{entries(menu?.food).length > 0 && (
								<section className='special-menu__section'>
									<h4>
										<TbBurger aria-hidden='true' /> Food
									</h4>
									<MenuItems
										menu={menu.food}
										type='food'
									/>
								</section>
							)}
						</AccordionDetails>
					</Accordion>
				);
			})}
			{notes && <p className='special-menu__notes'>{notes}</p>}
		</div>
	);
}

export default SpecialMenu;
