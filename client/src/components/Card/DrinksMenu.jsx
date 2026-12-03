import MenuItems from './MenuItems';
import './Card.scss';

function DrinksMenu({ drinks }) {
	return <div className='restaurant-card__menu'><MenuItems menu={drinks} type='drinks' /></div>;
}

export default DrinksMenu;
