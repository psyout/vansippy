import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { authenticatedFetch } from '../../utils/auth';
import './MenuMonitoring.scss';
import { FiActivity, FiArrowUpRight, FiExternalLink, FiPlay, FiSearch, FiSettings } from 'react-icons/fi';

const apiUrl = `${process.env.REACT_APP_SERVER_URL}/api/menu-monitors`;
const dateText = (value) => (value ? new Date(value).toLocaleString() : 'Never');
const issueText = (issue) => {
	if (issue.type === 'hours_mismatch') return `Update happy-hour hours: ${issue.listingValue} → ${issue.sourceValue}`;
	if (issue.type === 'price_mismatch') return `Review price: ${issue.listingValue} → ${issue.sourceValue}`;
	if (issue.type === 'item_missing_from_listing') return `Review adding: ${issue.sourceValue}`;
	return `Review: ${issue.listingValue || issue.sourceValue}`;
};
const eventText = (event) => ({ matched: 'Checked', needs_review: 'Needs review', failed: 'Failed', source_found: 'Source found', source_needed: 'Source needed' })[event.status] || event.status;

function MenuMonitoring({ businesses }) {
	const [data, setData] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [busyId, setBusyId] = useState('');
	const [locationId, setLocationId] = useState('');
	const [url, setUrl] = useState('');
	const [showSetup, setShowSetup] = useState(false);
	const [filter, setFilter] = useState('attention');
	const [monitorQuery, setMonitorQuery] = useState('');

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
		const timer = window.setInterval(() => {
			if (document.visibilityState === 'visible') refresh();
		}, 15000);
		return () => window.clearInterval(timer);
	}, [refresh]);

	const monitors = data?.monitors || [];
	const active = monitors.filter((monitor) => monitor.active);
	const monitoredIds = useMemo(() => new Set(active.map((monitor) => monitor.locationId)), [active]);
	const availableBusinesses = businesses.filter((business) => !monitoredIds.has(String(business._id || business.id)));
	const unmonitored = data?.unmonitored || [];
	const failures = active.filter((monitor) => monitor.lastError).length;
	const discrepancies = active.filter((monitor) => !monitor.lastError && monitor.latestAudit?.issues?.length).length;
	const runs = data?.runs || [];
	const currentRun = runs.find((run) => run.status === 'running');
	const latestRun = runs[0];
	const attentionCount = active.filter((monitor) => monitor.lastError || monitor.latestAudit?.stale || monitor.latestAudit?.issues?.length).length;
	const visibleMonitors = [...monitors]
		.filter(
			(monitor) =>
				(filter === 'all' ||
					(filter === 'attention' && monitor.active && (monitor.lastError || monitor.latestAudit?.stale || monitor.latestAudit?.issues?.length)) ||
					(filter === 'failed' && monitor.active && monitor.lastError)) &&
				monitor.businessName.toLowerCase().includes(monitorQuery.trim().toLowerCase()),
		)
		.sort(
			(left, right) =>
				Number(Boolean(right.lastError)) - Number(Boolean(left.lastError)) ||
				(right.latestAudit?.issues?.length || 0) - (left.latestAudit?.issues?.length || 0) ||
				left.businessName.localeCompare(right.businessName),
		);

	const startScan = async (monitorId = null) => {
		setBusyId(monitorId || 'scan');
		try {
			const response = await authenticatedFetch(`${apiUrl}/scan`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(monitorId ? { monitorId } : {}),
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.message || 'Could not start the menu check.');
			await refresh();
		} catch (caught) {
			setError(caught.message);
		} finally {
			setBusyId('');
		}
	};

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
					<span className='menu-monitoring-eyebrow'>AUTOMATED QUALITY CONTROL</span>
					<h1 className='menu-monitoring-title'>Menu monitoring</h1>
					<p>Follow each scan, review proposed changes, and keep listings accurate.</p>
				</div>
				<div className='menu-monitoring-heading-actions'>
					<button
						type='button'
						className='menu-monitoring-secondary'
						onClick={() => setShowSetup(!showSetup)}>
						<FiSettings /> {showSetup ? 'Close sources' : 'Manage sources'}
					</button>
					<button
						type='button'
						className='btn-primary'
						disabled={Boolean(currentRun) || busyId === 'scan'}
						onClick={() => startScan()}>
						<FiPlay /> {currentRun ? 'Checks running…' : busyId === 'scan' ? 'Starting…' : 'Run checks now'}
					</button>
				</div>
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
						<div className='is-coverage'>
							<strong>
								{monitoredIds.size} / {data?.totalLocations || 0}
							</strong>
							<span>venues with menu sources</span>
						</div>
						<div className='is-review'>
							<strong>{discrepancies}</strong>
							<span>venues needing review</span>
						</div>
						<div className='is-failures'>
							<strong>{failures}</strong>
							<span>checks needing attention</span>
						</div>
						<div className='is-sources'>
							<strong>{unmonitored.length}</strong>
							<span>venues needing a source</span>
						</div>
					</div>

					<div className='menu-monitoring-workspace'>
						<section
							className='menu-monitoring-run'
							aria-live='polite'>
							<div className='menu-monitoring-run-heading'>
								<div>
									<span className='menu-monitoring-eyebrow'>
										<FiActivity /> SCAN ACTIVITY
									</span>
									<h2>{currentRun ? 'Checking restaurant menus now' : latestRun ? `Last scan: ${latestRun.status.replaceAll('_', ' ')}` : 'Ready for the next scan'}</h2>
									<p>
										{currentRun
											? `Currently checking ${currentRun.currentBusiness || 'menu sources'} · ${currentRun.checked + currentRun.failed} of ${currentRun.total || '…'} venues finished`
											: latestRun
												? `${dateText(latestRun.startedAt)} · ${latestRun.checked} checked · ${latestRun.needsReview} needing review · ${latestRun.failed} failed`
												: 'The daily Hostinger job checks monitored venues. Start a check to watch its progress here.'}
									</p>
								</div>
								{currentRun && <span className='menu-monitoring-live'>● Live</span>}
							</div>
							{currentRun && (
								<progress
									max={Math.max(currentRun.total, 1)}
									value={currentRun.checked + currentRun.failed}
									aria-label='Menu scan progress'
								/>
							)}
							{latestRun?.error && <p className='menu-monitoring-failure'>{latestRun.error}</p>}
							{latestRun?.events?.length > 0 && (
								<details
									className='menu-monitoring-activity'
									open={Boolean(currentRun)}>
									<summary>Recent activity ({latestRun.events.length})</summary>
									<ol>
										{[...latestRun.events]
											.reverse()
											.slice(0, 12)
											.map((event, index) => (
												<li key={`${event.name}-${event.at}-${index}`}>
													<span className={`menu-monitoring-event-dot is-${event.status}`} />
													<span>
														<strong>{event.name}</strong>
														<small>
															{eventText(event.status)} · {event.detail}
														</small>
													</span>
													<time>{new Date(event.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
												</li>
											))}
									</ol>
								</details>
							)}
							{runs.length > 1 && (
								<details className='menu-monitoring-history'>
									<summary>Previous runs</summary>
									<ul>
										{runs.slice(1, 7).map((run) => (
											<li key={run.id}>
												<span>
													{dateText(run.startedAt)} · {run.trigger === 'scheduled' ? 'Daily' : 'Manual'}
												</span>
												<strong>
													{run.checked} checked · {run.needsReview} to review · {run.failed} failed
												</strong>
											</li>
										))}
									</ul>
								</details>
							)}
						</section>
						<section
							className='menu-monitoring-trends'
							aria-label='Recent scan history'>
							<div className='menu-monitoring-trends-heading'>
								<span className='menu-monitoring-eyebrow'>SCAN HISTORY</span>
								<h2>Recent checks</h2>
								<p>Venues checked in each run</p>
							</div>
							{runs.length ? (
								<div className='menu-monitoring-bars'>
									{[...runs]
										.slice(0, 7)
										.reverse()
										.map((run) => {
											const height = Math.max(8, Math.round((run.checked / Math.max(1, ...runs.map((item) => item.checked))) * 100));
											return (
												<div
													className='menu-monitoring-bar-column'
													key={run.id}
													title={dateText(run.startedAt) + ': ' + run.checked + ' checked, ' + run.failed + ' failed'}>
													<span className='menu-monitoring-bar-track'>
														<span
															className='menu-monitoring-bar'
															style={{ height: height + '%' }}
														/>
													</span>
													<small>{new Date(run.startedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}</small>
												</div>
											);
										})}
								</div>
							) : (
								<p className='menu-monitoring-trends-empty'>Scan history will appear after the first run.</p>
							)}
							<div className='menu-monitoring-trends-foot'>
								<span>
									<i /> Checked
								</span>
								<strong>{runs.reduce((sum, run) => sum + run.checked, 0)} total across recent runs</strong>
							</div>
						</section>
					</div>

					{showSetup && (
						<div className='menu-monitoring-setup'>
							<div className='menu-monitoring-setup-intro'>
								<span className='menu-monitoring-eyebrow'>MENU SOURCES</span>
								<h2>Set a menu source</h2>
								<p>Link the official happy-hour menu when automatic discovery cannot find it.</p>
							</div>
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
									<span>
										<strong>{business.name}</strong>
										<small>{business.reason || (business.status === 'awaiting_discovery' ? 'Awaiting automatic discovery' : 'No verified source found')}</small>
									</span>
									{business.website && (
										<a
											className='menu-monitoring-site-icon'
											href={business.website}
											target='_blank'
											rel='noopener noreferrer'
											aria-label={`Open saved website for ${business.name}`}
											title='Open saved website'>
											<FiExternalLink aria-hidden='true' />
										</a>
									)}
								</li>
							))}
						</ul>
					</details>

					<div className='menu-monitoring-section-heading'>
						<div>
							<span className='menu-monitoring-eyebrow'>VENUE REVIEWS</span>
							<h2>What needs your attention</h2>
							<p>Only proposed updates and failed checks require action.</p>
						</div>
						<div
							className='menu-monitoring-filters'
							role='group'
							aria-label='Filter menu checks'>
							<button
								type='button'
								className={filter === 'attention' ? 'is-active' : ''}
								onClick={() => setFilter('attention')}>
								Needs attention ({attentionCount})
							</button>
							<button
								type='button'
								className={filter === 'all' ? 'is-active' : ''}
								onClick={() => setFilter('all')}>
								All ({monitors.length})
							</button>
							<button
								type='button'
								className={filter === 'failed' ? 'is-active' : ''}
								onClick={() => setFilter('failed')}>
								Failed ({failures})
							</button>
						</div>
					</div>
					<label className='menu-monitoring-search'>
						<FiSearch />
						<input
							type='search'
							value={monitorQuery}
							onChange={(event) => setMonitorQuery(event.target.value)}
							placeholder='Find a monitored business…'
							aria-label='Search monitored businesses'
						/>
						<span>{visibleMonitors.length} venues</span>
					</label>
					<div className='menu-monitoring-list'>
						{monitors.length === 0 && <p>No menu sources have been added yet.</p>}
						{monitors.length > 0 && visibleMonitors.length === 0 && (
							<p className='menu-monitoring-empty'>
								{monitorQuery ? 'No venues match your search.' : 'Nothing needs attention in this view. The daily checks will keep running.'}
							</p>
						)}
						{visibleMonitors.map((monitor) => {
							const issues = monitor.latestAudit?.issues || [];
							const state = !monitor.active
								? 'Paused'
								: monitor.lastError
									? 'Could not check'
									: !monitor.lastScannedAt
										? 'Waiting for first check'
										: monitor.latestAudit?.stale
											? 'Recheck needed'
											: issues.length
												? `${issues.length} discrepancies`
												: 'No proposed updates';
							return (
								<article
									className='menu-monitoring-card'
									key={monitor.id}>
									<div className='menu-monitoring-card-head'>
										<div>
											<h3 className='menu-monitoring-card-title'>{monitor.businessName}</h3>
											<p className='menu-monitoring-card-address'>{monitor.address}</p>
										</div>
										<span
											className={`menu-monitoring-status ${monitor.lastError && monitor.active ? 'is-error' : (issues.length || monitor.latestAudit?.stale) && monitor.active ? 'has-issues' : ''}`}>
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
											Restaurant menu <FiArrowUpRight />
										</a>
									</div>
									{monitor.lastError && <p className='menu-monitoring-failure'>Source check failed: {monitor.lastError.replace(/^Menu source returned /i, '')}</p>}
									{issues.length > 0 && (
										<details className='menu-monitoring-findings'>
											<summary>
												Review {issues.length} suggested {issues.length === 1 ? 'update' : 'updates'}{' '}
												{monitor.latestAudit?.alertSentAt
													? '· Email sent'
													: monitor.latestAudit?.alertSkippedReason === 'already_reported'
														? '· Already reported'
														: '· Email pending'}
											</summary>
											<ul>
												{issues.map((issue, index) => (
													<li key={`${issue.type}-${index}`}>
														<strong>{issueText(issue)}</strong>
														{issue.sourceEvidence && <small>Restaurant menu says: {issue.sourceEvidence}</small>}
													</li>
												))}
											</ul>
										</details>
									)}
									<div className='menu-monitoring-card-actions'>
										<button
											type='button'
											disabled={Boolean(currentRun) || Boolean(busyId) || !monitor.active}
											onClick={() => startScan(monitor.id)}>
											Check this venue now
										</button>
										<button
											type='button'
											className='menu-monitoring-toggle'
											disabled={busyId === monitor.id}
											onClick={() => toggleMonitor(monitor)}>
											{monitor.active ? 'Pause checks' : 'Resume checks'}
										</button>
									</div>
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
