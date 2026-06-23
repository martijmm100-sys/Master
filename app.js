/* Foundry Command Center
   Static, GitHub Pages-ready, local-first manufacturing engineering command center.
   No external dependencies. No network calls.
*/
(() => {
  const STORAGE_KEY = 'fcc_app_state_v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const priorityWeight = {
    'Safety Critical': 100,
    'Production Down': 95,
    'High': 80,
    'Medium': 50,
    'Low': 20
  };
  const riskWeight = { 'High': 90, 'Medium': 60, 'Low': 30, 'None known': 10 };

  const defaultSuppliers = [
    { category: 'General MRO', supplier: 'Grainger', use: 'General industrial supplies, safety, MRO, stock items', keywords: 'mro safety hose filter pump valve' },
    { category: 'General Industrial', supplier: 'McMaster-Carr', use: 'Fast industrial components, hardware, raw material, shop supplies', keywords: 'fastener screw bolt shim material rod plate spring' },
    { category: 'Power Transmission', supplier: 'Motion', use: 'Bearings, belts, chain, hydraulics, pneumatics, power transmission', keywords: 'bearing belt chain sprocket hydraulic pneumatic seal gearbox motor' },
    { category: 'Fasteners / Vending', supplier: 'Fastenal', use: 'Fasteners, point-of-use inventory, vending, consumables', keywords: 'fastener bolt nut washer screw anchor consumable' },
    { category: 'Automation', supplier: 'AutomationDirect', use: 'Sensors, PLC, HMI, controls, drives, cables', keywords: 'sensor prox photoeye plc hmi drive vfd relay switch cable' },
    { category: 'Electronics', supplier: 'DigiKey', use: 'Electronic components, sensors, connectors, small controls parts', keywords: 'connector terminal relay board cable sensor electronic' },
    { category: 'Controls / AB', supplier: 'Rockwell authorized distributor', use: 'Allen-Bradley PLC, drives, controls, industrial repair', keywords: 'allen bradley ab rockwell powerflex compactlogix controllogix drive' },
    { category: 'Custom Tooling', supplier: 'Approved tooling supplier / local machine shop', use: 'Core boxes, tooling repairs, fixtures, fabricated details', keywords: 'corebox core box fixture tooling weldment fabricated machined plate' }
  ];

  let state = loadState();

  function initialState() {
    return {
      projects: [],
      tasks: [],
      bomItems: [],
      equipment: [
        { line: 'Line 1', asset: 'Mold Line Equipment', process: 'Mold Line', criticality: 'High', notes: 'Primary production equipment' },
        { line: 'Core Room', asset: 'Cold Box Core Machine', process: 'Cold Box Coremaking', criticality: 'High', notes: 'Core quality / uptime critical' },
        { line: 'CNC', asset: 'CNC Fixture Library', process: 'CNC / Machining', criticality: 'Medium', notes: 'Fixtures, jaws, datums, setup sheets' }
      ],
      suppliers: defaultSuppliers,
      settings: {
        productiveHoursPerDay: 7,
        theme: 'industrial-yellow',
        created: new Date().toISOString()
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return initialState();
      const parsed = JSON.parse(raw);
      return {
        ...initialState(),
        ...parsed,
        settings: { ...initialState().settings, ...(parsed.settings || {}) },
        suppliers: parsed.suppliers?.length ? parsed.suppliers : defaultSuppliers
      };
    } catch {
      return initialState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    renderAll();
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function todayISO() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }

  function addBusinessDays(startISO, effortHours, productiveHours = 7) {
    let d = startISO ? new Date(startISO + 'T00:00:00') : new Date();
    let days = Math.ceil((Number(effortHours) || 1) / productiveHours) - 1;
    while (days > 0) {
      d.setDate(d.getDate() + 1);
      const day = d.getDay();
      if (day !== 0 && day !== 6) days--;
    }
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
  }

  function nl(v) {
    return (v || '').trim() || 'TBD';
  }

  function getFormData(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function setView(view) {
    document.body.dataset.view = view;
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $$('.view').forEach(v => v.classList.toggle('active', v.id === `view-${view}`));
    const active = $(`#view-${view}`);
    $('#pageTitle').textContent = active?.dataset.title || 'Foundry Command Center';
    $('#pageSubtitle').textContent = active?.dataset.subtitle || '';
    document.body.classList.remove('nav-open');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderAll() {
    renderDashboard();
    renderProjectsTable();
    renderBomTable();
    renderSuppliers();
    renderEquipment();
    renderPromptLibrary();
    $('#executivePreview').value = generateWeeklyReportText({ preview: true });
  }

  function renderDashboard() {
    const openProjects = state.projects.filter(p => p.status !== 'Complete');
    const blocked = openProjects.filter(p => /Blocked|Waiting/.test(p.status));
    const highRisk = openProjects.filter(p => isHighRisk(p));
    const effort = state.tasks.filter(t => !t.done).reduce((sum, t) => sum + (Number(t.effort) || 0), 0) +
      openProjects.reduce((sum, p) => sum + (Number(p.effort) || 0), 0);

    const metrics = [
      { label: 'Open Projects', value: openProjects.length, foot: 'Active line/project records' },
      { label: 'Blocked / Waiting', value: blocked.length, foot: 'Needs escalation or follow-up' },
      { label: 'High-Risk Items', value: highRisk.length, foot: 'SQDC impact likely' },
      { label: 'Planned Effort', value: `${effort.toFixed(1)}h`, foot: `${state.settings.productiveHoursPerDay} productive hours/day` }
    ];
    $('#dashboardMetrics').innerHTML = metrics.map(m => `
      <article class="metric-card">
        <div class="metric-label">${esc(m.label)}</div>
        <div class="metric-value">${esc(m.value)}</div>
        <div class="metric-foot">${esc(m.foot)}</div>
      </article>`).join('');

    renderAttackPlan();
    renderLineHealth();
    renderRiskList();
  }

  function isHighRisk(p) {
    return [p.safetyImpact, p.qualityImpact, p.deliveryImpact, p.costImpact].some(v => v === 'High') ||
      ['Safety Critical', 'Production Down', 'High'].includes(p.priority) ||
      /Blocked|Waiting/.test(p.status);
  }

  function projectScore(p) {
    const impact = ['safetyImpact', 'qualityImpact', 'deliveryImpact', 'costImpact']
      .reduce((sum, k) => sum + (riskWeight[p[k]] || 0), 0);
    const status = /Blocked/.test(p.status) ? 60 : /Waiting/.test(p.status) ? 35 : 0;
    return (priorityWeight[p.priority] || 0) + impact + status;
  }

  function recommendedAction(p) {
    if (/Blocked/.test(p.status)) return 'Define blocker, assign owner, add to manager update, and set escalation date.';
    if (/Waiting on Maintenance/.test(p.status)) return 'Generate maintenance work pack with tools, parts, safety, and acceptance criteria.';
    if (/Waiting on Supplier/.test(p.status)) return 'Send quote request, confirm lead time, and create spare-parts review task.';
    if (/Waiting on Leadership/.test(p.status)) return 'Prepare one-page decision request with SQDC impact and recommended option.';
    if (!p.businessCase) return 'Tighten business case and quantify SQDC impact before review.';
    if (!p.risks) return 'Complete risk register and identify shutdown / supplier / drawing constraints.';
    return 'Advance next deliverable, update status, and prepare weekly summary.';
  }

  function renderAttackPlan() {
    const candidates = state.projects.filter(p => p.status !== 'Complete')
      .sort((a, b) => projectScore(b) - projectScore(a))
      .slice(0, 7);

    if (!candidates.length) {
      $('#attackPlan').innerHTML = `<div class="callout">No projects yet. Load demo data or create a charter to generate your daily attack plan.</div>`;
      return;
    }
    let remaining = state.settings.productiveHoursPerDay;
    $('#attackPlan').innerHTML = candidates.map((p, i) => {
      const effort = Math.min(Number(p.effort) || 1, Math.max(remaining, 0));
      remaining -= effort;
      const badge = badgeForStatus(p.status);
      return `<div class="attack-item">
        <div class="attack-rank">${i + 1}</div>
        <div>
          <div class="attack-title">${esc(p.title)}</div>
          <div class="attack-meta">${esc(p.line)} • ${esc(p.equipment || p.process)} • Plan ${effort.toFixed(1)}h today • ${esc(recommendedAction(p))}</div>
        </div>
        ${badge}
      </div>`;
    }).join('');
  }

  function renderLineHealth() {
    const lines = ['Line 1', 'Line 2', 'Line 3', 'Line 4', 'Core Room', 'CNC', 'Melt / Pour', 'Facilities'];
    $('#lineHealth').innerHTML = lines.map(line => {
      const ps = state.projects.filter(p => p.line === line && p.status !== 'Complete');
      const risks = ps.filter(isHighRisk).length;
      const health = ps.length ? Math.max(8, 100 - risks * 22 - ps.filter(p => /Blocked|Waiting/.test(p.status)).length * 12) : 100;
      return `<div class="line-item">
        <strong>${esc(line)}</strong>
        <div class="progress" aria-label="${health}% healthy"><span style="width:${health}%"></span></div>
        <span class="badge ${health > 75 ? 'green' : health > 45 ? 'yellow' : 'red'}">${ps.length} open</span>
      </div>`;
    }).join('');
  }

  function renderRiskList() {
    const risks = state.projects.filter(p => p.status !== 'Complete' && isHighRisk(p))
      .sort((a, b) => projectScore(b) - projectScore(a))
      .slice(0, 8);
    $('#riskList').innerHTML = risks.length ? risks.map(p => `
      <div class="list-item">
        <div class="list-item-title">${esc(p.title)} ${badgeForStatus(p.status)}</div>
        <div class="list-item-meta">${esc(p.line)} • ${esc(p.priority)} • Safety ${esc(p.safetyImpact)} / Quality ${esc(p.qualityImpact)} / Delivery ${esc(p.deliveryImpact)} / Cost ${esc(p.costImpact)}<br>${esc(recommendedAction(p))}</div>
      </div>
    `).join('') : `<div class="callout">No high-risk items found. This is either good news or a sign the risk register needs attention.</div>`;
  }

  function badgeForStatus(status) {
    const cls = /Complete/.test(status) ? 'green' : /Blocked|Waiting/.test(status) ? 'red' : /Progress/.test(status) ? 'blue' : 'gray';
    return `<span class="badge ${cls}">${esc(status || 'Not Started')}</span>`;
  }

  function renderProjectsTable() {
    const query = ($('#projectSearch')?.value || '').toLowerCase();
    const rows = state.projects.filter(p => [p.title, p.line, p.equipment, p.process, p.status, p.priority].join(' ').toLowerCase().includes(query));
    $('#projectsTable').innerHTML = tableHTML(
      ['Title', 'Line', 'Process', 'Priority', 'Status', 'Target', 'Effort', 'Next Action', 'Actions'],
      rows.map(p => [
        esc(p.title),
        esc(p.line),
        esc(p.process),
        esc(p.priority),
        badgeForStatus(p.status),
        esc(p.targetDate || 'TBD'),
        esc(`${p.effort || 0}h`),
        esc(recommendedAction(p)),
        `<button class="btn small" data-project-charter="${p.id}">Charter</button>
         <button class="btn small" data-project-delete="${p.id}">Delete</button>`
      ])
    );
  }

  function tableHTML(headers, rows) {
    return `<thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${
      rows.length ? rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('') :
      `<tr><td colspan="${headers.length}">No records yet.</td></tr>`
    }</tbody>`;
  }

  function createProject(data) {
    const project = {
      id: uid('project'),
      createdAt: new Date().toISOString(),
      title: nl(data.title),
      line: data.line || 'Line 1',
      equipment: data.equipment || '',
      process: data.process || '',
      priority: data.priority || 'Medium',
      status: data.status || 'Not Started',
      targetDate: data.targetDate || addBusinessDays(todayISO(), data.effort || 4),
      effort: Number(data.effort) || 4,
      problem: data.problem || '',
      businessCase: data.businessCase || '',
      scope: data.scope || '',
      safetyImpact: data.safetyImpact || 'None known',
      qualityImpact: data.qualityImpact || 'None known',
      deliveryImpact: data.deliveryImpact || 'None known',
      costImpact: data.costImpact || 'None known',
      stakeholders: data.stakeholders || '',
      risks: data.risks || '',
      successCriteria: data.successCriteria || ''
    };
    state.projects.unshift(project);
    createTaskFromProject(project);
    saveState();
    return project;
  }

  function createTaskFromProject(p) {
    state.tasks.unshift({
      id: uid('task'),
      projectId: p.id,
      title: `Next action: ${recommendedAction(p)}`,
      line: p.line,
      owner: 'Engineering',
      due: addBusinessDays(todayISO(), Math.min(p.effort || 2, 7)),
      effort: Math.min(Number(p.effort) || 1, 4),
      priority: p.priority,
      done: false
    });
  }

  function charterText(p) {
    const nextDate = addBusinessDays(todayISO(), Math.min(p.effort || 4, 7));
    const gate = [
      p.problem ? 'PASS - Problem stated.' : 'MISS - Add a measurable problem statement.',
      p.businessCase ? 'PASS - Business case stated.' : 'MISS - Add SQDC business case.',
      p.scope ? 'PASS - Scope stated.' : 'MISS - Add scope / out-of-scope boundaries.',
      p.risks ? 'PASS - Risks stated.' : 'MISS - Add known risks and blockers.',
      p.successCriteria ? 'PASS - Success criteria stated.' : 'MISS - Define measurable acceptance criteria.'
    ];
    return `# Project Charter — ${p.title}

## Executive Summary
${p.title} is a ${p.priority} project for ${p.line} / ${p.equipment || p.process || 'TBD'}.
Current status is ${p.status}. Target completion date is ${p.targetDate || 'TBD'}.
Recommended next action: ${recommendedAction(p)}
Suggested next-action date: ${nextDate}

## 1. Problem Statement
${nl(p.problem)}

## 2. Business Case / SQDC Impact
- Safety: ${p.safetyImpact}
- Quality: ${p.qualityImpact}
- Delivery: ${p.deliveryImpact}
- Cost: ${p.costImpact}

${nl(p.businessCase)}

## 3. Scope
${nl(p.scope)}

## 4. Stakeholders
${nl(p.stakeholders)}

## 5. Deliverables
- Approved project charter
- Current-state review
- BOM / spare parts review where applicable
- Maintenance / contractor work package where applicable
- Risk register and action tracker
- Final verification and lessons learned

## 6. Risks / Blockers
${nl(p.risks)}

## 7. Success Criteria
${nl(p.successCriteria)}

## 8. 7-Hour Workday Plan
Assumption: one workday equals 7 productive hours.
Estimated effort: ${p.effort || 0} hours.
Suggested first milestone date: ${nextDate}

## 9. Charter Quality Gate
${gate.map(x => `- ${x}`).join('\n')}

## 10. Manager-Ready Ask
Decision / support needed: confirm priority, resources, and timing for ${p.line}.
Engineering recommendation: proceed with controlled planning, verify drawings/manuals/BOM, and escalate any blocker that threatens safety, quality, delivery, or cost.
`;
  }

  function renderBomTable() {
    $('#bomTable').innerHTML = tableHTML(
      ['Conf.', 'Item', 'Qty', 'Component', 'Manufacturer', 'Part No.', 'Material / Spec', 'Supplier', 'Criticality', 'Source', 'Actions'],
      state.bomItems.map(item => [
        confidenceBadge(item.confidence),
        esc(item.itemNo || ''),
        esc(item.qty || ''),
        esc(item.component || ''),
        esc(item.manufacturer || ''),
        esc(item.partNo || ''),
        esc(item.material || ''),
        esc(item.supplier || ''),
        esc(item.criticality || ''),
        esc(item.sourceName || ''),
        `<button class="btn small" data-spare-one="${item.id}">Spare</button>
         <button class="btn small" data-quote-one="${item.id}">Quote</button>
         <button class="btn small" data-bom-delete="${item.id}">Delete</button>`
      ])
    );
  }

  function confidenceBadge(conf) {
    const cls = conf >= 80 ? 'green' : conf >= 55 ? 'yellow' : 'red';
    return `<span class="badge ${cls}">${conf}%</span>`;
  }

  function parseBomText(text, meta = {}) {
    const lines = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const items = [];
    const delimiters = [/\t+/, /\s{2,}/, /\s*\|\s*/, /\s*,\s*/];

    lines.forEach((line, idx) => {
      if (/^(item|qty|quantity|part\s*no|description|bill of materials|bom)$/i.test(line)) return;
      let parts = [];
      for (const d of delimiters) {
        parts = line.split(d).map(x => x.trim()).filter(Boolean);
        if (parts.length >= 3) break;
      }
      if (parts.length < 3) {
        const guess = line.match(/^(\d+)?\s*[-.)]?\s*(\d+(?:\.\d+)?)?\s*(ea|each|pcs|pc|qty)?\s*(.*)$/i);
        if (guess && guess[4]?.length > 4) parts = [guess[1] || String(idx + 1), guess[2] || '1', guess[4]];
      }
      if (parts.length < 3) return;

      const itemNo = parts[0]?.match(/\d+/)?.[0] || String(idx + 1);
      let qty = parts[1]?.match(/\d+(\.\d+)?/)?.[0] || '1';
      let component = parts.slice(2).join(' ');
      let manufacturer = extractManufacturer(component);
      let partNo = extractPartNo(component);
      let material = extractMaterial(component);
      let supplier = recommendSupplier(component);
      let criticality = inferCriticality(component);
      let conf = 55 + (partNo ? 15 : 0) + (manufacturer ? 10 : 0) + (qty ? 5 : 0) + (material ? 5 : 0);
      if (component.length > 18) conf += 8;
      conf = Math.min(95, conf);
      items.push({
        id: uid('bom'),
        createdAt: new Date().toISOString(),
        itemNo,
        qty,
        component: cleanupComponent(component),
        manufacturer,
        partNo,
        material,
        supplier,
        criticality,
        sourceName: meta.sourceName || 'Pasted text',
        line: meta.line || '',
        equipment: meta.equipment || '',
        confidence: conf,
        notes: ''
      });
    });

    return items;
  }

  function cleanupComponent(s) {
    return s.replace(/\b(part\s*no\.?|p\/n|pn|mfg|manufacturer)\b[:#]?\s*/ig, '').replace(/\s{2,}/g, ' ').trim();
  }

  function extractPartNo(s) {
    const patterns = [
      /\b(?:p\/n|pn|part\s*no\.?|part\s*number)\s*[:#-]?\s*([A-Z0-9][A-Z0-9._\-\/]{3,})/i,
      /\b([A-Z]{1,5}[-_]?\d{3,}[A-Z0-9._\-\/]*)\b/,
      /\b(\d{3,}[-_\/][A-Z0-9._\-\/]{2,})\b/
    ];
    for (const p of patterns) {
      const m = s.match(p);
      if (m) return m[1].toUpperCase();
    }
    return '';
  }

  function extractManufacturer(s) {
    const known = ['SKF', 'Timken', 'Rexnord', 'Browning', 'Dodge', 'Parker', 'Festo', 'SMC', 'Allen-Bradley', 'Rockwell', 'Siemens', 'Banner', 'Keyence', 'Norgren', 'Gates', 'Baldor', 'SEW', 'Nord', 'Enerpac'];
    return known.find(k => new RegExp(`\\b${k.replace('-', '[- ]?')}\\b`, 'i').test(s)) || '';
  }

  function extractMaterial(s) {
    const mats = ['4140', '1018', '1045', 'A2', 'D2', 'H13', 'stainless', 'aluminum', 'bronze', 'brass', 'UHMW', 'Delrin', 'nylon', 'ductile iron', 'gray iron', 'cast iron'];
    return mats.find(m => new RegExp(`\\b${m}\\b`, 'i').test(s)) || '';
  }

  function recommendSupplier(component) {
    const s = component.toLowerCase();
    let best = state.suppliers[0];
    let score = -1;
    for (const row of state.suppliers) {
      const words = row.keywords.toLowerCase().split(/\s+/);
      const hit = words.reduce((sum, w) => sum + (s.includes(w) ? 1 : 0), 0);
      if (hit > score) { score = hit; best = row; }
    }
    return best?.supplier || 'Approved supplier';
  }

  function inferCriticality(component) {
    const s = component.toLowerCase();
    if (/guard|safety|brake|hoist|lift|hydraulic|plc|drive|sensor|bearing|pump|gearbox|cylinder/.test(s)) return 'A - Critical';
    if (/belt|chain|seal|roller|valve|fixture|tooling|core/.test(s)) return 'B - Important';
    return 'C - Routine';
  }

  function spareSheet(item) {
    return `## Spare Part Setup Sheet — ${item.component}

- Part name: ${item.component}
- OEM / Part number: ${item.partNo || 'TBD'}
- Manufacturer: ${item.manufacturer || 'TBD'}
- Supplier recommendation: ${item.supplier || 'TBD'}
- Line used on: ${item.line || 'TBD'}
- Equipment used on: ${item.equipment || 'TBD'}
- Quantity installed / required: ${item.qty || 'TBD'}
- Criticality: ${item.criticality || 'TBD'}
- Suggested crib quantity: ${item.criticality?.startsWith('A') ? '2 minimum or review by asset criticality' : item.criticality?.startsWith('B') ? '1 minimum / review lead time' : 'As needed'}
- Suggested reorder point: ${item.criticality?.startsWith('A') ? '1' : '0-1 depending usage'}
- Lead time: TBD from quote
- Source: ${item.sourceName || 'TBD'}
- Extraction confidence: ${item.confidence}%
- Human review required: ${item.confidence < 80 ? 'YES' : 'Verify before crib creation'}
- Notes: Confirm revision, dimensions, and approved supplier before crib setup.
`;
  }

  function quoteEmail(item) {
    return `Subject: RFQ Request — ${item.component} — ${item.partNo || 'Part Number TBD'}

Hello,

Please provide price, lead time, availability, and any recommended alternates for the following component:

- Component: ${item.component}
- Part number: ${item.partNo || 'TBD'}
- Manufacturer: ${item.manufacturer || 'TBD'}
- Quantity: ${item.qty || 'TBD'}
- Material / specification: ${item.material || 'TBD'}
- Application: ${item.line || 'TBD'} / ${item.equipment || 'TBD'}
- Criticality: ${item.criticality || 'TBD'}
- Source reference: ${item.sourceName || 'TBD'}

Please include:
1. Unit price
2. Lead time
3. Minimum order quantity
4. Recommended alternate part, if applicable
5. Datasheet or drawing, if available

Thank you.
`;
  }

  function maintenanceText(m) {
    const due = m.targetDate || addBusinessDays(todayISO(), m.effort || 3);
    return `# Maintenance Work Package — ${nl(m.title)}

## 1. Purpose
Resolve: ${nl(m.problem)}

## 2. Equipment / Line / Asset
- Line / area: ${nl(m.line)}
- Equipment / asset: ${nl(m.equipment)}
- Priority: ${nl(m.priority)}
- Needed by: ${due}
- Estimated labor: ${m.effort || 'TBD'} hours

## 3. Safety Requirements
${nl(m.safety)}

Minimum expectations:
- Review applicable LOTO procedure before work begins.
- Identify all energy sources before opening, removing, adjusting, or reaching into equipment.
- Barricade work area where needed.
- Stop and contact engineering/supervision if the actual condition does not match this work package.

## 4. Required Tools and Materials
${nl(m.toolsParts)}

## 5. Pre-Checks
- Confirm correct equipment and line.
- Confirm production window / downtime approval.
- Confirm parts are on hand.
- Confirm drawings/manuals/photos are available.
- Confirm guards and safety devices will be restored before restart.

## 6. Step-by-Step Work Instructions
${formatKnownSteps(m.knownSteps)}

## 7. Inspection / Verification
- Verify installation is complete and secure.
- Verify fasteners are tightened and marked where appropriate.
- Verify clearances, alignment, travel path, and interference points.
- Verify no tools, rags, parts, or debris remain in equipment.
- Verify guarding and safety devices are restored.

## 8. Acceptance Criteria
- Equipment functions as intended.
- No abnormal noise, vibration, rubbing, leakage, binding, or visible damage.
- Safety devices and guards are in place.
- Production / engineering accepts result.
- Photos are attached after completion.

## 9. Call Engineering If
- Required parts do not match the actual equipment.
- Drawing/manual does not match field condition.
- Additional fabrication or machining is required.
- Any safety concern is discovered.
- Work cannot be completed inside the approved window.

## 10. Completion Signoff
- Maintenance technician:
- Date/time completed:
- Engineering verification:
- Operations acceptance:
`;
  }

  function formatKnownSteps(steps) {
    if (!steps?.trim()) {
      return [
        '1. Make equipment safe per approved LOTO procedure.',
        '2. Inspect current condition and compare against requested outcome.',
        '3. Remove or adjust affected components as required.',
        '4. Install replacement / modified components.',
        '5. Verify alignment, clearance, fastening, and operation.',
        '6. Restore guarding and remove tools/materials.',
        '7. Perform dry-run or controlled restart with operations present.'
      ].join('\n');
    }
    return steps.split(/\r?\n/).filter(Boolean).map((s, i) => `${i + 1}. ${s.replace(/^\d+[.)]\s*/, '')}`).join('\n');
  }

  function qualityText(q) {
    const rpn = (Number(q.severity) || 1) * (Number(q.occurrence) || 1) * (Number(q.detection) || 1);
    return `# Quality / Six Sigma Pack — ${nl(q.title)}

## Event Summary
- Type: ${nl(q.type)}
- Line / area: ${nl(q.line)}
- Process / iron: ${nl(q.process)}
- Owner: ${nl(q.owner)}
- RPN-style score: ${rpn}

## Define
Problem statement:
${nl(q.problem)}

Business impact:
- Safety: evaluate operator exposure, ergonomics, hot metal, equipment, and handling risk.
- Quality: evaluate scrap, rework, defect escape, dimensional impact, and customer risk.
- Delivery: evaluate containment capacity and production interruption.
- Cost: evaluate scrap, rework, tooling, maintenance, sorting, and premium freight risk.

## Measure
Data required:
- Defect count by shift / line / part number
- Scrap and rework quantity
- Detection point
- Photos of defect and location
- Recent process changes
- Machine/tooling condition
- Material / sand / binder / catalyst / temperature / CNC setup records where relevant

## Analyze
Suspected causes:
${nl(q.causes)}

5 Why starter:
1. Why did the issue occur? ${firstLine(q.causes) || 'TBD'}
2. Why was that condition present? TBD
3. Why was it not detected earlier? TBD
4. Why did the current control fail? TBD
5. What system control must be changed? TBD

Fishbone categories:
- Man: training, setup method, inspection technique
- Machine: wear, alignment, maintenance, calibration
- Method: work instruction, parameter, reaction plan
- Material: iron, sand, binder, catalyst, insert, supplier
- Measurement: gage, inspection frequency, sample size
- Environment: temperature, humidity, contamination, handling

## Improve
Containment:
${nl(q.containment)}

Recommended actions:
- Protect the customer / downstream process first.
- Verify the defect definition with photos and acceptance criteria.
- Confirm actual process parameters vs standard.
- Check tooling/equipment condition.
- Run controlled trial before permanent change.
- Update control plan and standard work if countermeasure is validated.

## Control
- Add reaction plan.
- Update control plan / inspection checklist.
- Define audit frequency.
- Assign owner and due date.
- Verify before/after results.
`;
  }

  function pfmeaText(q) {
    const rpn = (Number(q.severity) || 1) * (Number(q.occurrence) || 1) * (Number(q.detection) || 1);
    return `Process Step | Failure Mode | Effect | S | Cause | O | Current Control | D | RPN | Recommended Action | Owner | Due
---|---|---:|---:|---|---:|---|---:|---:|---|---|---
${q.process || 'Process'} | ${q.title || 'Issue'} | Scrap/rework/customer risk | ${q.severity || 7} | ${firstLine(q.causes) || 'TBD'} | ${q.occurrence || 4} | Current inspection / operator checks | ${q.detection || 5} | ${rpn} | Verify root cause, improve control, update reaction plan | ${q.owner || 'TBD'} | TBD
${q.process || 'Process'} | Defect not detected | Escape / downstream disruption | ${q.severity || 7} | Inadequate detection method | ${q.occurrence || 4} | Visual / sample check | ${q.detection || 5} | ${rpn} | Strengthen inspection method and layered audit | ${q.owner || 'TBD'} | TBD`;
  }

  function controlPlanText(q) {
    return `Process | Product/Process Characteristic | Spec / Requirement | Method | Frequency | Owner | Reaction Plan
---|---|---|---|---|---|---
${q.process || 'Process'} | Defect condition: ${q.title || 'TBD'} | No known defect allowed / per print | Visual / dimensional / process check | Start-up + defined interval | ${q.owner || 'TBD'} | Contain, notify engineering/quality, verify equipment/tooling/process
${q.process || 'Process'} | Critical process parameter | Standard setting TBD | Parameter check / record review | Each run / shift | ${q.owner || 'TBD'} | Stop and correct before release`;
  }

  function processText(p) {
    const isCnc = /CNC/i.test(p.type);
    return `# Process Plan — ${nl(p.title)}

## 1. Purpose
Create a controlled ${nl(p.type)} plan for ${nl(p.line)} / ${nl(p.asset)}.

## 2. Inputs
${nl(p.inputs)}

## 3. Bill of Process Draft
1. Confirm current print / model / manual / recipe revision.
2. Verify equipment and tooling readiness.
3. Confirm material and consumables are available.
4. Run setup and pre-checks.
5. Execute controlled trial / production run.
6. Inspect output against acceptance criteria.
7. Record results, issues, parameter changes, and signoffs.
8. Update standard work, control plan, and lessons learned.

## 4. Critical Parameters
${nl(p.parameters)}

${isCnc ? `## 5. CNC Readiness Checklist
- Verify CNC program revision.
- Verify fixture, jaws, stops, datums, clamps, and torque requirements.
- Verify tool list, offsets, inserts, tool life, and backup tools.
- Verify first-piece inspection plan.
- Verify stock allowance and casting variation risk.
- Verify chip/coolant evacuation and operator access.
` : `## 5. Foundry / Process Readiness Checklist
- Verify tooling condition.
- Verify sand/core/mold/material condition where applicable.
- Verify process settings and documented standard.
- Verify venting, clamping, handling, cure, pour, and cooling considerations where applicable.
- Verify operator and maintenance support.
`}

## 6. Checks / Acceptance Criteria
${nl(p.checks)}

## 7. Risks
- Drawing / revision mismatch
- Tooling wear or fixture misalignment
- Process parameter drift
- Material variation
- Operator method variation
- Inspection method not defined
- Production interruption

## 8. Required Signoffs
- Engineering:
- Operations:
- Quality:
- Maintenance:
- Safety, if required:
`;
  }

  function contractorText(c) {
    return `# Contractor Work Package — ${nl(c.title)}

## 1. Contractor / Supplier
${nl(c.contractor)}

## 2. Work Area
- Line / area: ${nl(c.line)}
- Shutdown required: ${nl(c.shutdown)}
- Hot work: ${nl(c.hotwork)}
- Lift equipment: ${nl(c.lift)}

## 3. Scope of Work
${nl(c.scope)}

## 4. Safety / Access / Utilities
${nl(c.safety)}

Pre-job requirements:
- Confirm site access and required approvals.
- Confirm LOTO / hot work / lift plan / confined space requirements if applicable.
- Confirm work boundary and production interaction.
- Confirm who escorts contractor and who accepts completed work.

## 5. Deliverables / Acceptance Criteria
${nl(c.deliverables)}

## 6. Daily Check-In
- Contractor on site:
- Work completed today:
- Issues / blockers:
- Safety concerns:
- Plan for next work period:

## 7. Completion Signoff
- Contractor representative:
- Engineering:
- Maintenance:
- Operations:
- Date:
`;
  }


  function decisionBriefText(d) {
    const by = d.requiredBy || addBusinessDays(todayISO(), 3);
    return `# Executive Decision Brief — ${nl(d.topic)}

## Decision Required
${nl(d.recommendation)}

## Required By
${by}

## SQDC Risk
- Line / area: ${nl(d.line)}
- Risk level: ${nl(d.risk)}
- Safety: review before execution.
- Quality: confirm print, process, and inspection impact.
- Delivery: confirm production window and outage constraints.
- Cost: confirm quote, labor, downtime, and spare-part impact.

## Current Situation
${nl(d.situation)}

## Options Considered
${nl(d.options)}

## Recommended Path
${nl(d.recommendation)}

## Consequence If No Decision
${nl(d.consequence)}

## Suggested Next Actions
1. Confirm decision owner today.
2. Confirm required resources within 1 business day.
3. Lock the next action date: ${by}.
4. If not approved by the required date, escalate in the next weekly manager update.

## Executive Ask
Approve the recommended path or identify the required alternative owner/date.`;
  }

  function meetingPackText(m) {
    const date = m.date || todayISO();
    return `# Meeting Fast Pack — ${nl(m.title)}

## Meeting Control
- Type: ${nl(m.type)}
- Date: ${date}
- Duration: ${nl(m.duration)}
- Attendees: ${nl(m.attendees)}

## Purpose
${nl(m.purpose)}

## Recommended Agenda
1. Confirm objective and required decision.
2. Review current SQDC impact.
3. Review open blockers and owners.
4. Confirm maintenance / operations / quality / supplier support.
5. Assign due dates and escalation triggers.
6. Confirm what goes into the manager update.

## Pre-Read
${nl(m.notes)}

## Meeting Minutes Template
- Decision made:
- Actions assigned:
- Owner / due date:
- Risks elevated:
- Support needed:
- Next review date:

## Follow-Up Email Draft
Subject: Follow-up — ${nl(m.title)}

Team,

Thank you for the support today. Below is the controlled follow-up from the meeting.

Decision / alignment:
- TBD

Actions:
- Owner — Action — Due date
- Owner — Action — Due date

Open risks:
- TBD

Next checkpoint:
- TBD

Regards,
Engineering`;
  }

  function mocText(m) {
    return `# Change Impact / MOC Review — ${nl(m.title)}

## Change Overview
- Change type: ${nl(m.type)}
- Line / area: ${nl(m.line)}
- Target date: ${nl(m.targetDate || addBusinessDays(todayISO(), 5))}

## Reason for Change
${nl(m.reason)}

## Affected Documents / Assets
${nl(m.documents)}

## Known Risks
${nl(m.risks)}

## Required Review Gates
- Safety review complete.
- Quality impact reviewed.
- Maintenance impact reviewed.
- Operations impact reviewed.
- Spare parts / crib impact reviewed.
- Print / BOM / manual / work instruction impact reviewed.
- PFMEA / control plan impact reviewed if process or product quality can change.
- Training / communication requirement identified.
- Restart / acceptance criteria defined.

## Hidden-Risk Questions
1. Does this change alter a datum, fit, form, function, or inspection method?
2. Does this change create a new failure mode?
3. Does this require a spare-part setup, reorder point, or vendor quote?
4. Does maintenance need updated work instructions?
5. Does the operator need a new standard work point?
6. Does the change need a trial run before production release?
7. What would make this change fail after handoff?

## Release Criteria
- Owner:
- Approver:
- Evidence required:
- Photos required:
- Before/after measurement:
- Effective date:
- Lessons learned captured:`;
  }

  function benefitText(b) {
    return `# Promotion Evidence / Benefits Log — ${nl(b.project)}

## Business Category
${nl(b.category)}

## Before / Baseline
${nl(b.baseline)}

## After / Result
${nl(b.result)}

## Estimated Annual Impact
${nl(b.impact)}

## People / Areas Affected
${nl(b.people)}

## Actions I Personally Drove
${nl(b.actions)}

## Executive-Ready Achievement Statement
Led ${nl(b.project)} to improve ${nl(b.category).toLowerCase()} performance by moving from "${nl(b.baseline)}" to "${nl(b.result)}." Coordinated cross-functional action, documented risks, drove follow-up, and created a repeatable control method. Estimated impact: ${nl(b.impact)}.

## STAR Interview / Review Version
- Situation: ${nl(b.baseline)}
- Task: Improve ${nl(b.category).toLowerCase()} performance while protecting foundry SQDC.
- Action: ${nl(b.actions)}
- Result: ${nl(b.result)}; impact ${nl(b.impact)}.

## Evidence To Attach
- Charter
- Before/after data
- Photos
- Weekly update excerpts
- Maintenance work pack
- BOM / quote / crib setup record
- PFMEA / control plan / standard work update
- Manager approval or stakeholder feedback`;
  }

  function redTeamReviewText(text) {
    const t = text || '';
    const checks = [
      ['Owner named', /\b(owner|owned by|responsible|assigned to)\b/i.test(t)],
      ['Due date present', /\b(due|target|by|date|deadline)\b/i.test(t) || /\d{4}-\d{2}-\d{2}/.test(t)],
      ['Safety impact stated', /\bsafety|LOTO|guard|hazard|risk\b/i.test(t)],
      ['Quality impact stated', /\bquality|defect|scrap|rework|inspection|control plan|PFMEA\b/i.test(t)],
      ['Delivery impact stated', /\bdelivery|schedule|production|downtime|throughput|line down\b/i.test(t)],
      ['Cost impact stated', /\bcost|quote|savings|labor|spend|budget|scrap cost\b/i.test(t)],
      ['Decision / ask clear', /\b(decision|approve|approval|ask|need from|support needed)\b/i.test(t)],
      ['Next action clear', /\b(next action|next step|follow up|action item)\b/i.test(t)]
    ];
    const missing = checks.filter(([, pass]) => !pass).map(([name]) => `- ${name}`).join('\n') || '- No major structure gaps detected by rule check.';
    const passed = checks.filter(([, pass]) => pass).map(([name]) => `- ${name}`).join('\n') || '- None detected.';

    return `# Red-Team Review

## Passed Checks
${passed}

## Gaps To Fix Before Sending
${missing}

## Engineering Critique
- Tighten the problem statement so it is measurable.
- Make the management ask explicit.
- Add owner, due date, and consequence if delayed.
- Separate facts from assumptions.
- Include SQDC impact even when the impact is "none known."
- Replace vague phrases like "look into," "support," and "help with" with controlled action verbs.

## Recommended Executive Format
1. Situation
2. SQDC impact
3. Decision or support needed
4. Options considered
5. Recommended path
6. Owner / due date
7. Risk if delayed

## Rewritten Opening Template
Current situation: [fact-based problem].
Impact: [safety / quality / delivery / cost].
Decision needed: [specific ask].
Recommended next action: [owner] to [action] by [date].`;
  }

  function firstLine(s) {
    return (s || '').split(/\r?\n|[.;]/).map(x => x.trim()).filter(Boolean)[0] || '';
  }

  function generateWeeklyReportText(opts = {}) {
    const open = state.projects.filter(p => p.status !== 'Complete');
    const completed = state.projects.filter(p => p.status === 'Complete').slice(0, 8);
    const high = open.filter(isHighRisk).sort((a, b) => projectScore(b) - projectScore(a)).slice(0, 8);
    const byLine = groupBy(open, p => p.line);
    const notes = $('#reportNotes')?.value || '';
    const audience = $('#reportAudience')?.value || 'Manager';
    const week = $('#reportWeek')?.value || todayISO();

    return `# Weekly Foundry Engineering Update — ${week}

Audience: ${audience}
Prepared by: Engineering
Operating assumption: 7 productive engineering hours per day.

## Executive Summary
- Open projects: ${open.length}
- High-risk / blocked items: ${high.length}
- BOM / spare part candidates captured: ${state.bomItems.length}
- Completed projects recorded: ${completed.length}
- Primary management focus: unblock work that affects safety, quality, delivery, or cost.

${notes ? `Special notes:\n${notes}\n` : ''}

## SQDC Status
### Safety
${sqdcLine('safetyImpact')}

### Quality
${sqdcLine('qualityImpact')}

### Delivery
${sqdcLine('deliveryImpact')}

### Cost
${sqdcLine('costImpact')}

## Line / Area Portfolio
${Object.entries(byLine).map(([line, ps]) => `- ${line}: ${ps.length} open project(s), ${ps.filter(isHighRisk).length} high-risk / blocked`).join('\n') || '- No open projects recorded.'}

## High-Risk / Blocked Items
${high.map((p, i) => `${i + 1}. ${p.title} — ${p.line} — ${p.status} — Next: ${recommendedAction(p)}`).join('\n') || 'No high-risk or blocked items recorded.'}

## Completed This Period
${completed.map(p => `- ${p.title} — ${p.line}`).join('\n') || 'No completed projects recorded in local system.'}

## Next Week Planned Work
${open.sort((a, b) => projectScore(b) - projectScore(a)).slice(0, 6).map(p => `- ${p.title}: ${recommendedAction(p)} Target: ${addBusinessDays(todayISO(), Math.min(p.effort || 2, 7))}`).join('\n') || '- Create first project charter.'}

## Decisions / Support Needed
${high.slice(0, 5).map(p => `- ${p.title}: leadership support may be required if blocker is not cleared by ${addBusinessDays(todayISO(), 7)}.`).join('\n') || '- None identified.'}

## Engineering Recommendation
Maintain focus on controlled charters, validated BOM/spare-parts setup, detailed maintenance work packages, and closed-loop quality actions. Do not allow undocumented work to become tribal knowledge.
`;
  }

  function sqdcLine(field) {
    const items = state.projects.filter(p => p.status !== 'Complete' && p[field] === 'High');
    if (!items.length) return 'No high-impact items currently flagged.';
    return items.map(p => `- ${p.title} (${p.line})`).join('\n');
  }

  function groupBy(arr, fn) {
    return arr.reduce((acc, x) => {
      const k = fn(x) || 'Unassigned';
      (acc[k] ||= []).push(x);
      return acc;
    }, {});
  }

  function renderSuppliers() {
    $('#supplierTable').innerHTML = tableHTML(
      ['Category', 'Supplier', 'Use', 'Keywords'],
      state.suppliers.map(s => [esc(s.category), esc(s.supplier), esc(s.use), esc(s.keywords)])
    );
  }

  function renderEquipment() {
    $('#equipmentTable').innerHTML = tableHTML(
      ['Line', 'Asset', 'Process', 'Criticality', 'Notes'],
      state.equipment.map(e => [esc(e.line), esc(e.asset), esc(e.process), esc(e.criticality), esc(e.notes)])
    );
  }

  function renderPromptLibrary() {
    $('#promptLibrary').value = `# Foundry Command Center Prompt Library

## BOM Extraction From Print / Manual
Extract a structured BOM from the uploaded print/manual. Return a table with: item number, quantity, component name, part number, manufacturer, material/spec, drawing zone/page, spare part yes/no, criticality A/B/C, suggested supplier, confidence score, and missing information. Do not guess. Flag uncertainty.

## Project Charter
Create an executive-ready project charter for [project] on [line/equipment]. Include problem statement, business case, scope, SQDC impact, stakeholders, risks, success criteria, 7-hour workday plan, and manager-ready ask.

## Maintenance Work Pack
Create a maintenance work instruction for [task]. Include purpose, safety, LOTO reminder, tools, parts, pre-checks, step-by-step instructions, acceptance criteria, photos required, and engineering signoff.

## Weekly Manager Update
Generate a weekly update with Safety, Quality, Delivery, Cost, completed actions, blocked items, decisions needed, next actions, and support required.

## Quality DMAIC
Create a DMAIC quality pack for [defect/process]. Include containment, data plan, suspected causes, 5 Why, fishbone categories, PFMEA draft, control plan draft, and verification plan.`;
    $('#aiBomPrompt').value = `You are a senior foundry/process/quality/tooling engineer. Extract a BOM from the uploaded print/manual/text.

Return a table with:
- item number
- quantity
- component name
- manufacturer
- part number
- material/specification
- drawing zone/page reference
- assembly location
- spare part yes/no
- wear item yes/no
- consumable yes/no
- custom fabricated yes/no
- purchased component yes/no
- criticality A/B/C
- suggested crib quantity
- suggested reorder point
- suggested quote source
- confidence score 0-100
- missing information

Rules:
- Do not guess.
- If uncertain, mark confidence low and explain what must be verified.
- Prefer executive-ready conservative wording.
- Include a spare-parts setup sheet and quote request draft for all critical items.`;
  }

  function exportCSV(type) {
    let rows = [];
    if (type === 'projects') rows = state.projects;
    if (type === 'bom') rows = state.bomItems;
    if (type === 'risks') rows = state.projects.filter(isHighRisk);
    const csv = toCSV(rows);
    downloadText(`${type}-${todayISO()}.csv`, csv);
  }

  function toCSV(rows) {
    if (!rows.length) return '';
    const keys = Object.keys(rows[0]).filter(k => typeof rows[0][k] !== 'object');
    return [keys.join(','), ...rows.map(r => keys.map(k => csvCell(r[k])).join(','))].join('\n');
  }

  function csvCell(v) {
    const s = String(v ?? '');
    return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function downloadText(filename, text) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  function loadDemoData() {
    state = initialState();
    const demoProjects = [
      {
        title: 'Line 2 Core Box Refurbish and Spare Parts Setup',
        line: 'Line 2',
        equipment: 'Cold box core tooling',
        process: 'Cold Box Coremaking',
        priority: 'High',
        status: 'Waiting on Supplier',
        targetDate: addBusinessDays(todayISO(), 21),
        effort: 14,
        problem: 'Core box wear is creating dimensional variation and unplanned maintenance support.',
        businessCase: 'Quality and delivery risk due to tooling wear, delayed repairs, and missing spare components.',
        scope: 'Identify worn components, extract BOM, quote critical spares, and create maintenance work package.',
        safetyImpact: 'Medium',
        qualityImpact: 'High',
        deliveryImpact: 'High',
        costImpact: 'Medium',
        stakeholders: 'Engineering, maintenance, core room operations, tooling supplier, quality.',
        risks: 'Drawing revision unknown; long lead-time components; supplier quote needed; shutdown window not confirmed.',
        successCriteria: 'Critical spares identified, quoted, crib setup initiated, and repair plan approved.'
      },
      {
        title: 'CNC Fixture Readiness for New Casting Revision',
        line: 'CNC',
        equipment: 'Fixture OP20',
        process: 'CNC / Machining',
        priority: 'High',
        status: 'In Progress',
        targetDate: addBusinessDays(todayISO(), 12),
        effort: 10,
        problem: 'New casting revision may affect datum stability and machining stock condition.',
        businessCase: 'Protect first-piece quality and avoid launch disruption.',
        scope: 'Review print, fixture contacts, tooling list, first-piece inspection, and cycle-time impact.',
        safetyImpact: 'Low',
        qualityImpact: 'High',
        deliveryImpact: 'Medium',
        costImpact: 'Medium',
        stakeholders: 'Manufacturing engineering, CNC operations, quality, tooling.',
        risks: 'Casting variation, datum mismatch, insufficient stock, tool-life unknown.',
        successCriteria: 'Approved setup sheet, first-piece acceptance, and no major fixture rework.'
      },
      {
        title: 'Line 4 Conveyor Guarding Maintenance Work Package',
        line: 'Line 4',
        equipment: 'Transfer conveyor',
        process: 'Mold Line',
        priority: 'Safety Critical',
        status: 'Blocked',
        targetDate: addBusinessDays(todayISO(), 5),
        effort: 6,
        problem: 'Guarding modification is required but maintenance needs detailed work steps and parts.',
        businessCase: 'Safety exposure and production downtime risk if work is not planned.',
        scope: 'Generate maintenance work package, confirm parts, schedule downtime, and verify installation.',
        safetyImpact: 'High',
        qualityImpact: 'None known',
        deliveryImpact: 'Medium',
        costImpact: 'Low',
        stakeholders: 'Safety, maintenance, operations, engineering.',
        risks: 'LOTO, pinch points, missing fasteners, outage window.',
        successCriteria: 'Guard installed, verified, photographed, and accepted by operations/safety.'
      }
    ];
    demoProjects.forEach(p => createProject(p));
    const demoBom = parseBomText(`1 | 2 EA | SKF 6205-2RS bearing for idler roller
2 | 1 EA | Allen-Bradley 42EF-P2MPB-F4 photoeye sensor
3 | 8 EA | 1/2-13 x 1.5 SHCS alloy steel fastener
4 | 1 EA | Custom machined H13 wear plate core box insert
5 | 2 EA | Parker hydraulic cylinder seal kit PK200-45`, { sourceName: 'Demo Manual - Line 2 Core Box', line: 'Line 2', equipment: 'Core box tooling' });
    state.bomItems.unshift(...demoBom);
    saveState();
    toast('Demo data loaded');
  }

  function attachEvents() {
    $('#nav').addEventListener('click', e => {
      const btn = e.target.closest('[data-view]');
      if (btn) setView(btn.dataset.view);
    });
    $('#mobileMenu').addEventListener('click', () => document.body.classList.toggle('nav-open'));
    $$('[data-nav-target]').forEach(btn => btn.addEventListener('click', () => setView(btn.dataset.navTarget)));

    $$('[data-quick]').forEach(btn => btn.addEventListener('click', () => {
      const q = btn.dataset.quick;
      setView(q === 'charter' ? 'projects' : q === 'bom' ? 'bom' : 'reports');
      if (q === 'weekly') $('#generateWeeklyReport').click();
    }));

    $('#newProjectBtn').addEventListener('click', () => $('#newProjectDialog').showModal());
    $('#dialogGoProject').addEventListener('click', () => setTimeout(() => setView('projects'), 30));
    $('#sampleBtn').addEventListener('click', loadDemoData);
    $('#refreshPlanBtn').addEventListener('click', renderAttackPlan);
    $('#projectSearch').addEventListener('input', renderProjectsTable);

    $('#projectForm').addEventListener('submit', e => {
      e.preventDefault();
      const p = createProject(getFormData(e.target));
      $('#charterOutput').value = charterText(p);
      toast('Project saved and charter generated');
    });
    $('#generateOnlyCharter').addEventListener('click', () => {
      const p = { id: 'draft', ...getFormData($('#projectForm')) };
      $('#charterOutput').value = charterText(p);
      toast('Draft charter generated');
    });
    $('#clearProjectForm').addEventListener('click', () => $('#projectForm').reset());

    $('#bomFile').addEventListener('change', async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      $('#bomForm textarea[name="bomText"]').value = text;
      $('#bomForm input[name="sourceName"]').value ||= file.name;
      toast('File loaded into BOM intake');
    });
    $('#bomForm').addEventListener('submit', e => {
      e.preventDefault();
      const data = getFormData(e.target);
      const items = parseBomText(data.bomText || '', data);
      if (!items.length) return toast('No BOM-like lines found. Try CSV/table text or paste AI-extracted text.');
      state.bomItems.unshift(...items);
      saveState();
      toast(`${items.length} BOM candidates extracted`);
    });
    $('#loadBomExample').addEventListener('click', () => {
      $('#bomForm textarea[name="bomText"]').value = `10 | 2 EA | SKF 6310-2RS Bearing assembly conveyor head shaft
20 | 1 EA | Parker hydraulic cylinder seal kit PK-44
30 | 1 EA | Allen-Bradley PowerFlex 525 drive 25B-D010N104
40 | 4 EA | Custom fabricated 4140 wear shoe, drawing zone C4
50 | 12 EA | 3/8-16 x 1.25 grade 8 bolt with washer`;
      $('#bomForm input[name="sourceName"]').value = 'Example print/manual extraction';
      toast('Example BOM text loaded');
    });
    $('#clearBom').addEventListener('click', () => $('#bomForm').reset());
    $('#generateSpareSheets').addEventListener('click', () => {
      $('#spareOutput').value = state.bomItems.map(spareSheet).join('\n---\n');
      toast('Spare sheets generated');
    });
    $('#generateQuoteEmails').addEventListener('click', () => {
      $('#quoteOutput').value = state.bomItems.map(quoteEmail).join('\n---\n');
      toast('Quote emails generated');
    });

    $('#maintForm').addEventListener('submit', e => {
      e.preventDefault();
      $('#maintenanceOutput').value = maintenanceText(getFormData(e.target));
      toast('Maintenance work pack generated');
    });
    $('#clearMaintForm').addEventListener('click', () => $('#maintForm').reset());

    $('#qualityForm').addEventListener('submit', e => {
      e.preventDefault();
      const data = getFormData(e.target);
      $('#qualityOutput').value = qualityText(data);
      $('#pfmeaOutput').value = pfmeaText(data);
      $('#controlPlanOutput').value = controlPlanText(data);
      toast('Quality / DMAIC pack generated');
    });
    $('#clearQualityForm').addEventListener('click', () => $('#qualityForm').reset());

    $('#processForm').addEventListener('submit', e => {
      e.preventDefault();
      $('#processOutput').value = processText(getFormData(e.target));
      toast('Process plan generated');
    });
    $('#clearProcessForm').addEventListener('click', () => $('#processForm').reset());

    $('#contractorForm').addEventListener('submit', e => {
      e.preventDefault();
      $('#contractorOutput').value = contractorText(getFormData(e.target));
      toast('Contractor package generated');
    });
    $('#clearContractorForm').addEventListener('click', () => $('#contractorForm').reset());

    $('#decisionForm').addEventListener('submit', e => {
      e.preventDefault();
      $('#decisionOutput').value = decisionBriefText(getFormData(e.target));
      toast('Decision brief generated');
    });
    $('#clearDecisionForm').addEventListener('click', () => $('#decisionForm').reset());

    $('#meetingForm').addEventListener('submit', e => {
      e.preventDefault();
      $('#meetingOutput').value = meetingPackText(getFormData(e.target));
      toast('Meeting pack generated');
    });
    $('#clearMeetingForm').addEventListener('click', () => $('#meetingForm').reset());

    $('#mocForm').addEventListener('submit', e => {
      e.preventDefault();
      $('#mocOutput').value = mocText(getFormData(e.target));
      toast('Change impact review generated');
    });
    $('#clearMocForm').addEventListener('click', () => $('#mocForm').reset());

    $('#benefitForm').addEventListener('submit', e => {
      e.preventDefault();
      $('#benefitOutput').value = benefitText(getFormData(e.target));
      toast('Promotion evidence generated');
    });
    $('#clearBenefitForm').addEventListener('click', () => $('#benefitForm').reset());

    $('#runRedTeam').addEventListener('click', () => {
      $('#redTeamOutput').value = redTeamReviewText($('#redTeamInput').value);
      toast('Red-team review complete');
    });
    $('#clearRedTeam').addEventListener('click', () => {
      $('#redTeamInput').value = '';
      $('#redTeamOutput').value = '';
    });

    $('#generateWeeklyReport').addEventListener('click', () => {
      $('#weeklyOutput').value = generateWeeklyReportText();
      toast('Weekly update generated');
    });

    $('#resetSuppliers').addEventListener('click', () => {
      state.suppliers = defaultSuppliers;
      saveState();
      toast('Supplier library reset');
    });
    $('#addEquipmentBtn').addEventListener('click', () => {
      const line = prompt('Line / area?');
      const asset = prompt('Asset / equipment name?');
      if (!line || !asset) return;
      state.equipment.push({ line, asset, process: prompt('Process?') || '', criticality: prompt('Criticality?') || 'Medium', notes: prompt('Notes?') || '' });
      saveState();
      toast('Equipment added');
    });

    $('#exportBackupBtn').addEventListener('click', () => {
      downloadText(`foundry-command-center-backup-${todayISO()}.json`, JSON.stringify(state, null, 2));
    });
    $('#importBackupInput').addEventListener('change', async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const imported = JSON.parse(await file.text());
        state = { ...initialState(), ...imported };
        saveState();
        toast('Backup imported');
      } catch {
        toast('Import failed: invalid JSON');
      }
    });
    $('#wipeDataBtn').addEventListener('click', () => {
      if (!confirm('Wipe all local app data?')) return;
      state = initialState();
      saveState();
      toast('Local data wiped');
    });

    document.addEventListener('click', e => {
      const copyBtn = e.target.closest('[data-copy]');
      if (copyBtn) {
        const el = $(copyBtn.dataset.copy);
        navigator.clipboard?.writeText(el.value || el.textContent || '').then(() => toast('Copied to clipboard')).catch(() => toast('Copy failed'));
      }
      const dlBtn = e.target.closest('[data-download]');
      if (dlBtn) {
        const el = $(dlBtn.dataset.download);
        downloadText(dlBtn.dataset.filename || 'output.md', el.value || el.textContent || '');
      }
      const exportBtn = e.target.closest('[data-export]');
      if (exportBtn) exportCSV(exportBtn.dataset.export);

      const pCharter = e.target.closest('[data-project-charter]');
      if (pCharter) {
        const p = state.projects.find(x => x.id === pCharter.dataset.projectCharter);
        if (p) { $('#charterOutput').value = charterText(p); setView('projects'); toast('Charter loaded'); }
      }
      const pDel = e.target.closest('[data-project-delete]');
      if (pDel && confirm('Delete this project?')) {
        state.projects = state.projects.filter(x => x.id !== pDel.dataset.projectDelete);
        state.tasks = state.tasks.filter(x => x.projectId !== pDel.dataset.projectDelete);
        saveState(); toast('Project deleted');
      }
      const bDel = e.target.closest('[data-bom-delete]');
      if (bDel && confirm('Delete this BOM item?')) {
        state.bomItems = state.bomItems.filter(x => x.id !== bDel.dataset.bomDelete);
        saveState(); toast('BOM item deleted');
      }
      const spareOne = e.target.closest('[data-spare-one]');
      if (spareOne) {
        const item = state.bomItems.find(x => x.id === spareOne.dataset.spareOne);
        if (item) { $('#spareOutput').value = spareSheet(item); toast('Spare sheet generated'); }
      }
      const quoteOne = e.target.closest('[data-quote-one]');
      if (quoteOne) {
        const item = state.bomItems.find(x => x.id === quoteOne.dataset.quoteOne);
        if (item) { $('#quoteOutput').value = quoteEmail(item); toast('Quote email generated'); }
      }
    });

    // Install prompt
    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredPrompt = e;
      $('#installBtn').hidden = false;
    });
    $('#installBtn').addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      $('#installBtn').hidden = true;
    });
  }

  function setupDefaults() {
    $('#reportWeek').value = todayISO();
  }

  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./service-worker.js').catch(() => {});
    }
  }

  // Public-ish for debugging in browser console
  window.FCC = { state: () => state, saveState, loadDemoData, parseBomText, redTeamReviewText };

  document.addEventListener('DOMContentLoaded', () => {
    setupDefaults();
    attachEvents();
    renderAll();
    registerSW();
  });
})();