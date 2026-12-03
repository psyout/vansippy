import React, { useEffect, useRef, useState } from 'react';
import './LoginForm.scss';
import { saveAuthToken } from '../../utils/auth';

function LoginForm({ onSuccess }) {
	const [username, setUsername] = useState('');
	const [password, setPassword] = useState('');
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState('');
	const mounted = useRef(true);
	const request = useRef(null);

	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
			request.current?.abort();
		};
	}, []);

	const handleSubmit = async (e) => {
		e.preventDefault();
		setIsLoading(true);
		setError('');
		const controller = new AbortController();
		request.current = controller;
		let succeeded = false;

		try {
			const response = await fetch(`${process.env.REACT_APP_SERVER_URL}/api/auth/login`, {
				method: 'POST',
				signal: controller.signal,
				headers: {
					'Content-Type': 'application/json',
				},
				credentials: 'include',
				body: JSON.stringify({
					email: username,
					password,
				}),
			});

			const result = await response.json();
			if (!mounted.current) return;

			if (!response.ok) {
				if (response.status === 401) {
					setError('Invalid email or password. Access denied.');
					return;
				}
				setError(result.message || 'Login failed. Please try again.');
				return;
			}

			saveAuthToken(result.token);
			succeeded = true;
		} catch (err) {
			if (mounted.current && err.name !== 'AbortError') {
				setError('Cannot reach the server. Make sure the API is running and try again.');
			}
		} finally {
			if (request.current === controller) request.current = null;
			if (mounted.current) setIsLoading(false);
		}

		if (succeeded && mounted.current && typeof onSuccess === 'function') onSuccess();
	};

	return (
		<div className='admin-login-form'>
			<header className='login-header'>
					<h1 id='admin-login-title'>Admin Login</h1>
				<p>Access the business management dashboard</p>
			</header>

			<form onSubmit={handleSubmit}>
				{error && <div className='error-message'>{error}</div>}

				<div className='form-group'>
					<label htmlFor='username'>Email</label>
					<input
						id='username'
						type='email'
						value={username}
						onChange={(e) => setUsername(e.target.value)}
						placeholder='Enter your email'
						autoFocus
						required
					/>
				</div>

				<div className='form-group'>
					<label htmlFor='password'>Password</label>
					<input
						id='password'
						type='password'
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						placeholder='Enter your password'
						required
					/>
				</div>

				<button
					type='submit'
					disabled={isLoading || !username || !password}
					className='submit-button'>
					{isLoading ? 'Signing in...' : 'Sign In'}
				</button>
			</form>

			<div className='login-footer'>
				<p>Admin Access Only</p>
			</div>
		</div>
	);
}

export default LoginForm;
