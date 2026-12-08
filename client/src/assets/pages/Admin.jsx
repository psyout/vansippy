import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiActivity, FiArrowLeft, FiExternalLink, FiEye, FiEyeOff, FiLogOut, FiMapPin, FiPlus, FiSearch, FiTrash2 } from 'react-icons/fi';
import './Admin.scss';
import { authenticatedFetch, signOut } from '../../utils/auth';
import MenuMonitoring from './MenuMonitoring';

const endpoint = (process.env.REACT_APP_SERVER_URL || '') + '/api/locations';

function Admin() {
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [section, setSection] = useState('businesses');
  const [query, setQuery] = useState('');
  const [visibility, setVisibility] = useState('active');
  const [displayLimit, setDisplayLimit] = useState(20);
  const [busyId, setBusyId] = useState('');
  const [deleting, setDeleting] = useState(null);
  const [deleteText, setDeleteText] = useState('');
  const [visibilityAvailable, setVisibilityAvailable] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    setLoggingOut(true);
    setError('');
    try {
      await signOut();
      navigate('/business-login', { replace: true });
    } catch (caught) {
      setError(caught.message || 'Could not log out.');
      setLoggingOut(false);
    }
  };

  const fetchBusinesses = async () => {
    try {
      let response = await authenticatedFetch(endpoint + '/admin');
      let result = await response.json();
      if (response.status === 400 && result.message === 'Invalid ID format') {
        response = await authenticatedFetch(endpoint);
        result = await response.json();
        setVisibilityAvailable(false);
      } else {
        setVisibilityAvailable(true);
      }
      if (!response.ok) throw new Error(result.message || 'Could not load businesses.');
      setBusinesses(result.data || []);
      setError('');
    } catch (caught) {
      setError(caught.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchBusinesses(); }, []);

  const hiddenCount = businesses.filter((business) => business.isHidden).length;
  const visibleBusinesses = useMemo(() => businesses.filter((business) => {
    const matchesVisibility = visibility === 'all' || (visibility === 'hidden' ? business.isHidden : !business.isHidden);
    const haystack = [business.name, business.address, business.city, business.category].join(' ').toLowerCase();
    return matchesVisibility && haystack.includes(query.trim().toLowerCase());
  }), [businesses, query, visibility]);

  const changeVisibility = async (business) => {
    if (!visibilityAvailable) {
      setError('The Hostinger API update is still pending. Hiding businesses will be available after it is deployed.');
      return;
    }
    const id = business._id || business.id;
    setBusyId(id);
    setNotice('');
    try {
      const response = await authenticatedFetch(endpoint + '/' + id + '/visibility', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isHidden: !business.isHidden }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Could not change visibility.');
      setBusinesses((current) => current.map((item) => (item._id || item.id) === id ? { ...item, isHidden: !business.isHidden } : item));
      setNotice(business.isHidden
        ? business.name + ' is visible again. Resume its menu checks from Menu Monitoring if needed.'
        : business.name + ' is hidden from the map and its menu checks are paused.');
    } catch (caught) { setError(caught.message); }
    finally { setBusyId(''); }
  };

  const deleteBusiness = async () => {
    if (!deleting || deleteText !== deleting.name) return;
    const id = deleting._id || deleting.id;
    setBusyId(id);
    setNotice('');
    try {
      const response = await authenticatedFetch(endpoint + '/' + id, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Could not delete the business.');
      setBusinesses((current) => current.filter((item) => (item._id || item.id) !== id));
      setDeleting(null);
      setDeleteText('');
      setNotice(deleting.name + ' and its saved menu checks were deleted.');
    } catch (caught) { setError(caught.message); }
    finally { setBusyId(''); }
  };

  return (
    <div className='admin-shell'>
      <aside className='admin-sidebar'>
        <div className='admin-brand'><span className='admin-brand-mark'>V</span><span><strong>VanSippy</strong><small>Operations</small></span><button type='button' className='admin-mobile-logout' onClick={handleLogout} disabled={loggingOut}><FiLogOut /> Log out</button></div>
        <div className='admin-nav-label'>WORKSPACE</div>
        <nav aria-label='Admin sections' className='admin-navigation'>
          <button type='button' className={section === 'businesses' ? 'is-current' : ''} onClick={() => setSection('businesses')}><FiMapPin /> Businesses <span>{businesses.length}</span></button>
          <button type='button' className={section === 'menus' ? 'is-current' : ''} onClick={() => setSection('menus')}><FiActivity /> Menu monitoring</button>
        </nav>
        <div className='admin-sidebar-footer'><span className='admin-online-dot' /> Admin workspace<button type='button' onClick={() => navigate('/')}><FiArrowLeft /> Back to VanSippy</button><button type='button' onClick={handleLogout} disabled={loggingOut}><FiLogOut /> {loggingOut ? 'Logging out…' : 'Log out'}</button></div>
      </aside>
      <main className='admin-main'>
        <div className='admin-topbar'><span>Workspace <span className='admin-topbar-divider'>/</span> {section === 'businesses' ? 'Businesses' : 'Menu monitoring'}</span><span className='admin-topbar-label'>VANSIPPY ADMIN</span></div>
        {error && <div className='admin-message is-error' role='alert'>{error}<button type='button' onClick={() => setError('')}>Dismiss</button></div>}
        {notice && <div className='admin-message is-success' role='status'>{notice}<button type='button' onClick={() => setNotice('')}>Dismiss</button></div>}
        {section === 'menus' ? <MenuMonitoring businesses={businesses.filter((business) => !business.isHidden)} /> : <>
          <header className='admin-page-header'><div><span className='admin-kicker'>VENUE DIRECTORY</span><h1>Businesses</h1><p>Keep the public venue list accurate.</p></div><button type='button' className='btn-primary' onClick={() => navigate('/add-location')}><FiPlus /> Add business</button></header>
          <div className='admin-overview'><div><span>Published</span><strong>{businesses.length - hiddenCount}</strong><small>Visible on VanSippy</small></div><div><span>Hidden</span><strong>{hiddenCount}</strong><small>Off the map and paused</small></div><div><span>Total records</span><strong>{businesses.length}</strong><small>Including hidden venues</small></div></div>
          <section className='admin-directory'>
            <div className='admin-directory-head'><div><h2>All venues</h2><p>{visibleBusinesses.length} {visibleBusinesses.length === 1 ? 'business' : 'businesses'} in this view</p></div></div>
            {!visibilityAvailable && <p className='admin-api-notice'>Hide and delete will be available when the Hostinger API update is published.</p>}
            <div className='admin-toolbar'><label className='admin-search'><FiSearch /><input aria-label='Search businesses' type='search' placeholder='Search name or address…' value={query} onChange={(event) => { setQuery(event.target.value); setDisplayLimit(20); }} /></label><div className='admin-segments' role='group' aria-label='Filter businesses'><button type='button' className={visibility === 'active' ? 'is-selected' : ''} onClick={() => { setVisibility('active'); setDisplayLimit(20); }}>Published</button><button type='button' className={visibility === 'hidden' ? 'is-selected' : ''} onClick={() => { setVisibility('hidden'); setDisplayLimit(20); }}>Hidden {hiddenCount > 0 && <span>{hiddenCount}</span>}</button><button type='button' className={visibility === 'all' ? 'is-selected' : ''} onClick={() => { setVisibility('all'); setDisplayLimit(20); }}>All</button></div></div>
            {loading ? <p className='admin-empty'>Loading businesses…</p> : visibleBusinesses.length === 0 ? <p className='admin-empty'>No businesses match this view.</p> : <div className='admin-table-wrap'><table className='admin-table'><thead><tr><th>Business</th><th>Location</th><th>Status</th><th>Website</th><th>Actions</th></tr></thead><tbody>{visibleBusinesses.slice(0, displayLimit).map((business) => { const id = business._id || business.id; return <tr key={id}><td data-label='Business'><div className='admin-business-cell'><span className='admin-business-avatar'>{business.name?.slice(0, 1).toUpperCase() || 'V'}</span><span><strong>{business.name}</strong><small>{business.category || 'Business'}</small></span></div></td><td data-label='Location'><strong>{business.address}</strong><small>{business.city || 'Vancouver'}</small></td><td data-label='Status'><span className={'admin-status ' + (business.isHidden ? 'is-hidden' : '')}><span />{business.isHidden ? 'Hidden' : 'Published'}</span></td><td data-label='Website'>{business.website ? <a href={business.website} target='_blank' rel='noopener noreferrer'>Open site <FiExternalLink /></a> : <span className='admin-muted'>No website</span>}</td><td data-label='Actions'><div className='admin-row-actions'><button type='button' className='admin-edit-action' onClick={() => navigate('/edit-business/' + id)}>Edit</button><button type='button' disabled={busyId === id || !visibilityAvailable} title={business.isHidden ? 'Show on VanSippy' : 'Hide from VanSippy'} onClick={() => changeVisibility(business)}>{business.isHidden ? <FiEye /> : <FiEyeOff />} <span>{business.isHidden ? 'Show' : 'Hide'}</span></button><button type='button' className='admin-delete-action' disabled={!visibilityAvailable} title='Delete permanently' onClick={() => { setDeleting(business); setDeleteText(''); }}><FiTrash2 /><span>Delete</span></button></div></td></tr>; })}</tbody></table></div>}
            {visibleBusinesses.length > displayLimit && <button type='button' className='admin-show-more' onClick={() => setDisplayLimit((count) => count + 20)}>Show 20 more businesses</button>}
          </section>
        </>}
      </main>
      {deleting && <div className='admin-modal-backdrop' onMouseDown={(event) => { if (event.target === event.currentTarget && !busyId) setDeleting(null); }}><div className='admin-modal' role='dialog' aria-modal='true' aria-labelledby='admin-delete-title'><span className='admin-modal-icon'><FiTrash2 /></span><h2 id='admin-delete-title'>Delete {deleting.name}?</h2><p>This permanently removes the business, its menu source, and saved menu checks. This cannot be undone. If the venue may reopen, use <strong>Hide</strong> instead.</p><label>Type <strong>{deleting.name}</strong> to confirm<input autoFocus value={deleteText} onChange={(event) => setDeleteText(event.target.value)} /></label><div className='admin-modal-actions'><button type='button' className='btn-secondary' disabled={Boolean(busyId)} onClick={() => setDeleting(null)}>Cancel</button><button type='button' className='admin-confirm-delete' disabled={deleteText !== deleting.name || Boolean(busyId)} onClick={deleteBusiness}>{busyId ? 'Deleting…' : 'Delete permanently'}</button></div></div></div>}
    </div>
  );
}

export default Admin;
