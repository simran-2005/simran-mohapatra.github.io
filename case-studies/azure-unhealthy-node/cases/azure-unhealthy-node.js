/*
 * Artifact Archives — case data
 * Case: "200 Tickets, One Unhealthy Node" (Azure, DXC Technology)
 *
 * Everything the replay shows lives in this file: map layout, chapters,
 * events, evidence text, and the "What I'd change" section.
 * The engine (assets/js/engine.js) knows nothing about this incident.
 *
 * Conventions
 *  - Resource names are fictional. Times are relative (T+hh:mm, Day n).
 *  - Ticket and log lines are illustrative, not copied from real systems.
 *  - The architecture is a simplified reconstruction.
 *
 * Event "effects" are cumulative: the engine builds the state at event N by
 * applying effects 1..N to initialState. Jumping anywhere is therefore safe.
 *
 * Edge routes: default (auto curve), 'over' (arc above), 'custom'
 * (fromSide/toSide + control points c1, c2 in map coordinates).
 *
 * Motion step types:
 *   { type: 'edge',   edge: '<edgeId>', reverse?: true, count?: n }
 *   { type: 'fan',    from: '<nodeId>', set: '<tileSet>' }   node -> tiles
 *   { type: 'gather', set: '<tileSet>', to: '<nodeId>' }     tiles -> node
 *   { type: 'layout' }                                       tiles re-arrange
 *   { type: 'pulse',  node: '<nodeId>' }
 *
 * revealFirst: true renders the event's resulting state (e.g. a newly
 * revealed node) before its motion plays.
 */
