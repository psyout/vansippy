import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { authenticatedFetch, clearAuthToken } from '../../utils/auth';

function ProtectedRoute({ children }) {
	const location = useLocation();
	const [status, setStatus] = useState({ loading: true, authenticated: false });

	useEffect(() => {
		let mounted = true;

		const check = async () => {
			try {
				const response = await authenticatedFetch(`${process.env.REACT_APP_SERVER_URL}/api/auth/me`);
				const data = await response.json();

				if (!mounted) return;
				if (!data?.authenticated) clearAuthToken();
				setStatus({ loading: false, authenticated: Boolean(data?.authenticated) });
			} catch (e) {
				if (!mounted) return;
				setStatus({ loading: false, authenticated: false });
			}
		};

		check();

		return () => {
			mounted = false;
		};
	}, []);

	if (status.loading) return <div>Loading...</div>;
	if (!status.authenticated) return <Navigate to='/business-login' state={{ from: location }} replace />;
	return children;
}

export default ProtectedRoute;
