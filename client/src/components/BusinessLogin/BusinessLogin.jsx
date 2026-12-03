import { useLocation, useNavigate } from 'react-router-dom';
import LoginForm from '../LoginForm/LoginForm';
import './BusinessLogin.scss';

function BusinessLogin() {
	const navigate = useNavigate();
	const location = useLocation();
	const destination = location.state?.from;

	return (
		<div className='business-login-container'>
			<div className='business-login-form'>
				<LoginForm onSuccess={() => navigate(destination || '/admin', { replace: true })} />
			</div>
		</div>
	);
}

export default BusinessLogin;
