import { Fragment, useEffect, useRef, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const VERIFICATION_LOCATIONS = ['Horana','Katunayaka','Pallekelle','Koggala','Mawathagama','Polgahawela','Seethawaka','CVT','Thulhiriya (MAS Fabric Park)'];
const DOCUMENT_TYPES = ['B/L', 'Invoice', 'Packing List', 'Certificate of Origin', 'Import Permit', 'Other'];
const formatRequestReference = (id) => `TS-${String(id).padStart(6, '0')}`;

function BrandMark({ light = false }) {
  return (
    <div className={`brand ${light ? 'brand-light' : ''}`}>
      <span className="brand-icon" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M5 10.5 16 5l11 5.5v11L16 27 5 21.5v-11Z" stroke="currentColor" strokeWidth="1.7" />
          <path d="m5.5 10.8 10.5 5.4 10.5-5.4M16 16.2V27M10.6 8l10.8 5.6" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="16" cy="16" r="2.2" fill="currentColor" />
        </svg>
      </span>
      <span className="brand-name">TempStore - BOI<span>.</span></span>
    </div>
  );
}

function EyeIcon({ visible }) {
  return visible ? (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.7 2.7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /><path d="M9.9 5.3A10.8 10.8 0 0 1 12 5c5.2 0 8.5 4.4 9.3 6-.3.7-1.2 2-2.6 3.3M6.2 6.2C4.3 7.5 3.1 9.5 2.7 11c.8 1.6 4.1 6 9.3 6 1 0 2-.2 2.8-.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.7 12s3.1-6 9.3-6 9.3 6 9.3 6-3.1 6-9.3 6-9.3-6-9.3-6Z" stroke="currentColor" strokeWidth="1.7" /><circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.7" /></svg>
  );
}

function MaterialIcon({ name, className = '' }) {
  return <span className={`material-symbols-outlined ${className}`}>{name}</span>;
}

function WarehouseIllustration() {
  return (
    <div className="visual-stage" aria-hidden="true">
      <div className="orbit orbit-one" />
      <div className="orbit orbit-two" />
      <div className="dot dot-one" />
      <div className="dot dot-two" />
      <div className="warehouse-card">
        <div className="warehouse-topline"><span>YOUR INVENTORY</span><span className="live-indicator"><i /> LIVE</span></div>
        <div className="warehouse-graphic">
          <div className="shelf shelf-back"><b /><b /><b /><b /><b /><b /></div>
          <div className="shelf shelf-front"><b /><b /><b /><b /><b /><b /></div>
          <div className="warehouse-floor" />   
          <div className="scan-line" />
        </div>
        <div className="warehouse-footer"><span><i className="tiny-dot" /> Storage secured</span><strong>24 / 7</strong></div>
      </div>
      <div className="float-card float-card-top"><span className="float-icon mint"><MaterialIcon name="check" /></span><span><b>All systems secure</b><small>Updated just now</small></span></div>
      <div className="float-card float-card-bottom"><span className="float-icon peach"><MaterialIcon name="north_east" /></span><span><b>Storage overview</b><small>Everything in one place</small></span></div>
      <div className="stage-caption"><span>BUILT FOR BETTER STORAGE</span><span className="caption-line" /></div>
    </div>
  );
}

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    ...options,
    headers: options.body instanceof FormData
      ? options.headers
      : { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const details = Array.isArray(data.details) ? ` ${data.details.join(' ')}` : '';
    throw new Error(`${data.error || `Request failed (${response.status})`}${details}`);
  }
  return data;
}

