const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8080';
const apiBase = `${backendUrl}/api`;
const app = document.getElementById('app');
let auth = {
  token: localStorage.getItem('authToken'),
  user: JSON.parse(localStorage.getItem('authUser') || 'null')
};

function saveAuth(token, user) {
  auth = { token, user };
  localStorage.setItem('authToken', token);
  localStorage.setItem('authUser', JSON.stringify(user));
}

function clearAuth() {
  auth = { token: null, user: null };
  localStorage.removeItem('authToken');
  localStorage.removeItem('authUser');
}

function createElement(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'className') {
      el.className = value;
    } else if (key === 'html') {
      el.innerHTML = value;
    } else {
      el.setAttribute(key, value);
    }
  });
  children.forEach(child => {
    if (typeof child === 'string') {
      el.appendChild(document.createTextNode(child));
    } else if (child instanceof Node) {
      el.appendChild(child);
    }
  });
  return el;
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers,
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(data?.message || 'Request failed');
  }
  return data;
}

function createPanel(title, children = []) {
  const panel = createElement('section', { className: 'panel' });
  panel.appendChild(createElement('h2', {}, title));
  children.forEach(child => panel.appendChild(child));
  return panel;
}

function renderLoginPage() {
  app.innerHTML = '';
  const title = createElement('div', { className: 'hero' },
    createElement('h1', {}, 'Election Monitoring Portal'),
    createElement('p', {}, 'Login or register to monitor elections and report issues.')
  );

  const container = createElement('div', { className: 'auth-shell' });
  const loginForm = createElement('div', { className: 'auth-card' });
  loginForm.append(
    createElement('h2', {}, 'Login'),
    createElement('input', { id: 'login-email', type: 'email', placeholder: 'Email address' }),
    createElement('input', { id: 'login-password', type: 'password', placeholder: 'Password' }),
    createElement('button', { onClick: onLogin }, 'Sign in')
  );

  const registerForm = createElement('div', { className: 'auth-card' });
  registerForm.append(
    createElement('h2', {}, 'Register'),
    createElement('input', { id: 'register-name', type: 'text', placeholder: 'Full name' }),
    createElement('input', { id: 'register-email', type: 'email', placeholder: 'Email address' }),
    createElement('input', { id: 'register-password', type: 'password', placeholder: 'Password' }),
    createElement('select', { id: 'register-role' },
      createElement('option', { value: 'Citizen' }, 'Citizen'),
      createElement('option', { value: 'Admin' }, 'Admin'),
      createElement('option', { value: 'Observer' }, 'Observer'),
      createElement('option', { value: 'Analyst' }, 'Analyst')
    ),
    createElement('button', { onClick: onRegister }, 'Create account')
  );

  container.append(loginForm, registerForm);
  app.append(title, container);
}

async function onLogin() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) return alert('Please enter email and password.');

  try {
    const data = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    saveAuth(data.token, data.user);
    renderDashboard();
  } catch (error) {
    alert(error.message);
  }
}

async function onRegister() {
  const name = document.getElementById('register-name').value.trim();
  const email = document.getElementById('register-email').value.trim();
  const password = document.getElementById('register-password').value;
  const role = document.getElementById('register-role').value;
  if (!name || !email || !password) return alert('Complete all registration fields.');

  try {
    const data = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, role }),
    });
    saveAuth(data.token, data.user);
    renderDashboard();
  } catch (error) {
    alert(error.message);
  }
}

function logout() {
  clearAuth();
  renderLoginPage();
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, '');
}

function createCard(title, body) {
  const card = createElement('div', { className: 'card' });
  card.append(createElement('h3', {}, title), createElement('div', { html: body }));
  return card;
}

async function renderDashboard() {
  app.innerHTML = '';
  const headerInfo = createElement('div', { className: 'dashboard-header' });
  headerInfo.append(
    createElement('div', { className: 'welcome' },
      createElement('h1', {}, `Welcome, ${auth.user.name}`),
      createElement('p', {}, `Role: ${auth.user.role}`)
    ),
    createElement('button', { className: 'ghost', onClick: logout }, 'Logout')
  );

  const dataSection = createElement('div', { className: 'dashboard-grid' });
  const electionsSection = createElement('section', { className: 'panel' },
    createElement('h2', {}, 'Election Status'),
    createElement('div', { id: 'election-list', className: 'grid' })
  );
  dataSection.append(electionsSection);

  const controls = createElement('section', { className: 'panel' },
    createElement('h2', {}, 'Actions'),
    createElement('div', { id: 'actions' })
  );
  dataSection.append(controls);

  const report = createElement('section', { className: 'panel' },
    createElement('h2', {}, 'Analytics & Reports'),
    createElement('div', { id: 'report-block' })
  );

  const activity = createElement('section', { className: 'panel' },
    createElement('h2', {}, 'Recent Activities'),
    createElement('div', { id: 'activity-list' })
  );

  app.append(headerInfo, dataSection, report, activity);
  await refreshData();
}

async function refreshData() {
  await Promise.all([fetchElections(), fetchReport()]);
  renderActions();
  renderActivity();
}

