import React from 'react';
import { Typography, Link } from '@mui/material';
import './Footer.scss';

function Footer() {
	return (
		<footer className='footer'>
			<nav
				className='footer__nav'
				aria-label='Site information'>
				<a href='/about'>About</a>
				{' · '}
				<a href='/contact'>Contact</a>
				{' · '}
				<a href='/terms'>Terms</a>
				{' · '}
				<a href='mailto:cheers@vansippy.com'>cheers@vansippy.com</a>
			</nav>
			<Typography variant='body2'>
				{'© Made by '}
				<Link
					href='https://felipegonzalez.dev'
					target='_blank'
					rel='noopener noreferrer'
					className='footer__link'>
					Felipe
				</Link>
				{'  in Vancouver, BC '}
				{new Date().getFullYear()}
			</Typography>
			<nav aria-label='Site information'>
				<a href='/about'>About</a>{' · '}
				<a href='/contact'>Contact</a>{' · '}
				<a href='/terms'>Terms</a>{' · '}
				<a href='mailto:cheers@vansippy.com'>cheers@vansippy.com</a>
			</nav>
		</footer>
	);
}

export default Footer;