function NotificationBell({ notifications, onMarkRead }) {
  const [open, setOpen] = useState(false);
  const unreadCount = notifications.filter((item) => !item.is_read).length;

  return (
    <div className="notification-wrapper">
      <button type="button" className="notification-button" onClick={() => setOpen((current) => !current)} aria-label="Notifications">
        <MaterialIcon name="notifications" />
        {unreadCount > 0 && <span className="notification-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>

      {open && (
        <div className="notification-panel" role="dialog" aria-label="Notifications panel">
          <div className="notification-header">
            <b>Notifications</b>
            <span>{unreadCount} unread</span>
          </div>

          {notifications.length === 0 ? (
            <div className="notification-empty">No notifications yet.</div>
          ) : (
            <ul className="notification-list">
              {notifications.slice(0, 6).map((notification) => (
                <li
                  key={notification.id}
                  className={`notification-item ${notification.is_read ? 'read' : 'unread'}`}
                  onClick={() => {
                    if (!notification.is_read) onMarkRead(notification.id);
                    setOpen(false);
                  }}
                >
                  <strong>{notification.title}</strong>
                  <p>{notification.message}</p>
                  <small>{new Date(notification.created_at).toLocaleString()}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Dashboard({ user, onSignOut, notifications, onMarkNotificationRead }) {
  const [records, setRecords] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminTab, setAdminTab] = useState('submissions');
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'company', company_name: '' });
  const [editingUserId, setEditingUserId] = useState(null);
  const [editingUser, setEditingUser] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [downloadLinks, setDownloadLinks] = useState({});
  const [files, setFiles] = useState([]);
  const [reportRows, setReportRows] = useState([]);
  const [reportSort, setReportSort] = useState('time');
  const [reportOrder, setReportOrder] = useState('desc');
  const [reportCompany, setReportCompany] = useState('');
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [expandedReportId, setExpandedReportId] = useState(null);
  const fileInputRef = useRef(null);

  const role = user.role;
  const roleLabel = role?.replaceAll('_', ' ') || 'member';
  const isReportRole = role === 'admin' || role === 'final_officer';

  async function loadApprovedReport(nextSort = reportSort, nextOrder = reportOrder, filters = {}) {
    if (!isReportRole) return;
    setReportLoading(true);
    try {
      const params = new URLSearchParams({ sortBy: nextSort, order: nextOrder });
      const company = filters.company ?? reportCompany;
      const from = filters.from ?? reportFrom;
      const to = filters.to ?? reportTo;
      if (company.trim()) params.set('company', company.trim());
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const rows = await apiRequest(`/reports/approved?${params.toString()}`);
      setReportRows(rows);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setReportLoading(false);
    }
  }

  const reload = async () => {
    setLoading(true);
    setError('');
    try {
      if (role === 'company') {
        setRecords(await apiRequest('/submissions/mine'));
      } else if (role === 'first_officer') {
        const [queue, finalOfficers] = await Promise.all([
          apiRequest('/submissions/queue'),
          apiRequest('/officers/final'),
        ]);
        setRecords(queue);
        setOfficers(finalOfficers);
      } else if (role === 'final_officer') {
        setRecords(await apiRequest('/submissions/assigned-to-me'));
      } else if (role === 'admin') {
        const [users, submissions] = await Promise.all([
          apiRequest('/admin/users'),
          apiRequest('/admin/submissions'),
        ]);
        setAdminUsers(users);
        setOfficers(users.filter((account) => account.role === 'final_officer'));
        setRecords(submissions);
      }
      if (isReportRole) {
        await loadApprovedReport(reportSort, reportOrder);
      }    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { reload(); }, [role]);

  async function submitRequest(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusyId('new');
    setError('');
    setNotice('');
    try {
      if (files.length > 10) throw new Error('You can upload no more than 10 documents.');
      if (files.some((file) => file.size > 5 * 1024 * 1024)) throw new Error('Each document must be 5 MB or smaller.');
      if (files.some((file) => !/\.(pdf|png|jpe?g)$/i.test(file.name))) throw new Error('Upload PDF, PNG, or JPEG documents only.');
      const body = new FormData(form);
      const startDate = new Date(`${body.get('storage_start_date')}T00:00:00`);
      const endDate = new Date(`${body.get('storage_end_date')}T00:00:00`);
      if (endDate < startDate) {
        setError('The storage end date must be on or after the start date.');
        setBusyId(null);
        return;
      }
      const storageDays = Math.max(1, Math.ceil((endDate - startDate) / 86400000) + 1);
      body.set('goods_description', body.get('description_of_goods'));
      body.set('storage_duration_days', String(storageDays));
      body.delete('documents');
      Array.from(files).slice(0, 10).forEach((file) => body.append('documents', file));
      await apiRequest('/submissions', { method: 'POST', body });
      setFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      form.reset();
      setNotice('Your storage request has been submitted.');
      await reload();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  async function assignSubmission(event, submissionId) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusyId(submissionId);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/submissions/${submissionId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ final_officer_id: form.get('final_officer_id'), notes: form.get('notes') }),
      });
      setNotice(`Submission #${submissionId} has been assigned.`);
      await reload();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  async function decideSubmission(event, submissionId, decision) {
    event.preventDefault();
    const notes = new FormData(event.currentTarget.form).get('notes');
    setBusyId(submissionId);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/submissions/${submissionId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes }),
      });
      setNotice(`Submission #${submissionId} ${decision}.`);
      await reload();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  async function prepareDownload(documentId) {
    setError('');
    try {
      const result = await apiRequest(`/submissions/documents/${documentId}/url`);
      setDownloadLinks((current) => ({ ...current, [documentId]: result.url }));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function createManagedUser(event) {
    event.preventDefault();
    setBusyId('create-user');
    setError('');
    setNotice('');
    try {
      await apiRequest('/admin/users', { method: 'POST', body: JSON.stringify(newUser) });
      setNewUser({ name: '', email: '', password: '', role: 'company', company_name: '' });
      setNotice('Account created successfully.');
      await reload();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  function beginEditUser(account) {
    setEditingUserId(account.id);
    setEditingUser({ name: account.name, email: account.email, role: account.role, company_name: account.company_name || '', password: '' });
  }

  async function saveManagedUser(event, accountId) {
    event.preventDefault();
    setBusyId(`user-${accountId}`);
    setError('');
    setNotice('');
    try {
      const payload = { ...editingUser };
      if (!payload.password) delete payload.password;
      await apiRequest(`/admin/users/${accountId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      setEditingUserId(null);
      setNotice('Account updated successfully.');
      await reload();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteManagedUser(account) {
    if (!window.confirm(`Delete ${account.name} (${account.email})? This cannot be undone.`)) return;
    setBusyId(`user-${account.id}`);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/admin/users/${account.id}`, { method: 'DELETE' });
      setNotice('Account deleted.');
      await reload();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  async function downloadApprovedReport() {
    try {
      const params = new URLSearchParams({ sortBy: reportSort, order: reportOrder });
      if (reportCompany.trim()) params.set('company', reportCompany.trim());
      if (reportFrom) params.set('from', reportFrom);
      if (reportTo) params.set('to', reportTo);
      const response = await fetch(`${API_URL}/reports/approved/download?${params.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Unable to download the report.');
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `approved-storage-records-${new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function formatReportDate(value) {
    if (!value) return '—';
    return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  function getReportDaysRemaining(value) {
    if (!value) return '—';
    const endDate = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
    const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    const days = Math.ceil((endDate - today) / 86400000);
    if (days < 0) return `Expired ${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago`;
    if (days === 0) return 'Ends today';
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }

  function getWarehouseLabel(type) {
    if (type === 'boi_approved') return 'BOI-approved';
    if (type === 'non_boi') return 'Non-BOI';
    return '—';
  }

  const heading = {
    company: 'Your storage requests',
    first_officer: 'Review queue',
    final_officer: 'Assigned for your review',
    admin: 'Administration',
  }[role] || 'Workspace';

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <BrandMark />
        <div className="dashboard-account">
          <NotificationBell notifications={notifications} onMarkRead={onMarkNotificationRead} />
          <span className="dashboard-avatar">{user.name?.charAt(0)?.toUpperCase() || 'U'}</span>
          <span className="account-copy"><b>{user.name}</b><small>{roleLabel}</small></span>
          <button type="button" className="signout-button" onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      <section className="dashboard-content">
        <div className="dashboard-welcome">
          <div><div className="eyebrow form-eyebrow">TEMPSTORE · WORKSPACE</div>
            <h1>{heading}</h1>
            <p>Welcome back, {user.name?.split(' ')[0] || 'there'}. Here’s what needs your attention.</p>
          </div>
          <button className="refresh-button" type="button" onClick={reload} disabled={loading} aria-label="Refresh workspace"><MaterialIcon name="refresh" /> <span>Refresh</span></button>
        </div>

        {error && <div className="dashboard-alert dashboard-error" role="alert">{error}</div>}
        {notice && <div className="dashboard-alert dashboard-success" role="status">{notice}</div>}

        {role === 'company' && <section className="storage-approval-card">
          <form className="storage-approval-form" onSubmit={submitRequest}>
            <div className="approval-title"><span>STORAGE APPROVAL</span></div>

            <section className="approval-section company-details">
              <h2>COMPANY DETAILS</h2>
              <div className="approval-grid company-grid">
                <label className="approval-field company-name-field"><span>COMPANY NAME:</span><input name="company_name" required defaultValue={user.company_name || ''} /></label>
                <label className="approval-field tin-field"><span>TIN NUMBER:</span><input name="tin_number" required/></label>
                <label className="approval-field company-address-field"><span>COMPANY ADDRESS:</span><input name="company_address" required /></label>
              </div>
            </section>

            <section className="approval-section warehouse-details">
              <h2>WAREHOUSE DETAILS</h2>
              <div className="warehouse-grid">
                <span className="warehouse-question">WAREHOUSE TYPE</span>
                <div className="warehouse-type-options">
                  <label className="warehouse-option"><span>BOI APPROVED<br />WAREHOUSE</span><input type="radio" name="warehouse_type" value="boi_approved" required /></label>
                  <label className="warehouse-option"><span>NON BOI<br />WAREHOUSE</span><input type="radio" name="warehouse_type" value="non_boi" /></label>
                </div>
                <label className="approval-field warehouse-address-field"><span>WAREHOUSE ADDRESS:</span><input name="warehouse_address" required /></label>
              </div>
            </section>

            <section className="approval-section request-details">
              <h2>STORAGE REQUEST DETAILS</h2>
              <div className="request-sheet-grid">
                <fieldset className="goods-type-field">
                  <legend>TYPE OF GOODS</legend>
                  {['Raw materials', 'Finished goods', 'Machinery and equipment', 'Other'].map((item) => (
                    <label key={item}><input type="checkbox" name="goods_types" value={item} /><span>{item}</span></label>
                  ))}
                  <input className="other-goods-input" aria-label="Other goods details" name="other_goods" />
                </fieldset>

                <label className="approval-field purpose-field"><span>PURPOSE OF REQUEST</span><input name="purpose_of_request" required /></label>
                <label className="approval-field description-field"><span>DESCRIPTION OF GOODS</span><textarea name="description_of_goods" required rows="1" /></label>
                <fieldset className="period-field">
                  <legend>REQUESTED STORAGE PERIOD</legend>
                  <label><span>FROM</span><input type="date" name="storage_start_date" required /></label>
                  <label><span>TO</span><input type="date" name="storage_end_date" required /></label>
                </fieldset>

                <label className="approval-field remarks-field"><span>REMARKS / SPECIAL CONDITIONS</span><textarea name="remarks" rows="1" /></label>
                <label className="approval-field verification-field"><span>VERIFICATION LOCATION</span><select name="verification_location" defaultValue=""><option value="">Select a location</option>{VERIFICATION_LOCATIONS.map((location) => <option key={location} value={location}>{location}</option>)}</select></label>
              </div>
            </section>

            <section className="approval-section document-types-section">
              <h2>SUPPORTING DOCUMENTS INCLUDED</h2>
              <p className="document-types-hint">Select each type of document you are submitting.</p>
              <div className="document-type-options">
                {DOCUMENT_TYPES.map((item) => (
                  <label key={item}><input type="checkbox" name="document_types" value={item} /><span>{item}</span></label>
                ))}
              </div>
              <label className="approval-field other-document-field"><span>OTHER DOCUMENT (IF APPLICABLE)</span><input name="other_document_type" placeholder="Specify other document" /></label>
            </section>

            <div className="approval-form-footer">
              <label className="approval-attachment">Attach supporting documents <small>Up to 10 PDF, PNG, or JPEG files, 5 MB each</small><input ref={fileInputRef} id="documents" name="documents" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" multiple onChange={(event) => setFiles(Array.from(event.target.files || []))} />
                {files.length > 0 && <span className="approval-selected-files">{files.length === 1 ? files[0].name : `${files.length} files selected`} <button type="button" onClick={() => { setFiles([]); if (fileInputRef.current) fileInputRef.current.value = ''; }}>Clear</button></span>}
              </label>
              <button className="primary-action approval-submit" type="submit" disabled={busyId === 'new'}>{busyId === 'new' ? 'Submitting…' : 'Submit for approval'} <MaterialIcon name="north_east" className="action-icon" /></button>
            </div>
          </form>
        </section>}

        {role === 'admin' && <section className="dashboard-card admin-console">
          <div className="admin-tabs" role="tablist" aria-label="Admin console sections">
            <button type="button" role="tab" aria-selected={adminTab === 'submissions'} className={adminTab === 'submissions' ? 'active' : ''} onClick={() => setAdminTab('submissions')}>Submissions <span>{records.length}</span></button>
            <button type="button" role="tab" aria-selected={adminTab === 'users'} className={adminTab === 'users' ? 'active' : ''} onClick={() => setAdminTab('users')}>User accounts <span>{adminUsers.length}</span></button>
          </div>

          {adminTab === 'users' ? <div className="admin-section">
            <div className="card-heading admin-section-heading"><div><span className="card-kicker">ACCOUNT MANAGEMENT</span><h2>Create an account</h2><p>Issue a company or staff login. Passwords are securely hashed before storage.</p></div></div>
            <form className="admin-create-form" onSubmit={createManagedUser}>
              <label>Full name<input name="name" required value={newUser.name} onChange={(event) => setNewUser({ ...newUser, name: event.target.value })} /></label>
              <label>Email<input name="email" required type="email" value={newUser.email} onChange={(event) => setNewUser({ ...newUser, email: event.target.value })} /></label>
              <label>Temporary password<input name="password" required type="password" minLength="8" autoComplete="new-password" value={newUser.password} onChange={(event) => setNewUser({ ...newUser, password: event.target.value })} /></label>
              <label>Role<select name="role" value={newUser.role} onChange={(event) => setNewUser({ ...newUser, role: event.target.value })}><option value="company">Company</option><option value="first_officer">First officer</option><option value="final_officer">Final officer</option><option value="admin">Admin</option></select></label>
              {newUser.role === 'company' && <label>Company name<input name="company_name" value={newUser.company_name} onChange={(event) => setNewUser({ ...newUser, company_name: event.target.value })} /></label>}
              <button className="primary-action" type="submit" disabled={busyId === 'create-user'}>{busyId === 'create-user' ? 'Creating…' : 'Create account'} <MaterialIcon name="add" className="action-icon" /></button>
            </form>

            <div className="admin-table-heading"><div><span className="card-kicker">ALL USERS</span><h2>Manage accounts</h2></div><span className="count-badge">{adminUsers.length}</span></div>
            {loading ? <div className="empty-state">Loading accounts…</div> : adminUsers.length === 0 ? <div className="empty-state compact-empty">No accounts found.</div> : <div className="managed-users-list">
              {adminUsers.map((account) => editingUserId === account.id ? <form className="managed-user-edit" key={account.id} onSubmit={(event) => saveManagedUser(event, account.id)}>
                <div className="managed-user-edit-title"><b>Edit {account.name}</b><button type="button" className="text-action" onClick={() => setEditingUserId(null)}>Cancel</button></div>
                <div className="admin-create-form edit-user-fields">
                  <label>Name<input name="name" required value={editingUser.name} onChange={(event) => setEditingUser({ ...editingUser, name: event.target.value })} /></label>
                  <label>Email<input name="email" required type="email" value={editingUser.email} onChange={(event) => setEditingUser({ ...editingUser, email: event.target.value })} /></label>
                  <label>Role<select name="role" value={editingUser.role} onChange={(event) => setEditingUser({ ...editingUser, role: event.target.value })}><option value="company">Company</option><option value="first_officer">First officer</option><option value="final_officer">Final officer</option><option value="admin">Admin</option></select></label>
                  {editingUser.role === 'company' && <label>Company<input name="company_name" value={editingUser.company_name} onChange={(event) => setEditingUser({ ...editingUser, company_name: event.target.value })} /></label>}
                  <label>Reset password (optional)<input name="password" type="password" minLength="8" autoComplete="new-password" placeholder="Leave blank to keep current" value={editingUser.password} onChange={(event) => setEditingUser({ ...editingUser, password: event.target.value })} /><small>Resetting it requires the user to choose a new password at next sign-in.</small></label>
                  <button className="primary-action" type="submit" disabled={busyId === `user-${account.id}`}>Save changes</button>
                </div>
              </form> : <article className="managed-user-row" key={account.id}>
                <span className="dashboard-avatar">{account.name?.charAt(0)?.toUpperCase()}</span>
                <span className="managed-user-info"><b>{account.name}</b><small>{account.email}{account.company_name ? ` · ${account.company_name}` : ''}</small></span>
                <span className={`role-pill role-${account.role}`}>{account.role.replaceAll('_', ' ')}</span>
                {account.must_change_password && <span className="must-change-badge">Password change required</span>}
                <div className="managed-user-actions"><button type="button" className="text-action" onClick={() => beginEditUser(account)}>Edit</button><button type="button" className="text-action danger-action" disabled={busyId === `user-${account.id}`} onClick={() => deleteManagedUser(account)}>Delete</button></div>
              </article>)}
            </div>}
          </div> : <div className="admin-section">
            <div className="card-heading admin-section-heading"><div><span className="card-kicker">GLOBAL OVERSIGHT</span><h2>All submissions</h2><p>View submission status, review notes, and supporting documents.</p></div><span className="count-badge">{records.length}</span></div>
            {loading ? <div className="empty-state">Loading submissions…</div> : records.length === 0 ? <div className="empty-state"><span className="empty-icon"><MaterialIcon name="check" /></span><b>No submissions yet</b><span>Company requests will appear here when submitted.</span></div> : <div className="submission-list admin-submission-list">
              {records.map((record) => <article className="submission-item" key={record.id}>
                <div className="submission-topline"><div><span className="submission-id">REQUEST #{record.id}</span><span className={`status-pill status-${record.final_decision || record.status}`}>{record.final_decision || record.status}</span></div><time>{record.created_at ? new Date(record.created_at).toLocaleDateString() : ''}</time></div>
                <h3>{record.goods_description || 'Goods storage request'}</h3>
                <p className="submission-meta"><span>{record.company_name || record.company_contact}{record.company_email ? ` · ${record.company_email}` : ''}</span>{record.storage_duration_days && <span>{record.storage_duration_days} days requested</span>}{record.final_officer_name && <span>Assigned to {record.final_officer_name}</span>}</p>
                {(record.document_types?.length > 0 || record.other_document_type) && <p className="submission-meta document-types-summary"><span>Document types: {[...(record.document_types || []), record.other_document_type].filter(Boolean).join(', ')}</span></p>}
                {(record.first_officer_notes || record.final_officer_notes) && <div className="admin-review-notes">{record.first_officer_notes && <p><b>Assignment notes</b>{record.first_officer_notes}</p>}{record.final_officer_notes && <p><b>Decision notes</b>{record.final_officer_notes}</p>}</div>}
                {record.documents?.length > 0 && <div className="document-list"><span className="document-label">DOCUMENTS</span>{record.documents.map((document) => <div className="document-row" key={document.id}><span><MaterialIcon name="description" className="doc-icon" /> {document.original_name}</span>{downloadLinks[document.id] ? <a href={downloadLinks[document.id]} target="_blank" rel="noreferrer">Download <MaterialIcon name="north_east" className="action-icon-inline" /></a> : <button type="button" onClick={() => prepareDownload(document.id)}>Get download link</button>}</div>)}</div>}
              </article>)}
            </div>}
          </div>}
        </section>}

        {(role === 'admin' || role === 'final_officer') && <section className="dashboard-card report-card">
          <div className="card-heading list-heading">
            <div>
              <span className="card-kicker">APPROVED GOODS REPORT</span>
              <h2>Approved storage records</h2>
              <p>Review completed requests and export a CSV for reporting.</p>
            </div>
            <div className="report-toolbar">
              <label className="report-select-wrap">
                <span>Sort by</span>
                <select value={reportSort} onChange={(event) => {
                  const nextSort = event.target.value;
                  setReportSort(nextSort);
                  loadApprovedReport(nextSort, reportOrder);
                }}>
                  <option value="time">Date</option>
                  <option value="company">Company</option>
                </select>
              </label>
              <label className="report-select-wrap"><span>Company</span><input type="search" value={reportCompany} maxLength="200" placeholder="Filter company" onChange={(event) => setReportCompany(event.target.value)} /></label>
              <label className="report-select-wrap"><span>Approved from</span><input type="date" value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} /></label>
              <label className="report-select-wrap"><span>Approved to</span><input type="date" value={reportTo} onChange={(event) => setReportTo(event.target.value)} /></label>
              <button type="button" className="secondary-action" onClick={() => loadApprovedReport(reportSort, reportOrder)}>Apply filters</button>
              <button type="button" className="secondary-action" onClick={() => {
                const nextOrder = reportOrder === 'asc' ? 'desc' : 'asc';
                setReportOrder(nextOrder);
                loadApprovedReport(reportSort, nextOrder);
              }}>{reportOrder === 'asc' ? 'Ascending' : 'Descending'}</button>
              <button type="button" className="primary-action" onClick={downloadApprovedReport}>Download CSV</button>
            </div>
          </div>

          {reportLoading ? <div className="empty-state">Loading approved report…</div> : reportRows.length === 0 ? <div className="empty-state"><span className="empty-icon"><MaterialIcon name="check" /></span><b>No approved requests</b><span>Approved goods will appear here once they are finalised.</span></div> : <div className="report-table-wrap">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Company</th>
                  <th>TIN</th>
                  <th>Goods</th>
                  <th>Warehouse</th>
                  <th>Approved storage period</th>
                  <th>Days remaining</th>
                  <th>Approved on</th>
                  <th>Final officer</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {reportRows.map((row) => <Fragment key={row.id}>
                  <tr>
                    <td>{formatRequestReference(row.id)}</td>
                    <td>{row.company_name || '—'}</td>
                    <td>{row.tin_number || '—'}</td>
                    <td>{row.goods_description ? row.goods_description.slice(0, 55) : '—'}{row.goods_description?.length > 55 ? '…' : ''}</td>
                    <td>{getWarehouseLabel(row.warehouse_type)}</td>
                    <td>{row.storage_start_date || row.storage_end_date ? `${formatReportDate(row.storage_start_date)} – ${formatReportDate(row.storage_end_date)}` : '—'}</td>
                    <td>{getReportDaysRemaining(row.storage_end_date)}</td>
                    <td>{formatReportDate(row.final_reviewed_at)}</td>
                    <td>{row.final_officer_name || '—'}</td>
                    <td><button type="button" className="report-details-toggle" aria-expanded={expandedReportId === row.id} onClick={() => setExpandedReportId(expandedReportId === row.id ? null : row.id)}>{expandedReportId === row.id ? 'Hide' : 'View'}</button></td>
                  </tr>
                  {expandedReportId === row.id && <tr key={`${row.id}-details`} className="report-details-row">
                    <td colSpan="10">
                      <div className="report-details-grid">
                        <div><b>Company contact</b><span>{row.company_contact || '—'}</span></div>
                        <div><b>Warehouse address</b><span>{row.warehouse_address || '—'}</span></div>
                        <div><b>Purpose of request</b><span>{row.purpose_of_request || '—'}</span></div>
                        <div><b>Types of goods</b><span>{[...(row.goods_types || []), row.other_goods].filter(Boolean).join(', ') || '—'}</span></div>
                        <div><b>Final officer notes</b><span>{row.final_officer_notes || '—'}</span></div>
                        <div><b>Remarks / special conditions</b><span>{row.remarks || '—'}</span></div>
                        <div className="report-detail-documents"><b>Supporting documents</b>
                          {row.documents?.length ? row.documents.map((document) => <div className="document-row" key={document.id}>
                            <span><MaterialIcon name="description" className="doc-icon" /> {document.original_name}</span>
                            {downloadLinks[document.id] ? <a href={downloadLinks[document.id]} target="_blank" rel="noreferrer">Download <MaterialIcon name="north_east" className="action-icon-inline" /></a> : <button type="button" onClick={() => prepareDownload(document.id)}>Get download link</button>}
                          </div>) : <span>—</span>}
                        </div>
                      </div>
                    </td>
                  </tr>}
                </Fragment>)}
              </tbody>
            </table>
          </div>}
        </section>}

        {(role === 'company' || role === 'first_officer' || role === 'final_officer') && <section className="dashboard-card list-card">
          <div className="card-heading list-heading"><div><span className="card-kicker">{role === 'company' ? 'REQUEST HISTORY' : role === 'first_officer' ? 'AWAITING ASSIGNMENT' : 'YOUR ASSIGNMENTS'}</span><h2>{role === 'company' ? 'Recent requests' : role === 'first_officer' ? 'New submissions' : 'Review submissions'}</h2></div><span className="count-badge">{loading ? '…' : records.length}</span></div>
          {loading ? <div className="empty-state">Loading your workspace…</div> : records.length === 0 ? <div className="empty-state"><span className="empty-icon"><MaterialIcon name="check" /></span><b>{role === 'company' ? 'No requests yet' : 'You’re all caught up'}</b><span>{role === 'company' ? 'Submit a request above and it will appear here.' : 'New work will show up here when it is ready.'}</span></div> : <div className="submission-list">
            {records.map((record) => <article className="submission-item" key={record.id}>
              <div className="submission-topline"><div><span className="submission-id">{formatRequestReference(record.id)}</span><span className={`status-pill status-${record.final_decision || record.status}`}>{record.final_decision || record.status}</span></div><time>{record.created_at ? new Date(record.created_at).toLocaleDateString() : ''}</time></div>
              <h3>{record.goods_description || 'Goods storage request'}</h3>
              <p className="submission-meta">{(record.applicant_company_name || record.company_name) && <span>{record.applicant_company_name || record.company_name}{record.company_contact ? ` · ${record.company_contact}` : ''}</span>}{record.storage_duration_days && <span>{record.storage_duration_days} days requested</span>}{record.storage_start_date && record.storage_end_date && <span>{new Date(record.storage_start_date).toLocaleDateString()} – {new Date(record.storage_end_date).toLocaleDateString()}</span>}</p>
              {(record.document_types?.length > 0 || record.other_document_type) && <p className="submission-meta document-types-summary"><span>Document types: {[...(record.document_types || []), record.other_document_type].filter(Boolean).join(', ')}</span></p>}
              {record.documents?.length > 0 && <div className="document-list"><span className="document-label">DOCUMENTS</span>{record.documents.map((document) => <div className="document-row" key={document.id}><span><MaterialIcon name="description" className="doc-icon" /> {document.original_name}</span>{downloadLinks[document.id] ? <a href={downloadLinks[document.id]} target="_blank" rel="noreferrer">Download <MaterialIcon name="north_east" className="action-icon-inline" /></a> : <button type="button" onClick={() => prepareDownload(document.id)}>Get download link</button>}</div>)}</div>}
              {role === 'final_officer' && record.first_officer_notes && <div className="admin-review-notes"><p><b>First officer inspection remarks</b>{record.first_officer_notes}</p></div>}
              {role === 'company' && record.final_officer_notes && <div className="admin-review-notes"><p><b>Decision remarks</b>{record.final_officer_notes}</p></div>}
              {role === 'first_officer' && <form className="review-form" onSubmit={(event) => assignSubmission(event, record.id)}>
                <label>Assign to <select name="final_officer_id" defaultValue="" required><option value="" disabled>Select a final officer</option>{officers.map((officer) => <option key={officer.id} value={officer.id}>{officer.name}</option>)}</select></label>
                <label>Review notes <input name="notes" placeholder="Optional notes for the final officer" /></label>
                <button className="primary-action" disabled={busyId === record.id}>{busyId === record.id ? 'Assigning…' : 'Assign review'} <MaterialIcon name="north_east" className="action-icon" /></button>
              </form>}
              {role === 'final_officer' && <form className="review-form final-review-form" onSubmit={(event) => event.preventDefault()}>
                <label>Decision notes <input name="notes" placeholder="Optional decision notes" /></label>
                <div className="decision-actions"><button type="button" className="approve-action" disabled={busyId === record.id} onClick={(event) => decideSubmission(event, record.id, 'approved')}>Approve</button><button type="button" className="reject-action" disabled={busyId === record.id} onClick={(event) => decideSubmission(event, record.id, 'rejected')}>Reject</button></div>
              </form>}
            </article>)}
          </div>}
        </section>}
      </section>
      <footer className="dashboard-footer">© 2026 TempStore - BOI <span>Secure storage, made simple</span></footer>
    </main>
  );
}

function ForcedPasswordChange({ user, onComplete, onSignOut }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submitPasswordChange(event) {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Choose a password different from your temporary password.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      onComplete({ ...user, must_change_password: false });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="password-change-shell">
      <header className="dashboard-header"><BrandMark /><button type="button" className="signout-button" onClick={onSignOut}>Sign out</button></header>
      <section className="password-change-card">
        <span className="password-change-icon" aria-hidden="true"><MaterialIcon name="lock_reset" /></span>
        <div className="eyebrow form-eyebrow">ONE MORE STEP</div>
        <h1>Set your new password</h1>
        <p>Your account was issued a temporary password. Change it now to continue to your workspace.</p>
        {error && <div className="dashboard-alert dashboard-error" role="alert">{error}</div>}
        <form className="password-change-form" onSubmit={submitPasswordChange}>
          <label>Temporary password<input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
          <label>New password<input type="password" autoComplete="new-password" minLength="8" maxLength="72" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /><small>Use at least 8 characters.</small></label>
          <label>Confirm new password<input type="password" autoComplete="new-password" minLength="8" maxLength="72" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
          <button className="submit-button" type="submit" disabled={saving}>{saving ? <><span className="spinner" /> Updating password…</> : <>Change password <MaterialIcon name="north_east" className="action-icon" /></>}</button>
        </form>
        <div className="password-change-account">Signed in as <b>{user.email}</b></div>
      </section>
    </main>
  );
}

export default function App() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [checkingSession, setCheckingSession] = useState(true);
  const [user, setUser] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const signedIn = Boolean(user);

  async function loadNotifications() {
    if (!user) {
      setNotifications([]);
      return;
    }

    try {
      const data = await apiRequest('/auth/notifications');
      setNotifications(data.notifications || []);
    } catch (requestError) {
      console.error('Unable to load notifications:', requestError.message);
    }
  }

  async function markNotificationRead(id) {
    try {
      await apiRequest(`/auth/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((current) => current.map((notification) => (
        notification.id === id ? { ...notification, is_read: true } : notification
      )));
    } catch (requestError) {
      console.error('Unable to mark notification as read:', requestError.message);
    }
  }

  useEffect(() => {
    let active = true;

    fetch(`${API_URL}/auth/me`, { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = await response.json();
        return data.user;
      })
      .then((savedUser) => {
        if (active && savedUser) setUser(savedUser);
      })
      .catch(() => { })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    loadNotifications();
  }, [user]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'We could not sign you in. Please try again.');

      setUser(data.user);
    } catch (requestError) {
      setError(requestError.message === 'Failed to fetch'
        ? 'Could not reach the server. Make sure the backend is running, then try again.'
        : requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSignOut() {
    fetch(`${API_URL}/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => { });
    setUser(null);
    setNotifications([]);
    setEmail('');
    setPassword('');
  }

  if (signedIn && user.must_change_password) {
    return <ForcedPasswordChange user={user} onComplete={setUser} onSignOut={handleSignOut} />;
  }
  if (signedIn) return <Dashboard user={user} onSignOut={handleSignOut} notifications={notifications} onMarkNotificationRead={markNotificationRead} />;

  return (
    <main className="login-shell">
      <section className="story-panel">
        <div className="story-content">
          <BrandMark light />
          <div className="story-copy">
            <div className="eyebrow"><span /> THE STORAGE PORTAL</div>
            <h1>Space to store.<br /><span>Clarity to grow.</span></h1>
            <p>One simple place to manage your goods, track every submission, and keep your business moving forward.</p>
          </div>
          <WarehouseIllustration />
          <div className="story-bottom"><span>Thoughtful storage. Clear decisions.</span></div>
        </div>
        <div className="story-grain" />
      </section>

      <section className="form-panel">
        <div className="mobile-brand"><BrandMark /></div>
        <div className="form-wrap">
          {checkingSession ? (
            <div className="session-check" role="status">Checking your secure session...</div>
          ) : !signedIn ? (
            <>
              <div className="form-heading">
                <div className="eyebrow form-eyebrow">WELCOME..</div>
                <h2>Good to see you.</h2>
                <p>Sign in to your account to continue.</p>
              </div>

              <form className="login-form" onSubmit={handleSubmit} autoComplete="off">
                {error && <div className="error-message" role="alert"><span>!</span>{error}</div>}
                <label className="field-label" htmlFor="email">Work email</label>
                <div className="input-wrap">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.6" /><path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  <input id="email" name="email" type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
                </div>

                <div className="password-label-row"><label className="field-label" htmlFor="password">Password</label></div>
                <div className="input-wrap">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.6" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                  <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required />
                  <button className="visibility-toggle" type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? 'Hide password' : 'Show password'}><EyeIcon visible={showPassword} /></button>
                </div>

                <button className="submit-button" type="submit" disabled={loading}>
                  {loading ? <><span className="spinner" /> Signing you in...</> : <>Sign in <MaterialIcon name="north_east" className="action-icon" /></>}
                </button>
              </form>
              <div className="form-note"><svg className="lock-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2ZM9 6a3 3 0 0 1 6 0v2H9V6Zm9 14H6V10h12v10Zm-6-2a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" /></svg> Your account is protected with secure sign-in.</div>
            </>
          ) : (
            <div className="signed-in-card">
              <div className="success-mark"><MaterialIcon name="check" /></div>
              <div className="eyebrow form-eyebrow">YOU’RE SIGNED IN</div>
              <h2>Welcome{user?.name ? `, ${user.name.split(' ')[0]}` : ' back'}.</h2>
              <p>Your account is ready. You can now continue to your workspace.</p>
              <div className="profile-row"><span className="avatar">{user?.name?.charAt(0)?.toUpperCase() || 'S'}</span><span><b>{user?.name || 'TempStore user'}</b><small>{user?.email}</small></span><span className="role-pill">{user?.role?.replaceAll('_', ' ') || 'member'}</span></div>
              <button className="submit-button" type="button" onClick={handleSignOut}>Sign out <MaterialIcon name="logout" className="action-icon" /></button>            </div>
          )}
        </div>
        <footer className="form-footer"><span>© 2026 TempStore - BOI</span><span>Secure storage, made simple</span></footer>
      </section>
    </main>
  );
}
