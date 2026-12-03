import MenuItems from './MenuItems';
import './Card.scss';

function FoodMenu({ food }) {
	const hasFood = food instanceof Map ? food.size > 0 : Object.keys(food || {}).length > 0;
	return (
		<div className='restaurant-card__menu'>
			{hasFood ? <MenuItems menu={food} type='food' /> : <p className='restaurant-card__menu--empty'>No food specials here during happy hour.</p>}
		</div>
	);
}

export default FoodMenu;