async function fetchElections() {
  const elections = await request('/elections');
  const electionList = document.getElementById('election-list');
  electionList.innerHTML = '';
  elections.forEach(item => {
    electionList.append(createCard(item.name, `Votes: ${item.votes.toLocaleString()} · Turnout: ${item.turnout}% · Anomalies: ${item.anomalies}<div class="badge-row"><span class="badge status-chip ${statusClass(item.status)}">${item.status}</span></div>`));
  });
}

async function fetchReport() {
  const report = await request('/reports');
  const reportBlock = document.getElementById('report-block');
  reportBlock.innerHTML = '';
  reportBlock.append(createCard('Election Overview', `Active elections: ${report.activeElections} / ${report.totalElections}<br>Total reported issues: ${report.totalIssues}<br>Total observations: ${report.totalObservations}<br>Average turnout: ${report.averageTurnout}%`));
}

function renderActions() {
  const actions = document.getElementById('actions');
  actions.innerHTML = '';
  const summary = createCard('Current Role', `<p>${auth.user.role} access enabled.</p>`);
  actions.appendChild(summary);

  if (['Citizen', 'Admin'].includes(auth.user.role)) {
    const issueForm = createElement('div', { className: 'action-box' });
    issueForm.append(
      createElement('h3', {}, 'Report an Issue'),
      createElement('select', { id: 'issue-type' },
        createElement('option', { value: 'Accessibility' }, 'Accessibility'),
        createElement('option', { value: 'Delay' }, 'Delay'),
        createElement('option', { value: 'Accuracy' }, 'Accuracy'),
        createElement('option', { value: 'Safety' }, 'Safety')
      ),
      createElement('textarea', { id: 'issue-description', placeholder: 'Describe the concern' }),
      createElement('button', { onClick: submitIssue }, 'Submit Issue')
    );
    actions.appendChild(issueForm);
  }

  if (auth.user.role === 'Observer') {
    const anomalyForm = createElement('div', { className: 'action-box' });
    anomalyForm.append(
      createElement('h3', {}, 'Report an Anomaly'),
      createElement('select', { id: 'anomaly-election' }),
      createElement('textarea', { id: 'anomaly-description', placeholder: 'Describe the anomaly' }),
      createElement('select', { id: 'anomaly-severity' },
        createElement('option', { value: 'Low' }, 'Low'),
        createElement('option', { value: 'Medium' }, 'Medium'),
        createElement('option', { value: 'High' }, 'High')
      ),
      createElement('button', { onClick: submitObservation }, 'Submit Anomaly')
    );
    actions.appendChild(anomalyForm);
    loadElectionOptions();
  }

  if (auth.user.role === 'Admin') {
    const adminForm = createElement('div', { className: 'action-box' });
    adminForm.append(
      createElement('h3', {}, 'Create Election'),
      createElement('input', { id: 'new-election-name', placeholder: 'Election name' }),
      createElement('select', { id: 'new-election-status' },
        createElement('option', { value: 'Pending' }, 'Pending'),
        createElement('option', { value: 'Ongoing' }, 'Ongoing'),
        createElement('option', { value: 'Paused' }, 'Paused'),
        createElement('option', { value: 'Completed' }, 'Completed')
      ),
      createElement('button', { onClick: createElection }, 'Create Election')
    );
    actions.appendChild(adminForm);
  }
}

function renderActivity() {
  const activityList = document.getElementById('activity-list');
  activityList.innerHTML = '';
  const events = [
    'You are signed in and connected to the election monitoring API.',
    'Use your role-specific actions to contribute to transparency.',
    'Issues and anomalies are stored in the backend service.',
  ];
  events.forEach(text => activityList.append(createCard('', `<p>${text}</p>`)));
}

async function loadElectionOptions() {
  const select = document.getElementById('anomaly-election');
  if (!select) return;
  const elections = await request('/elections');
  select.innerHTML = '';
  elections.forEach(election => {
    select.append(createElement('option', { value: election.id }, election.name));
  });
}

async function submitIssue() {
  const type = document.getElementById('issue-type').value;
  const description = document.getElementById('issue-description').value.trim();
  if (!description) return alert('Add a description.');
  await request('/issues', { method: 'POST', body: JSON.stringify({ type, description, reporter: auth.user.name }) });
  alert('Issue submitted.');
  document.getElementById('issue-description').value = '';
  await fetchReport();
}

async function submitObservation() {
  const electionId = Number(document.getElementById('anomaly-election').value);
  const message = document.getElementById('anomaly-description').value.trim();
  const severity = document.getElementById('anomaly-severity').value;
  if (!message) return alert('Describe the anomaly.');
  await request('/observations', { method: 'POST', body: JSON.stringify({ electionId, message, severity }) });
  alert('Anomaly recorded.');
  document.getElementById('anomaly-description').value = '';
  await fetchReport();
}

async function createElection() {
  const name = document.getElementById('new-election-name').value.trim();
  const status = document.getElementById('new-election-status').value;
  if (!name) return alert('Enter a name.');
  await request('/elections', { method: 'POST', body: JSON.stringify({ name, status, votes: 0, turnout: 0 }) });
  alert('Election created.');
  document.getElementById('new-election-name').value = '';
  await refreshData();
}

export function startApp() {
  if (auth.token && auth.user) {
    renderDashboard();
  } else {
    renderLoginPage();
  }
}
