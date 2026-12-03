const menuEntries = (menu) => menu instanceof Map ? Array.from(menu.entries()) : Object.entries(menu || {});

function MenuItems({ menu, type }) {
	return (
		<ul className={`restaurant-card__menu--list-${type} menu-items`}>
			{menuEntries(menu).map(([name, value]) => {
				const detail = value && typeof value === 'object' && !Array.isArray(value) ? value : null;
				const price = detail ? detail.price : value;
				return (
					<li className={`restaurant-card__menu--item-${type} menu-items__item`} key={name}>
						<div className='menu-items__row'>
							<span className='restaurant-card__menu--item-name menu-items__name'>{name}</span>
							{price && <span className='menu-items__leader' aria-hidden='true' />}
							{price && <span className='restaurant-card__menu--item-price menu-items__price'>{price}</span>}
						</div>
						{detail?.description && <p className='menu-items__description'>{detail.description}</p>}
						{Array.isArray(detail?.items) && detail.items.length > 0 && (
							<ul className='restaurant-card__menu--sublist menu-items__options'>
								{detail.items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
							</ul>
						)}
					</li>
				);
			})}
		</ul>
	);
}

export default MenuItems;
