import MenuItems from './MenuItems';
import hasMenuItems from './hasMenuItems';
import './Card.scss';

function FoodMenu({ food }) {
	const hasFood = hasMenuItems(food);
	return (
		<div className='restaurant-card__menu'>
			{hasFood ? <MenuItems menu={food} type='food' /> : <p className='restaurant-card__menu--empty'>No food specials here during happy hour.</p>}
		</div>
	);
}

export default FoodMenu;
