import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { authenticatedFetch } from '../../utils/auth';
import './MenuMonitoring.scss';

const apiUrl = `${process.env.REACT_APP_SERVER_URL}/api/menu-monitors`;
const dateText = (value) => (value ? new Date(value).toLocaleString() : 'Never');

function MenuMonitoring({ businesses }) {
	const [data, setData] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [busyId, setBusyId] = useState('');
	const [locationId, setLocationId] = useState('');
	const [url, setUrl] = useState('');
	const [showSetup, setShowSetup] = useState(false);

	const refresh = useCallback(async () => {
		try {
			const response = await authenticatedFetch(apiUrl);
			const result = await response.json();
			if (!response.ok) throw new Error(result.message || 'Could not load menu checks.');
			setData(result.data);
			setError('');
		} catch (caught) {
			setError(caught.message);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		refresh();
	}, [refresh]);

	const monitors = data?.monitors || [];
	const active = monitors.filter((monitor) => monitor.active);
	const monitoredIds = useMemo(() => new Set(active.map((monitor) => monitor.locationId)), [active]);
	const availableBusinesses = businesses.filter((business) => !monitoredIds.has(String(business._id || business.id)));
	const unmonitored = data?.unmonitored || [];
	const failures = active.filter((monitor) => monitor.lastError).length;
	const discrepancies = active.filter((monitor) => !monitor.lastError && monitor.latestAudit?.issues?.length).length;
	const pending = active.filter((monitor) => !monitor.lastScannedAt).length;

	const addMonitor = async (event) => {
		event.preventDefault();
		setBusyId('add');
		try {
			const response = await authenticatedFetch(apiUrl, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ locationId, url }),
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.message || 'Could not add the menu source.');
			setLocationId('');
			setUrl('');
			setShowSetup(false);
			await refresh();
		} catch (caught) {
			setError(caught.message);
		} finally {
			setBusyId('');
		}
	};

	const toggleMonitor = async (monitor) => {
		setBusyId(monitor.id);
		try {
			const response = await authenticatedFetch(`${apiUrl}/${monitor.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ active: !monitor.active }),
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.message || 'Could not update this monitor.');
			await refresh();
		} catch (caught) {
			setError(caught.message);
		} finally {
			setBusyId('');
		}
	};

	return (
		<section className='menu-monitoring'>
			<div className='menu-monitoring-heading'>
				<div>
					<h2 className='menu-monitoring-title'>Menu Monitoring</h2>
					<p>Daily checks compare restaurant happy-hour menus with VanSippy listings.</p>
				</div>
				<button
					type='button'
					className='btn-primary'
					onClick={() => setShowSetup(!showSetup)}>
					{showSetup ? 'Close source override' : 'Override a source'}
				</button>
			</div>

			{error && (
				<div
					className='menu-monitoring-error'
					role='alert'>
					{error}
				</div>
			)}
			{loading ? (
				<p>Loading menu checks...</p>
			) : (
				<>
					<div className='menu-monitoring-stats'>
						<div>
							<strong>
								{monitoredIds.size} / {data?.totalLocations || 0}
							</strong>
							<span>venues monitored</span>
						</div>
						<div>
							<strong>{discrepancies}</strong>
							<span>with discrepancies</span>
						</div>
						<div>
							<strong>{failures}</strong>
							<span>failed checks</span>
						</div>
						<div>
							<strong>{pending}</strong>
							<span>awaiting first check</span>
						</div>
					</div>

					{showSetup && (
						<div className='menu-monitoring-setup'>
							<h3>Override a menu source</h3>
							<ol>
								<li>Automatic discovery checks each business’s saved website for a happy-hour menu.</li>
								<li>If its website is broken or ambiguous, choose the business and enter a working restaurant menu URL here.</li>
								<li>The next daily scan reads the source and checks the listing.</li>
							</ol>
							<form onSubmit={addMonitor}>
								<label>
									VanSippy business
									<select
										required
										value={locationId}
										onChange={(event) => setLocationId(event.target.value)}>
										<option value=''>Select a business</option>
										{availableBusinesses.map((business) => (
											<option
												key={business._id || business.id}
												value={business._id || business.id}>
												{business.name}
											</option>
										))}
									</select>
								</label>
								<label>
									Restaurant happy-hour menu URL
									<input
										required
										type='url'
										placeholder='https://restaurant.example/happy-hour'
										value={url}
										onChange={(event) => setUrl(event.target.value)}
									/>
								</label>
								<button
									type='submit'
									className='btn-primary'
									disabled={busyId === 'add'}>
									{busyId === 'add' ? 'Adding…' : 'Add source'}
								</button>
							</form>
						</div>
					)}

					<details className='menu-monitoring-unmonitored'>
						<summary>{unmonitored.length} venues not monitored · View reasons</summary>
						<ul>
							{unmonitored.map((business) => (
								<li key={business.id}>
									<strong>{business.name}</strong> ·{' '}
									{business.reason || (business.status === 'awaiting_discovery' ? 'Awaiting automatic discovery' : 'No verified source found')}
									{business.website && (
										<>
											{' '}
											·{' '}
											<a
												href={business.website}
												target='_blank'
												rel='noopener noreferrer'>
												Saved website ↗
											</a>
										</>
									)}
								</li>
							))}
						</ul>
					</details>

					<div className='menu-monitoring-list'>
						{monitors.length === 0 && <p>No menu sources have been added yet.</p>}
						{monitors.map((monitor) => {
							const issues = monitor.latestAudit?.issues || [];
							const state = !monitor.active
								? 'Paused'
								: monitor.lastError
									? 'Check failed'
									: !monitor.lastScannedAt
										? 'Awaiting first check'
										: issues.length
											? `${issues.length} discrepancies`
											: 'Up to date';
							return (
								<article
									className='menu-monitoring-card'
									key={monitor.id}>
									<div className='menu-monitoring-card-head'>
										<div>
											<h3 className='menu-monitoring-card-title'>{monitor.businessName}</h3>
											<p className='menu-monitoring-card-address'>{monitor.address}</p>
										</div>
										<span className={`menu-monitoring-status ${monitor.lastError && monitor.active ? 'is-error' : issues.length && monitor.active ? 'has-issues' : ''}`}>
											{state}
										</span>
									</div>
									<div className='menu-monitoring-meta'>
										<span>Last check: {dateText(monitor.lastScannedAt)}</span>
										<span>Last success: {dateText(monitor.lastSuccessfulAt)}</span>
										<a
											href={monitor.url}
											target='_blank'
											rel='noopener noreferrer'>
											Restaurant menu ↗
										</a>
									</div>
									{monitor.lastError && (
										<p className='menu-monitoring-failure'>
											Could not verify the menu: {monitor.lastError}
											{monitor.lastErrorAlertAt ? ` · Alert sent ${dateText(monitor.lastErrorAlertAt)}` : ''}
										</p>
									)}
									{monitor.latestAudit?.stale && !monitor.lastError && <p className='menu-monitoring-failure'>The listing changed after this audit. Waiting for a fresh comparison.</p>}
									{issues.length > 0 && (
										<details>
											<summary>
												Review {issues.length} saved {issues.length === 1 ? 'discrepancy' : 'discrepancies'}{' '}
												{monitor.latestAudit?.alertSentAt ? '· Email sent' : monitor.latestAudit?.alertSkippedReason === 'already_reported' ? '· Already reported' : '· Email pending'}
											</summary>
											<ul>
												{issues.map((issue, index) => (
													<li key={`${issue.type}-${index}`}>
														<strong>{issue.type.replaceAll('_', ' ')}</strong>: VanSippy: {issue.listingValue || '—'} · Restaurant: {issue.sourceValue || '—'}
														{issue.sourceEvidence && <small>Source evidence: {issue.sourceEvidence}</small>}
													</li>
												))}
											</ul>
										</details>
									)}
									<button
										type='button'
										className='menu-monitoring-toggle'
										disabled={busyId === monitor.id}
										onClick={() => toggleMonitor(monitor)}>
										{monitor.active ? 'Pause checks' : 'Resume checks'}
									</button>
								</article>
							);
						})}
					</div>
				</>
			)}
		</section>
	);
}

export default MenuMonitoring;
