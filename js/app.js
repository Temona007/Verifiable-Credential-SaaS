(function () {
  'use strict';

  const DEMO_GRADUATES = [
    { name: 'Alice Johnson', email: 'alice@example.com', degree: 'Computer Science', institution: 'Tech University', graduationDate: '2024-06-15' },
    { name: 'Bob Smith', email: 'bob@example.com', degree: 'Business Administration', institution: 'State College', graduationDate: '2024-06-15' },
    { name: 'Carol Williams', email: 'carol@example.com', degree: 'Data Science', institution: 'Tech University', graduationDate: '2024-06-15' },
    { name: 'David Brown', email: 'david@example.com', degree: 'Electrical Engineering', institution: 'State College', graduationDate: '2024-06-15' },
    { name: 'Eve Davis', email: 'eve@example.com', degree: 'Psychology', institution: 'Liberal Arts University', graduationDate: '2024-06-15' },
  ];

  const SAMPLE_CSV = 'name,email,degree,institution,graduationDate\nAlice Johnson,alice@example.com,Computer Science,Tech University,2024-06-15\nBob Smith,bob@example.com,Business Administration,State College,2024-06-15';

  let graduates = [];
  let signedCredentials = [];

  const $ = (sel, el = document) => el.querySelector(sel);

  const sections = {
    upload: $('#upload-section'),
    preview: $('#preview-section'),
    progress: $('#progress-section'),
    success: $('#success-section'),
  };

  const showSection = (name) => {
    Object.values(sections).forEach((s) => s?.classList.remove('active'));
    sections[name]?.classList.add('active');
  };

  function parseCSVLine(line) {
    const out = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') inQ = !inQ;
      else if ((c === ',' && !inQ) || (c === '\n' && !inQ)) {
        out.push(cur.replace(/^"|"$/g, '').trim());
        cur = '';
      } else cur += c;
    }
    out.push(cur.replace(/^"|"$/g, '').trim());
    return out;
  }

  function parseCSV(text) {
    const lines = text.trim().split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return [];
    const headers = parseCSVLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i]);
      const row = {};
      headers.forEach((h, idx) => {
        row[h] = (values[idx] || '').trim();
      });
      rows.push(normalizeGraduate(row));
    }
    return rows;
  }

  function normalizeGraduate(row) {
    const map = {
      name: ['name', 'full_name', 'fullname', 'student_name', 'studentname'],
      email: ['email', 'student_email', 'email_address'],
      degree: ['degree', 'program', 'major', 'field_of_study'],
      institution: ['institution', 'university', 'school', 'college'],
      graduationDate: ['graduation_date', 'graduationdate', 'date', 'grad_date'],
    };
    const out = {};
    for (const [target, keys] of Object.entries(map)) {
      for (const k of keys) {
        if (row[k] !== undefined && row[k] !== '') {
          out[target] = row[k];
          break;
        }
      }
    }
    if (!out.name && row.name) out.name = row.name;
    return out;
  }

  function createCredential(graduate, index) {
    const now = new Date();
    const validFrom = now.toISOString();
    const validUntil = new Date(now.getFullYear() + 5, now.getMonth(), now.getDate()).toISOString();
    const name = graduate.name || graduate.fullName || 'Unknown';
    const parts = name.split(' ');
    const givenName = graduate.givenName || parts[0] || '';
    const familyName = graduate.familyName || parts.slice(1).join(' ') || '';

    return {
      '@context': [
        'https://www.w3.org/ns/credentials/v2',
        'https://w3id.org/security/data-integrity/v2',
        { '@vocab': 'https://schema.org/' },
      ],
      type: ['VerifiableCredential', 'EducationalOccupationalCredential'],
      issuer: 'did:web:example.edu:issuer',
      validFrom,
      validUntil,
      id: 'urn:uuid:' + crypto.randomUUID(),
      credentialSubject: {
        id: 'did:example:graduate-' + index + '-' + Date.now(),
        type: ['Person', 'Graduate'],
        name,
        givenName,
        familyName,
        email: graduate.email || graduate.studentEmail || '',
        degree: graduate.degree || graduate.program || graduate.major || 'Bachelor',
        institution: graduate.institution || graduate.university || graduate.school || 'Example University',
        graduationDate: graduate.graduationDate || graduate.date || now.toISOString().split('T')[0],
      },
      proof: {
        type: 'DataIntegrityProof',
        cryptosuite: 'ecdsa-sd-2023',
        created: now.toISOString(),
        verificationMethod: 'did:web:example.edu:issuer#multikey-1',
        proofPurpose: 'assertionMethod',
        proofValue: 'z' + btoa(JSON.stringify({ demo: true, nonce: crypto.randomUUID() })).replace(/=/g, ''),
      },
    };
  }

  function renderTable() {
    const tbody = $('#graduates-tbody');
    if (!tbody) return;
    tbody.innerHTML = graduates
      .map(
        (g, i) => `
      <tr data-index="${i}">
        <td><input type="checkbox" class="row-checkbox" data-index="${i}" ${g.selected !== false ? 'checked' : ''}></td>
        <td>${escapeHtml(g.name || '-')}</td>
        <td>${escapeHtml(g.email || '-')}</td>
        <td>${escapeHtml(g.degree || '-')}</td>
        <td>${escapeHtml(g.institution || '-')}</td>
        <td>${escapeHtml(g.graduationDate || '-')}</td>
      </tr>
    `
      )
      .join('');

    tbody.querySelectorAll('.row-checkbox').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const idx = parseInt(cb.dataset.index, 10);
        graduates[idx].selected = e.target.checked;
        updateIssueCount();
        updateSelectAllState();
      });
    });

    updateIssueCount();
    updateSelectAllState();
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  function getSelectedGraduates() {
    return graduates.filter((g) => g.selected !== false);
  }

  function updateIssueCount() {
    const count = getSelectedGraduates().length;
    const el = $('#issue-count');
    if (el) el.textContent = `(${count})`;
    const btn = $('#issue-btn');
    if (btn) btn.disabled = count === 0;
  }

  function updateSelectAllState() {
    const all = graduates.length;
    const selected = getSelectedGraduates().length;
    const cb = $('#select-all-checkbox');
    if (cb) {
      cb.checked = all > 0 && selected === all;
      cb.indeterminate = selected > 0 && selected < all;
    }
  }

  function selectAll() {
    graduates.forEach((g) => (g.selected = true));
    renderTable();
  }

  function deselectAll() {
    graduates.forEach((g) => (g.selected = false));
    renderTable();
  }

  const uploadZone = $('#upload-zone');
  const fileInput = $('#file-input');

  if (uploadZone && fileInput) {
    uploadZone.addEventListener('click', () => fileInput.click());
    uploadZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      uploadZone.classList.add('dragover');
    });
    uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));
    uploadZone.addEventListener('drop', (e) => {
      e.preventDefault();
      uploadZone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file && file.name.endsWith('.csv')) handleFile(file);
    });
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
      e.target.value = '';
    });
  }

  function handleFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result;
      if (text) {
        graduates = parseCSV(text).map((g) => ({ ...g, selected: true }));
        if (graduates.length > 0) {
          renderTable();
          showSection('preview');
        } else {
          alert('No valid rows found in CSV. Expected headers: name, email, degree, institution, graduationDate (or similar).');
        }
      }
    };
    reader.readAsText(file);
  }

  $('#load-demo-btn')?.addEventListener('click', () => {
    graduates = DEMO_GRADUATES.map((g) => ({ ...g, selected: true }));
    renderTable();
    showSection('preview');
  });

  $('#download-sample-btn')?.addEventListener('click', () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-graduates.csv';
    a.click();
    URL.revokeObjectURL(url);
  });

  $('#select-all-btn')?.addEventListener('click', selectAll);
  $('#deselect-all-btn')?.addEventListener('click', deselectAll);
  $('#select-all-checkbox')?.addEventListener('change', (e) => {
    if (e.target.checked) selectAll();
    else deselectAll();
  });

  $('#back-upload-btn')?.addEventListener('click', () => showSection('upload'));

  $('#issue-btn')?.addEventListener('click', async () => {
    const selected = getSelectedGraduates();
    if (selected.length === 0) return;

    showSection('progress');
    const progressFill = $('#progress-fill');
    const progressStatus = $('#progress-status');
    if (progressFill) progressFill.style.width = '10%';
    if (progressStatus) progressStatus.textContent = 'Creating credentials...';

    await new Promise((r) => setTimeout(r, 300));

    signedCredentials = selected.map((g, i) => createCredential(g, i));

    if (progressFill) progressFill.style.width = '80%';
    if (progressStatus) progressStatus.textContent = 'Finalizing...';

    await new Promise((r) => setTimeout(r, 400));

    if (progressFill) progressFill.style.width = '100%';
    if (progressStatus) progressStatus.textContent = 'Done!';

    await new Promise((r) => setTimeout(r, 500));
    showSuccess();
  });

  function showSuccess() {
    const countEl = $('#success-count');
    if (countEl) countEl.textContent = `${signedCredentials.length} credential${signedCredentials.length !== 1 ? 's' : ''} created`;

    const list = $('#credentials-list');
    if (list) {
      list.innerHTML = signedCredentials
        .map(
          (vc, i) => {
            const name = vc.credentialSubject?.name || vc.credentialSubject?.givenName || `Credential ${i + 1}`;
            return `
              <div class="credential-item" data-index="${i}">
                <span class="credential-name">${escapeHtml(name)}</span>
                <button type="button" class="credential-download" data-index="${i}">Download JSON</button>
              </div>
            `;
          }
        )
        .join('');

      list.querySelectorAll('.credential-download').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.index, 10);
          downloadCredential(signedCredentials[idx], idx);
        });
      });
    }

    showSection('success');
  }

  function downloadCredential(vc, index) {
    const name = vc.credentialSubject?.name || vc.credentialSubject?.givenName || 'credential';
    const safeName = name.replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 40);
    const blob = new Blob([JSON.stringify(vc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credential_${safeName}_${index}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  $('#download-all-btn')?.addEventListener('click', async () => {
    if (typeof JSZip === 'undefined') {
      alert('JSZip not loaded. Use individual download buttons.');
      return;
    }
    const zip = new JSZip();
    signedCredentials.forEach((vc, i) => {
      const name = vc.credentialSubject?.name || vc.credentialSubject?.givenName || `credential_${i}`;
      const safeName = name.replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 40);
      zip.file(`credential_${safeName}_${i}.json`, JSON.stringify(vc, null, 2));
    });
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'verifiable-credentials.zip';
    a.click();
    URL.revokeObjectURL(url);
  });

  $('#start-over-btn')?.addEventListener('click', () => {
    graduates = [];
    signedCredentials = [];
    showSection('upload');
  });
})();