ArtifactArchives.registerCase({
  id: 'azure-unhealthy-node',
  title: '200 Tickets, One Unhealthy Node',
  summary:
    'Dozens of Azure VMs crashed in waves and flooded the queue with 200+ tickets. The cause sat two layers beneath them.',
  meta: [
    ['Environment', 'Enterprise Azure managed services'],
    ['Organization', 'DXC Technology'],
    ['My role', 'Cloud engineer, L2 incident responder'],
    ['Impact', '50–60 VMs · 200+ tickets'],
    ['Time to restore', '≈ 2 days (first occurrence)']
  ],
  disclaimer:
    'Simplified reconstruction. Resource names are fictional, times are relative, and ticket and log lines are illustrative.',

  /* ------------------------------------------------------------------ */
  map: {
    viewBox: [0, 34, 1000, 658],
    nodes: [
      { id: 'itsm', kind: 'itsm', icon: 'tickets', x: 14, y: 48, w: 196, h: 142,
        label: 'Tickets', sub: 'ServiceNow',
        info: {
          what: 'The ITSM queue where monitoring alerts became incident tickets.',
          role: 'Every alert opened a separate ticket, so one underlying fault showed up as 200+ unrelated-looking incidents.'
        } },
      { id: 'ops', icon: 'console', x: 236, y: 60, w: 168, h: 90,
        label: 'L2 responder', sub: 'DXC ops (me)',
        info: {
          what: 'The DXC operations team handling the incident. I was the cloud engineer investigating it.',
          role: 'Tested the network theory, correlated crash data, traced the cause to the cluster node and escalated to Microsoft with evidence.'
        } },
      { id: 'vnet', icon: 'network', x: 428, y: 60, w: 168, h: 90,
        label: 'Network path', sub: 'virtual network',
        info: {
          what: 'The virtual network path between the VMs and their dependencies.',
          role: 'First suspect. Checks found no drop that explained the irregular crash pattern.'
        } },
      { id: 'db', icon: 'database', x: 620, y: 60, w: 168, h: 90,
        label: 'DB server', sub: 'log source',
        info: {
          what: 'A database server whose logs recorded the state of the underlying cluster node.',
          role: 'Its logs showed the cluster node was down. That was the first signal pointing beneath the VMs.'
        } },
      { id: 'msft', icon: 'support', x: 812, y: 60, w: 168, h: 90,
        label: 'Microsoft', sub: 'Tier-3 support',
        info: {
          what: 'Microsoft support engineers with visibility into the platform layer.',
          role: 'Received the evidence package, worked through the migration and node restart, and later found the switch instability.'
        } },
      { id: 'nodeA', icon: 'server', x: 170, y: 480, w: 230, h: 92,
        label: 'Cluster node A', sub: 'host node-a',
        info: {
          what: 'The physical cluster node hosting the affected VMs.',
          role: 'Unhealthy. It kept trying to restart, and each attempt force-shut down the VMs on it.'
        } },
      { id: 'nodeB', icon: 'server', x: 600, y: 480, w: 230, h: 92,
        label: 'Cluster node B', sub: 'host node-b',
        info: {
          what: 'A healthy cluster node.',
          role: 'Target for moving the affected workloads off the failing node.'
        } },
      { id: 'tor', icon: 'switch', x: 170, y: 598, w: 230, h: 84,
        label: 'Top-of-rack switch', sub: 'rack network',
        info: {
          what: 'The rack switch the cluster node connects to in Microsoft\u2019s datacenter.',
          role: 'Identified during the recurrence. Its instability made the node periodically lose connectivity. Restarting it cleared the issue. Software vs hardware cause: not determined.'
        } }
    ],

    /* Tiles are the VMs. 56 in the affected resource group, 24 elsewhere. */
    tiles: {
      affected: { count: 56, names: ['app', 'web', 'svc', 'db', 'api', 'batch', 'int'], prefix: 'vm-core-', rg: 'rg-core-prod-01' },
      others: { count: 24, names: ['rpt', 'ops', 'dev', 'qa'], prefix: 'vm-', rg: 'other resource groups' },
      scatter: { x: 112, y: 232, cols: 16, px: 49, py: 40 },
      grouped: {
        affected: { x: 112, y: 252, cols: 8, px: 50, py: 26 },
        others: { x: 680, y: 262, cols: 6, px: 47, py: 42 }
      },
      rgBox: { x: 72, y: 208, w: 425, h: 226, label: 'rg-core-prod-01', sub: 'Azure resource group · logical boundary' },
      othersBox: { x: 640, y: 208, w: 320, h: 226, label: 'Other resource groups', sub: 'unaffected' }
    },

    /* Placeholder shown until a node is revealed (keeps the empty layer honest). */
    hints: [
      { x: 150, y: 470, w: 700, h: 112, label: 'Beneath the VMs', sub: 'not yet examined', hideWhen: 'nodeA' }
    ],

    tileSets: {
      affected: { group: 'affected' },
      others: { group: 'others' },
      wave1: { group: 'affected', from: 0, to: 23 },
      wave1Early: { group: 'affected', from: 0, to: 9 },
      wave2: { group: 'affected', from: 18, to: 46 },
      recurrence: { group: 'affected', from: 6, to: 37 }
    },

    edges: [
      { id: 'alerts', from: 'vms', to: 'itsm', label: 'alerts' },
      { id: 'triage', from: 'itsm', to: 'ops' },
      { id: 'check', from: 'ops', to: 'vnet' },
      { id: 'logs', from: 'db', to: 'ops', route: 'over', lift: 26 },
      { id: 'escalate', from: 'ops', to: 'msft', route: 'over', lift: 44 },
      { id: 'hostA', from: 'nodeA', to: 'vms', showIf: { host: 'nodeA' } },
      { id: 'hostB', from: 'nodeB', to: 'vms', showIf: { host: 'nodeB' } },
      { id: 'migrate', from: 'nodeA', to: 'nodeB' },
      { id: 'uplink', from: 'tor', to: 'nodeA' },
      { id: 'fixNode', from: 'msft', to: 'nodeA', route: 'custom', fromSide: 'bottom', toSide: 'right', c1: [900, 430], c2: [500, 430] },
      { id: 'fixSwitch', from: 'msft', to: 'tor', route: 'custom', fromSide: 'right', toSide: 'right', c1: [992, 662], c2: [700, 662] }
    ]
  },

  initialState: {
    nodes: {
      itsm: { visible: true, status: 'idle', note: 'quiet' },
      ops: { visible: true, status: 'idle', note: 'on shift' },
      vnet: { visible: true, status: 'idle', note: 'not checked' },
      db: { visible: true, status: 'idle', note: 'running' },
      msft: { visible: true, status: 'idle', note: 'not engaged' },
      nodeA: { visible: false, status: 'idle', note: '' },
      nodeB: { visible: false, status: 'idle', note: '' },
      tor: { visible: false, status: 'idle', note: '' }
    },
    tiles: [],
    layout: 'scatter',
    rgVisible: false,
    host: null,
    tickets: 0,
    ticketLabel: '0',
    feed: ['No open incidents'],
    banner: null
  },

  intro: {
    title: 'Press Next, or pick a chapter',
    observed: 'You are looking at a simplified production estate: 80 VMs spread across resource groups, a ticket queue, and the people and systems involved in the response.',
    concluded: 'The map keeps every component in the same place, so you can see what changes as the story moves.',
    action: 'Step through with Next, or jump straight to a chapter, an event in the list, or any component on the map.'
  },

  /* ------------------------------------------------------------------ */
  chapters: [
    { id: 'flood', n: 1, title: 'The ticket flood',
      blurb: 'VMs go offline in waves. The queue fills with 200+ tickets.' },
    { id: 'pattern', n: 2, title: 'Find the pattern',
      blurb: 'Crash times and group membership point to one resource group.' },
    { id: 'beneath', n: 3, title: 'Look beneath the VMs',
      blurb: 'A shared cluster node is restarting and taking its VMs down.' },
    { id: 'restore', n: 4, title: 'Restore service',
      blurb: 'Evidence goes to Microsoft. Workloads move to a healthy node.' },
    { id: 'recurrence', n: 5, title: 'The outage returns',
      blurb: 'Months later, the cause turns out to be a top-of-rack switch.' }
  ],

  /* ------------------------------------------------------------------ */
  events: [
    /* ---------- Chapter 1 ---------- */
    {
      id: 'wave1', chapter: 'flood', time: 'T+00:00', component: 'Production VMs',
      title: 'Wave 1: 24 VMs stop responding',
      short: 'Alerts open tickets one VM at a time',
      nodes: ['itsm'],
      motion: [{ type: 'gather', set: 'wave1', to: 'itsm' }],
      effects: {
        tiles: [{ set: 'wave1', status: 'offline' }],
        tickets: 58, ticketLabel: '58',
        feed: ['INC2041 app-03 heartbeat', 'INC2042 web-11 rebooted', 'INC2043 db-02 unreachable'],
        nodes: { itsm: { status: 'warn', note: 'filling' } }
      },
      evidence: {
        observed: 'Around two dozen Windows and Linux VMs went unresponsive within minutes. Each monitoring alert opened its own ServiceNow ticket.',
        concluded: 'This many VMs failing together is unlikely to be separate guest-OS problems.',
        action: 'Started listing the affected servers from the incoming tickets.',
        records: [
          'INC·2041  P2  vm-core-app-03   Heartbeat lost',
          'INC·2042  P2  vm-core-web-11   Unexpected reboot detected',
          'INC·2043  P2  vm-core-db-02    Host unreachable'
        ]
      }
    },
    {
      id: 'suspect-net', chapter: 'flood', time: 'T+00:20', component: 'Network path',
      title: 'Network drop suspected',
      short: 'First hypothesis: many VMs down at once',
      nodes: ['ops', 'vnet'],
      motion: [{ type: 'edge', edge: 'check' }],
      effects: {
        nodes: { vnet: { status: 'checking', note: 'checking' }, ops: { status: 'active', note: 'investigating' } }
      },
      evidence: {
        observed: 'Many VMs went down at roughly the same time.',
        concluded: 'First hypothesis: a network drop. That is the usual first suspect when many VMs fail together.',
        action: 'Tested the theory before acting on it and checked connectivity along the network path.'
      }
    },
    {
      id: 'net-clear', chapter: 'flood', time: 'T+00:45', component: 'Network path',
      title: 'Network checks don\u2019t explain it',
      short: 'Crashes keep coming at irregular intervals',
      nodes: ['vnet', 'ops'],
      motion: [{ type: 'edge', edge: 'check', reverse: true }],
      effects: {
        nodes: { vnet: { status: 'ok', note: 'no drop found' } },
        tiles: [{ set: 'wave1Early', status: 'recovering' }]
      },
      evidence: {
        observed: 'The network path looked normal. Some VMs came back, and others kept crashing at irregular intervals instead of in one outage window.',
        concluded: 'A network drop does not explain irregular, repeated crashes.',
        action: 'Dropped the network theory and went back to the crash data.',
        records: ['check: VNet connectivity          → normal (illustrative)', 'pattern: crash intervals            → irregular']
      }
    },
    {
      id: 'wave2', chapter: 'flood', time: 'T+02:10', component: 'Production VMs',
      title: 'Wave 2: 29 VMs crash, some for a second time',
      short: 'Queue passes 200 tickets',
      nodes: ['itsm'],
      motion: [{ type: 'gather', set: 'wave2', to: 'itsm' }],
      effects: {
        tiles: [{ set: 'wave1Early', status: 'offline' }, { set: 'wave2', status: 'offline' }],
        tickets: 214, ticketLabel: '200+',
        feed: ['INC2238 svc-19 rebooted', 'INC2239 app-03 heartbeat ×2', 'INC2240 api-27 unreachable'],
        nodes: { itsm: { status: 'down', note: 'flooded' } }
      },
      evidence: {
        observed: 'A second wave hit 20–30 more VMs, including some that had already recovered. The queue went past 200 tickets.',
        concluded: 'Repeat crashes on the same VMs mean the cause was still active.',
        action: 'Stopped working ticket by ticket and started looking for a pattern across all of them.',
        records: [
          'INC·2238  P2  vm-core-svc-19   Unexpected reboot detected',
          'INC·2239  P2  vm-core-app-03   Heartbeat lost (repeat)',
          'INC·2240  P2  vm-core-api-27   Host unreachable'
        ]
      }
    },

    /* ---------- Chapter 2 ---------- */
    {
      id: 'map-data', chapter: 'pattern', time: 'T+03:00', component: 'Ticket queue → responder',
      title: 'Map crash times and affected servers',
      short: 'Build one view across 200+ tickets',
      nodes: ['itsm', 'ops'],
      motion: [{ type: 'edge', edge: 'triage', count: 3 }],
      effects: { nodes: { itsm: { status: 'down', note: '200+ open' } } },
      evidence: {
        observed: 'The tickets each described one VM. None of them described the incident as a whole.',
        concluded: 'The answer was more likely in the full set of tickets than in any single one.',
        action: 'I mapped every affected VM, its crash time and its resource group into one view.',
        records: ['vm-core-app-03   T+00:02  T+02:14   rg-core-prod-01', 'vm-core-web-11   T+00:04            rg-core-prod-01', 'vm-core-svc-19   T+02:11            rg-core-prod-01']
      }
    },
    {
      id: 'group', chapter: 'pattern', time: 'T+03:30', component: 'Resource group',
      title: 'Group affected VMs',
      short: 'Every crashed VM is in rg-core-prod-01',
      nodes: ['vms'],
      motion: [{ type: 'layout' }],
      effects: { layout: 'grouped', rgVisible: true },
      evidence: {
        observed: 'Every VM that crashed belonged to the same resource group. VMs in other resource groups were unaffected.',
        concluded: 'A network problem would not stop at a resource group boundary. A resource group is a logical management boundary, though, so it was a clue rather than the cause. These VMs shared something underneath.',
        action: 'Narrowed the investigation to what the group had in common.'
      }
    },
    {
      id: 'metrics', chapter: 'pattern', time: 'T+04:15', component: 'Affected VMs',
      title: 'Check CPU, memory and event logs',
      short: 'Guest signals don\u2019t explain the group',
      nodes: ['ops'],
      motion: [{ type: 'gather', set: 'affected', to: 'ops' }],
      effects: {},
      evidence: {
        observed: 'I overlaid CPU and memory metrics on the crash timeline and pulled event logs from the affected VMs.',
        concluded: 'Nothing inside the guests explained why only this group was crashing.',
        action: 'Changed focus from the VMs themselves to the layer beneath them.',
        records: ['metric: CPU / memory near crash time   → reviewed', 'source: VM event logs (affected group) → pulled']
      }
    },

    /* ---------- Chapter 3 ---------- */
    {
      id: 'reveal-node', revealFirst: true, chapter: 'beneath', time: 'T+05:00', component: 'Cluster node A',
      title: 'Reveal the shared cluster node',
      short: 'The affected VMs share one host',
      nodes: ['nodeA'],
      motion: [{ type: 'edge', edge: 'hostA' }],
      effects: { host: 'nodeA', nodes: { nodeA: { visible: true, status: 'warn', note: 'under review' } } },
      evidence: {
        observed: 'The affected VMs all ran on the same cluster node.',
        concluded: 'If that node was unhealthy, it would explain both the grouping and the repeated crashes.',
        action: 'Looked for direct evidence about the node\u2019s health.'
      }
    },
    {
      id: 'db-logs', chapter: 'beneath', time: 'T+05:20', component: 'Database server logs',
      title: 'Database server logs: node down',
      short: 'Evidence about the node itself',
      nodes: ['db', 'ops', 'nodeA'],
      motion: [{ type: 'edge', edge: 'logs', count: 2 }],
      effects: { nodes: { nodeA: { status: 'down', note: 'reported down' }, db: { status: 'active', note: 'evidence' } } },
      evidence: {
        observed: 'Source: database server logs. They showed that the cluster node was down.',
        concluded: 'This was evidence about the node itself, not about the VMs.',
        action: 'Checked whether the node\u2019s behavior matched the VM shutdown times.',
        records: ['[db-server] cluster node node-a  state=Down        (illustrative)', '[db-server] cluster node node-a  state=Joining     (illustrative)']
      }
    },
    {
      id: 'restart', chapter: 'beneath', time: 'T+05:40', component: 'Cluster node A',
      title: 'Node attempts to restart',
      short: 'The node keeps restarting itself',
      nodes: ['nodeA'],
      motion: [{ type: 'pulse', node: 'nodeA' }],
      effects: { nodes: { nodeA: { status: 'restarting', note: 'restart loop' } } },
      evidence: {
        observed: 'The unhealthy node kept trying to restart itself.',
        concluded: 'Each restart attempt was a possible trigger for the VM crashes.',
        action: 'Matched the restart attempts against the VM event logs.'
      }
    },
    {
      id: 'cascade', chapter: 'beneath', time: 'T+05:45', component: 'Node A → VMs',
      title: 'Forced-shutdown cascade',
      short: 'VM event logs: unexpected shutdowns',
      nodes: ['nodeA'],
      motion: [{ type: 'fan', from: 'nodeA', set: 'affected' }],
      effects: { tiles: [{ set: 'affected', status: 'offline' }], nodes: { nodeA: { status: 'down', note: 'unhealthy' } } },
      evidence: {
        observed: 'Source: VM event logs. They recorded unexpected forced shutdowns on the affected VMs, matching the node\u2019s restart attempts.',
        concluded: 'The VMs were not the problem. The node\u2019s restart loop was taking them down.',
        action: 'Prepared an escalation with the evidence.',
        records: [
          'vm-core-app-03  System  6008  The previous system shutdown was unexpected.',
          'vm-core-svc-19  journal: uncleanly shut down, renaming and replacing',
          '(log lines illustrative)'
        ]
      }
    },

    /* ---------- Chapter 4 ---------- */
    {
      id: 'escalate', chapter: 'restore', time: 'T+06:30', component: 'Microsoft Tier-3',
      title: 'Escalate to Microsoft with evidence',
      short: 'A specific finding, not \u201csomething is wrong\u201d',
      nodes: ['ops', 'msft'],
      motion: [{ type: 'edge', edge: 'escalate', count: 3 }],
      effects: { nodes: { msft: { status: 'active', note: 'engaged' }, ops: { status: 'active', note: 'escalated' } } },
      evidence: {
        observed: 'The pattern, the resource group, the node evidence and the VM shutdown logs all pointed to one host.',
        concluded: 'Microsoft would need platform-level access to fix it, and they could start from a diagnosis instead of from zero.',
        action: 'Escalated to Microsoft engineers with a specific hypothesis and the supporting data.',
        records: ['escalation package', '  affected VMs: 56 (list attached)', '  crash timestamps: per VM', '  common factor: rg-core-prod-01 → node-a', '  node evidence: database server logs', '  VM evidence: unexpected-shutdown events', '  hypothesis: unhealthy cluster node in restart loop']
      }
    },
    {
      id: 'healthy-node', revealFirst: true, chapter: 'restore', time: 'Day 1', component: 'Cluster node B',
      title: 'Healthy node identified',
      short: 'A target for the workloads',
      nodes: ['nodeB', 'msft'],
      motion: [{ type: 'pulse', node: 'nodeB' }],
      effects: { nodes: { nodeB: { visible: true, status: 'ok', note: 'healthy' } } },
      evidence: {
        observed: 'A healthy cluster node was available.',
        concluded: 'Moving the workloads off node A would stop the crashes while the node was dealt with.',
        action: 'Planned the move with Microsoft.'
      }
    },
    {
      id: 'migrate', chapter: 'restore', time: 'Day 1', component: 'Node A → Node B',
      title: 'Move workloads to the healthy node',
      short: 'VMs come back on node B',
      nodes: ['nodeA', 'nodeB'],
      motion: [{ type: 'edge', edge: 'migrate', count: 5 }],
      effects: { host: 'nodeB', tiles: [{ set: 'affected', status: 'online' }], nodes: { nodeA: { status: 'down', note: 'drained' } } },
      evidence: {
        observed: 'The workloads were moved from the failing node to the healthy one.',
        concluded: 'With the VMs off node A, its restarts could no longer take them down.',
        action: 'Confirmed the VMs came back up on node B.'
      }
    },
    {
      id: 'restart-node', chapter: 'restore', time: 'Day 2', component: 'Cluster node A',
      title: 'Restart the failing node',
      short: 'Node A restarted',
      nodes: ['msft', 'nodeA'],
      motion: [{ type: 'edge', edge: 'fixNode' }],
      effects: { nodes: { nodeA: { status: 'ok', note: 'restarted' } } },
      evidence: {
        observed: 'The failing node was restarted.',
        concluded: 'Node A was healthy again.',
        action: 'Monitored the environment for stability.'
      }
    },
    {
      id: 'restored', chapter: 'restore', time: 'Day 2', component: 'Environment',
      title: 'Service restored',
      short: 'Stable after about two days',
      nodes: ['vms'],
      pauseAfter: true,
      motion: [{ type: 'edge', edge: 'hostB' }],
      effects: {
        tickets: 214, ticketLabel: '200+',
        feed: ['INC2041 resolved', 'INC2240 resolved', 'parent: cluster node'],
        nodes: { itsm: { status: 'ok', note: 'resolving' }, ops: { status: 'ok', note: 'monitoring' }, msft: { status: 'ok', note: 'fixed' }, db: { status: 'idle', note: 'running' } },
        banner: 'Service restored'
      },
      evidence: {
        observed: 'The environment stabilized. Total time to resolution was about two days.',
        concluded: 'Service was back, but the reason node A had failed was still not understood.',
        action: 'Closed the incident.'
      }
    },

    /* ---------- Chapter 5 ---------- */
    {
      id: 'returns', chapter: 'recurrence', time: '+ a few months', component: 'Cluster node A → VMs',
      title: 'Forced shutdowns return',
      short: 'Same pattern, months later',
      nodes: ['nodeA'],
      note: 'The map draws the recurrence on node A so the layout stays stable. It is a simplified reconstruction.',
      motion: [{ type: 'fan', from: 'nodeA', set: 'recurrence' }],
      effects: {
        host: 'nodeA', banner: null,
        tiles: [{ set: 'recurrence', status: 'offline' }],
        tickets: 31, ticketLabel: '31',
        feed: ['INC4410 core-07 rebooted', 'INC4411 core-22 heartbeat', 'INC4412 core-31 unreachable'],
        nodes: { nodeA: { status: 'down', note: 'link drops' }, nodeB: { status: 'idle', note: 'healthy' }, itsm: { status: 'warn', note: 'filling' }, ops: { status: 'active', note: 'investigating' }, msft: { status: 'idle', note: '' } }
      },
      evidence: {
        observed: 'A few months later, VMs on the node began crashing again with the same pattern.',
        concluded: 'The first fix had restored service without explaining why the node failed.',
        action: 'Recognized the pattern from the first incident right away.'
      }
    },
    {
      id: 'escalate-again', chapter: 'recurrence', time: '+ a few months', component: 'Microsoft Tier-3',
      title: 'Escalate immediately, with the history',
      short: 'Ask for the cause beneath the node',
      nodes: ['ops', 'msft'],
      motion: [{ type: 'edge', edge: 'escalate', count: 3 }],
      effects: { nodes: { msft: { status: 'active', note: 'engaged' } } },
      evidence: {
        observed: 'The same failure had now happened twice on the same part of the estate.',
        concluded: 'Restarting the node again would only treat the symptom.',
        action: 'Engaged Microsoft immediately with the earlier incident\u2019s history and pushed for an infrastructure-level cause.'
      }
    },
    {
      id: 'reveal-tor', revealFirst: true, chapter: 'recurrence', time: '+ a few months', component: 'Top-of-rack switch',
      title: 'Top-of-rack switch revealed',
      short: 'The layer beneath the node',
      nodes: ['tor', 'msft'],
      motion: [{ type: 'edge', edge: 'uplink' }],
      effects: { nodes: { tor: { visible: true, status: 'warn', note: 'unstable' } } },
      evidence: {
        observed: 'Microsoft\u2019s investigation pointed to the top-of-rack switch that the host connects to.',
        concluded: 'The node was a victim too. The instability started at the switch.',
        action: 'Traced the impact from the switch up through the node to the VMs.'
      }
    },
    {
      id: 'switch-cascade', chapter: 'recurrence', time: '+ a few months', component: 'Switch → node → VMs',
      title: 'Connectivity loss cascades upward',
      short: 'Switch → node → VMs',
      nodes: ['tor', 'nodeA'],
      motion: [{ type: 'edge', edge: 'uplink', count: 3 }, { type: 'fan', from: 'nodeA', set: 'recurrence' }],
      effects: { nodes: { tor: { status: 'down', note: 'unstable' } } },
      evidence: {
        observed: 'Instability at the switch made the node periodically lose connectivity, and that reached the VMs as crashes.',
        concluded: 'This explains why the node failed in the first place.',
        action: 'Waited on Microsoft to remediate the switch.'
      }
    },
    {
      id: 'switch-restart', chapter: 'recurrence', time: '+ a few months', component: 'Top-of-rack switch',
      title: 'Microsoft restarts the switch',
      short: 'Connectivity stabilizes',
      nodes: ['msft', 'tor'],
      motion: [{ type: 'edge', edge: 'fixSwitch' }],
      effects: {
        ticketNote: 'snapshot \u00b7 recurrence peak',
        tiles: [{ set: 'recurrence', status: 'online' }],
        nodes: { tor: { status: 'ok', note: 'restarted' }, nodeA: { status: 'ok', note: 'stable' }, msft: { status: 'ok', note: 'resolved' }, itsm: { status: 'ok', note: 'resolving' }, ops: { status: 'ok', note: 'monitoring' } }
      },
      evidence: {
        observed: 'Microsoft restarted the top-of-rack switch. The node and the VMs stabilized.',
        concluded: 'The switch was the deeper cause of the node\u2019s instability.',
        action: 'Monitored for recurrence.'
      }
    },
    {
      id: 'stable', chapter: 'recurrence', time: 'after', component: 'Environment',
      title: 'No recurrence during the observation period',
      short: 'Software vs hardware: not determined',
      nodes: ['tor'],
      motion: [{ type: 'pulse', node: 'tor' }],
      effects: { banner: 'Stable for the period observed', nodes: { tor: { status: 'ok', note: 'stable' } } },
      evidence: {
        observed: 'The issue did not recur during the period I observed.',
        concluded: 'The exact cause, software state or hardware, was not determined.',
        action: 'Took the lesson into detection: catch this pattern before it becomes 200 tickets.'
      }
    }
  ],

  /* ------------------------------------------------------------------ */
  retrospective: {
    title: 'What I\u2019d change',
    kicker: 'Detection & triage improvement',
    intro:
      'The pattern was visible in the data from the first wave. It was split across separate tickets. Correlating unexpected VM shutdowns into one parent incident would have made it obvious sooner and handed the responder what they need to escalate.',
    before: {
      label: 'What happened',
      items: ['One ticket per alert, per VM', '200+ tickets that looked unrelated', 'The pattern had to be rebuilt by hand', 'The escalation package was assembled during the outage']
    },
    after: {
      label: 'Proposed',
      items: ['Group unexpected shutdowns that share a resource group, host or cluster within a time window', 'Open one parent incident and link the child alerts', 'Attach the VM list, timestamps and event-log context automatically', 'Flag a likely platform or host issue for early escalation']
    }
  }
});
