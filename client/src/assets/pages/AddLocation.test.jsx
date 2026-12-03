import { fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import AddLocation from './AddLocation';

jest.mock('axios');

const business = {
	_id: '507f1f77bcf86cd799439011',
	name: 'Example Pub',
	address: '123 Main St',
	city: 'Vancouver',
	province: 'BC',
	postal_code: 'V6A 1A1',
	coordinates: [-123.1, 49.2],
	website: 'https://old.example',
	neighbourhoods: 'Gastown',
	category: 'Pub',
	hours: { Weekdays: '15:00 - 18:00' },
	drinks: { Beer: { price: '$6', description: 'Local', items: ['Lager'] } },
	food: { Fries: '$5' },
};

const renderEditor = (existingBusiness = business) => render(
	<MemoryRouter><AddLocation editMode mode='edit' existingBusiness={existingBusiness} /></MemoryRouter>,
);

beforeEach(() => {
	axios.put.mockResolvedValue({ data: { success: true } });
	jest.spyOn(window, 'alert').mockImplementation(() => {});
});

afterEach(() => {
	jest.restoreAllMocks();
	jest.clearAllMocks();
});

test('image updates do not reset edits or resend untouched hours and menus', async () => {
	const { container, rerender, getByRole } = renderEditor();
	const websiteInput = container.querySelector('input[type="url"]');
	fireEvent.change(websiteInput, { target: { value: 'https://new.example' } });

	rerender(<MemoryRouter><AddLocation editMode mode='edit' existingBusiness={{ ...business, images: [{ _id: 'image-1' }] }} /></MemoryRouter>);
	expect(websiteInput.value).toBe('https://new.example');
	fireEvent.click(getByRole('button', { name: 'Update Business' }));

	await waitFor(() => expect(axios.put).toHaveBeenCalledTimes(1));
	expect(axios.put.mock.calls[0][1]).toEqual({ website: 'https://new.example' });
});

test('saving after an image-only change does not send a business update', () => {
	const { rerender, getByRole } = renderEditor();
	rerender(<MemoryRouter><AddLocation editMode mode='edit' existingBusiness={{ ...business, images: [{ _id: 'image-1' }] }} /></MemoryRouter>);
	fireEvent.click(getByRole('button', { name: 'Update Business' }));

	expect(axios.put).not.toHaveBeenCalled();
	expect(window.alert).toHaveBeenCalledWith('No business details changed. Image changes are saved automatically.');
});

test('editing a structured menu price keeps its other details', async () => {
	const { container, getByRole } = renderEditor();
	const drinkPrice = container.querySelector('.menu-item input[placeholder="Price"]');
	expect(drinkPrice.value).toBe('$6');
	fireEvent.change(drinkPrice, { target: { value: '$7' } });
	fireEvent.click(getByRole('button', { name: 'Update Business' }));

	await waitFor(() => expect(axios.put).toHaveBeenCalledTimes(1));
	expect(axios.put.mock.calls[0][1]).toEqual({
		drinks: { Beer: { price: '$7', description: 'Local', items: ['Lager'] } },
	});
});
