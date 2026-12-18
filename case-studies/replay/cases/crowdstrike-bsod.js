/*
 * Artifact Archives — case data
 * Case: "One Bad File, Every Windows VM" (CrowdStrike global outage, July 19, 2024)
 *
 * Same structure as cases/azure-unhealthy-node.js. The engine knows nothing
 * about this incident; everything shown on the page comes from this file.
 *
 * Sources of truth
 *  - Chapters 1-3 follow my own account of the incident: tickets for
 *    unresponsive Windows servers, the reboot, ping and serial console checks,
 *    the boot loops linked to the Falcon content update, and recovery with
 *    Microsoft's ISO procedure.
 *  - Chapter 4 ("Public timeline") uses what CrowdStrike later documented.
 *  - Resource names are fictional, VM counts are illustrative, and ticket,
 *    ping, console and file-system lines are illustrative. No exact error
 *    text is shown for the console.
 */
ArtifactArchives.registerCase({
  id: 'crowdstrike-bsod',
  title: 'One Bad File, Every Windows VM',
  summary:
    'Windows servers stopped responding and rebooting did not help. The cause was one file, removed VM by VM from recovery media.',
  meta: [
    ['Date', 'July 19, 2024'],
    ['Environment', 'Enterprise Azure managed services (Windows VMs)'],
    ['Organization', 'DXC Technology'],
    ['My role', 'Cloud engineer, L2 incident responder'],
    ['Impact', 'Managed Windows VMs stuck in boot loops'],
    ['Fix', 'Microsoft ISO recovery: remove the faulty Falcon file on each VM']
  ],
  disclaimer:
    'Simplified reconstruction. Resource names are fictional, VM counts are illustrative, and ticket, ping, console and file lines are illustrative. The final chapter shows what CrowdStrike later documented publicly.',

  /* ------------------------------------------------------------------ */
  map: {
    viewBox: [0, 34, 1000, 658],
    nodes: [
      { id: 'itsm', kind: 'itsm', icon: 'tickets', x: 14, y: 48, w: 196, h: 142,
        label: 'Tickets', sub: 'ServiceNow',
        info: {
          what: 'The ITSM queue where monitoring alerts and user reports became incident tickets.',
          role: 'Tickets for unresponsive Windows servers were how the incident first reached us.'
        } },
      { id: 'ops', icon: 'console', x: 236, y: 60, w: 168, h: 90,
        label: 'L2 responder', sub: 'DXC ops (me)',
        info: {
          what: 'The DXC operations team handling the incident. I was the cloud engineer responding.',
          role: 'Rebooted and pinged the VMs, opened the serial console, then ran Microsoft\u2019s recovery procedure on the affected VMs.'
        } },
      { id: 'bridge', icon: 'network', x: 428, y: 60, w: 168, h: 90,
        label: 'Incident bridge', sub: 'live coordination',
        info: {
          what: 'The live incident calls where teams and vendors coordinate during a major incident.',
          role: 'Active while the recovery ran. Findings and progress were shared there.'
        } },
      { id: 'csc', icon: 'support', x: 620, y: 60, w: 168, h: 90,
        label: 'CrowdStrike', sub: 'sensor vendor',
        info: {
          what: 'The security vendor whose Falcon sensor runs on the Windows VMs.',
          role: 'Its Falcon content update was linked to the boot loops. The vendor later withdrew it.'
        } },
      { id: 'msft', icon: 'support', x: 812, y: 60, w: 168, h: 90,
        label: 'Microsoft', sub: 'Azure support',
        info: {
          what: 'Microsoft, which issues platform and recovery guidance for Azure.',
          role: 'Issued the ISO-based recovery procedure used to repair the affected VMs.'
        } },
      { id: 'serial', icon: 'console', x: 40, y: 480, w: 230, h: 92,
        label: 'Serial console', sub: 'startup output',
        info: {
          what: 'The VM\u2019s serial console, which shows what a VM is doing while it starts, even when it does not respond on the network.',
          role: 'Opened on the affected VMs to look at startup. It showed that Windows was not finishing its start.'
        } },
      { id: 'drv', icon: 'server', x: 385, y: 480, w: 230, h: 92,
        label: 'Falcon sensor', sub: 'kernel driver',
        info: {
          what: 'The sensor\u2019s kernel-mode driver. It loads very early in Windows startup and reads Falcon content files.',
          role: 'The faulty content file made Windows fail during startup, so every restart ended the same way.'
        } },
      { id: 'rec', icon: 'database', x: 730, y: 480, w: 230, h: 92,
        label: 'Recovery media', sub: 'Microsoft ISO',
        info: {
          what: 'A recovery environment started from Microsoft\u2019s ISO. It runs outside the installed Windows, so the VM\u2019s disk can be repaired.',
          role: 'Used to reach the disk of each affected VM and remove the faulty file.'
        } }
    ],

    /* Tiles are the affected Windows VMs (count illustrative). */
    tiles: {
      affected: { count: 56, names: ['app', 'web', 'svc', 'db', 'api', 'batch', 'int'], prefix: 'vm-win-', rg: 'Windows with Falcon sensor' },
      others: { count: 0, names: ['x'], prefix: 'vm-', rg: '' },
      scatter: { x: 112, y: 232, cols: 16, px: 49, py: 40 },
      grouped: {
        affected: { x: 112, y: 252, cols: 8, px: 50, py: 26 },
        others: { x: 680, y: 262, cols: 6, px: 47, py: 42 }
      },
      rgBox: { x: 72, y: 208, w: 425, h: 226, label: 'Affected Windows VMs', sub: 'managed estate' },
      othersBox: { x: 640, y: 208, w: 320, h: 226, label: 'Other', sub: '' }
    },

    hints: [
      { x: 30, y: 470, w: 940, h: 112, label: 'Beneath the VMs', sub: 'not yet examined', hideWhen: 'serial' }
    ],

    tileSets: {
      affected: { group: 'affected' },
      batch1: { group: 'affected', from: 0, to: 27 },
      batch2: { group: 'affected', from: 28, to: 55 }
    },

    edges: [
      { id: 'push', from: 'csc', to: 'vms', label: 'update' },
      { id: 'alerts', from: 'vms', to: 'itsm', label: 'tickets' },
      { id: 'triage', from: 'itsm', to: 'ops' },
      { id: 'coordinate', from: 'ops', to: 'bridge' },
      { id: 'probe', from: 'ops', to: 'vms', label: 'ping · reboot' },
      { id: 'guidance', from: 'msft', to: 'ops', route: 'over', lift: 44 },
      { id: 'console', from: 'serial', to: 'vms' },
      { id: 'loads', from: 'drv', to: 'vms' },
      { id: 'media', from: 'rec', to: 'vms' },
      { id: 'removeFile', from: 'rec', to: 'drv' },
      { id: 'ship', from: 'msft', to: 'rec', route: 'custom', fromSide: 'right', toSide: 'right', c1: [1010, 300], c2: [1010, 540] }
    ]
  },

  initialState: {
    nodes: {
      itsm: { visible: true, status: 'idle', note: 'quiet' },
      ops: { visible: true, status: 'idle', note: 'on shift' },
      bridge: { visible: true, status: 'idle', note: 'quiet' },
      csc: { visible: true, status: 'idle', note: 'content updates' },
      msft: { visible: true, status: 'idle', note: 'not engaged' },
      serial: { visible: false, status: 'idle', note: '' },
      drv: { visible: false, status: 'idle', note: '' },
      rec: { visible: false, status: 'idle', note: '' }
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
    observed: 'You are looking at a simplified managed Windows estate: the VMs, the ticket queue, the security sensor that runs on them, the incident bridge, and the people and vendors in the response.',
    concluded: 'The map keeps every component in the same place, so you can see what changes as the story moves.',
    action: 'Step through with Next, or jump straight to a chapter, an event in the list, or any component on the map.'
  },

  /* ------------------------------------------------------------------ */
  chapters: [
    { id: 'tickets', n: 1, title: 'Tickets come in',
      blurb: 'Unresponsive Windows servers. Ping, reboot and serial console checks.' },
    { id: 'cause', n: 2, title: 'From triage to cause',
      blurb: 'The VMs are in boot loops, linked to the Falcon content update.' },
    { id: 'recover', n: 3, title: 'Recovery',
      blurb: 'Microsoft\u2019s ISO procedure, run on each affected VM.' },
    { id: 'public', n: 4, title: 'Public timeline',
      blurb: 'What CrowdStrike later documented, alongside the response.' }
  ],

  /* ------------------------------------------------------------------ */
  events: [
    /* ---------- Chapter 1 ---------- */
    {
      id: 'tickets', chapter: 'tickets', time: 'Start', component: 'Ticket queue',
      title: 'Tickets come in',
      short: 'Windows servers report as unresponsive',
      nodes: ['itsm'],
      motion: [{ type: 'gather', set: 'affected', to: 'itsm' }],
      effects: {
        tiles: [{ set: 'affected', status: 'offline' }],
        tickets: 1, ticketLabel: '\u2026',
        feed: ['INC7101 Windows server unresponsive', 'INC7102 Windows server unresponsive', 'INC7103 Windows server unresponsive'],
        nodes: { itsm: { status: 'warn', note: 'filling' }, ops: { status: 'active', note: 'investigating' } }
      },
      evidence: {
        observed: 'We started receiving tickets for unresponsive Windows servers.',
        concluded: 'An unresponsive server can mean a network, guest OS or platform problem, so the first step was basic checks.',
        action: 'Picked up the tickets and started checking the affected VMs.',
        records: [
          'INC\u00b77101  Windows server unresponsive',
          'INC\u00b77102  Windows server unresponsive',
          '(lines illustrative)'
        ]
      }
    },
    {
      id: 'ping', chapter: 'tickets', time: 'Triage', component: 'Affected VMs',
      title: 'Ping the VMs',
      short: 'Do they respond?',
      nodes: ['ops'],
      motion: [{ type: 'edge', edge: 'probe', count: 3 }],
      effects: { nodes: { ops: { status: 'checking', note: 'pinging' } } },
      evidence: {
        observed: 'I checked whether the affected VMs responded to ping.',
        concluded: 'Ping checks reachability. A missing reply on its own says little about why a VM is unresponsive.',
        action: 'Moved on to rebooting the VMs.',
        records: ['ping vm-win-app-03  \u2192  no reply (illustrative)']
      }
    },
    {
      id: 'reboot', chapter: 'tickets', time: 'Triage', component: 'Affected VMs',
      title: 'Reboot the VMs',
      short: 'Restarting \u2192 attempting to boot',
      nodes: ['ops'],
      motion: [{ type: 'edge', edge: 'probe', count: 2 }, { type: 'pulse', node: 'ops' }],
      effects: {
        tiles: [{ set: 'affected', status: 'recovering' }],
        nodes: { ops: { status: 'active', note: 'rebooting VMs' } }
      },
      evidence: {
        observed: 'I rebooted the affected VMs. They went from Restarting to Attempting to boot.',
        concluded: 'A reboot normally clears a stuck VM, so the next thing to see was whether they came back.',
        action: 'Watched the VMs after the restart.',
        records: ['vm-win-app-03  state: Restarting', 'vm-win-app-03  state: Attempting to boot']
      }
    },
    {
      id: 'boot-loop', chapter: 'tickets', time: 'Triage', component: 'Affected VMs',
      title: 'They do not come back',
      short: 'Restart, attempt to boot, restart again',
      nodes: ['ops'],
      motion: [{ type: 'pulse', node: 'ops' }],
      effects: {
        tiles: [{ set: 'affected', status: 'offline' }],
        nodes: { ops: { status: 'warn', note: 'reboot not fixing' } }
      },
      evidence: {
        observed: 'The VMs did not come back. They kept cycling between Restarting and Attempting to boot.',
        concluded: 'A reboot was not fixing it, so the problem was in startup, not a one-off hang.',
        action: 'Opened the serial console to see what startup was doing.',
        records: ['state: Restarting \u2192 Attempting to boot \u2192 Restarting \u2192 \u2026']
      }
    },
    {
      id: 'serial', revealFirst: true, chapter: 'tickets', time: 'Triage', component: 'Serial console',
      title: 'Check the serial console',
      short: 'Startup never finishes',
      nodes: ['serial', 'ops'],
      note: 'Console lines are a plain-language summary, not a recorded error message.',
      motion: [{ type: 'edge', edge: 'console' }],
      effects: {
        nodes: {
          serial: { visible: true, status: 'warn', note: 'startup stalls' },
          ops: { status: 'active', note: 'reading console' }
        }
      },
      evidence: {
        observed: 'I opened the serial console on the affected VMs to look at startup.',
        concluded: 'Windows was not finishing its start. The VM restarted again before it reached a usable session.',
        action: 'Kept investigating alongside the incident bridge.',
        records: [
          'console: startup begins',
          'console: Windows does not finish loading',
          'console: VM restarts and the cycle repeats',
          '(summary, not exact output)'
        ]
      }
    },

    /* ---------- Chapter 2 ---------- */
    {
      id: 'linked', revealFirst: true, chapter: 'cause', time: 'As it unfolded', component: 'Falcon sensor',
      title: 'Linked to the Falcon content update',
      short: 'Boot loops, one common cause',
      nodes: ['csc', 'drv'],
      motion: [{ type: 'edge', edge: 'push' }, { type: 'edge', edge: 'loads' }],
      effects: {
        nodes: {
          csc: { status: 'warn', note: 'faulty update' },
          drv: { visible: true, status: 'warn', note: 'bad file loaded' },
          bridge: { status: 'warn', note: 'incident open' }
        }
      },
      evidence: {
        observed: 'As the incident unfolded, we learned that the affected Windows VMs were caught in boot loops linked to the CrowdStrike Falcon content update.',
        concluded: 'The cause was a file from the security sensor, not the VMs themselves, so restarting them could not fix it.',
        action: 'Looked for the supported way to remove the file.'
      }
    },
    {
      id: 'why', chapter: 'cause', time: 'As it unfolded', component: 'Falcon sensor driver',
      title: 'Why a restart does not help',
      short: 'The fix has to come from outside Windows',
      nodes: ['drv'],
      motion: [{ type: 'pulse', node: 'drv' }],
      effects: { nodes: { drv: { status: 'restarting', note: 'fails on load' } } },
      evidence: {
        observed: 'The sensor\u2019s driver loads very early in startup, so Windows failed before it could finish starting.',
        concluded: 'The file had to be removed from outside the running Windows install, using recovery media.',
        action: 'Followed Microsoft\u2019s recovery procedure.'
      }
    },

    /* ---------- Chapter 3 ---------- */
    {
      id: 'guidance', revealFirst: true, chapter: 'recover', time: 'Recovery', component: 'Microsoft recovery procedure',
      title: 'Microsoft\u2019s recovery procedure',
      short: 'ISO-based steps for Windows VMs',
      nodes: ['msft', 'rec', 'ops'],
      motion: [{ type: 'edge', edge: 'guidance', count: 2 }, { type: 'edge', edge: 'ship' }],
      effects: {
        nodes: {
          msft: { status: 'active', note: 'guidance issued' },
          rec: { visible: true, status: 'idle', note: 'ISO ready' },
          ops: { status: 'active', note: 'following steps' }
        }
      },
      evidence: {
        observed: 'Microsoft issued an ISO-based recovery procedure for affected Windows VMs.',
        concluded: 'Following the vendor-issued procedure, instead of improvising, was the safe way to repair many VMs.',
        action: 'While the incident bridge was active, I used the procedure on the affected VMs.'
      }
    },
    {
      id: 'boot-media', chapter: 'recover', time: 'Recovery', component: 'Recovery media \u2192 VM',
      title: 'Boot from recovery media',
      short: 'Start the repair environment',
      nodes: ['rec', 'ops'],
      motion: [{ type: 'edge', edge: 'media', count: 2 }],
      effects: { nodes: { rec: { status: 'active', note: 'attached' }, ops: { status: 'active', note: 'recovering' } } },
      evidence: {
        observed: 'I booted each affected VM from the recovery media instead of its normal disk.',
        concluded: 'From the recovery environment, the VM\u2019s disk can be changed without Windows or the sensor loading.',
        action: 'Worked through the affected VMs with the procedure.'
      }
    },
    {
      id: 'remove-file', chapter: 'recover', time: 'Recovery', component: 'Faulty Falcon file',
      title: 'Remove the faulty Falcon file',
      short: 'One file per VM',
      nodes: ['rec', 'drv'],
      motion: [{ type: 'edge', edge: 'removeFile' }],
      effects: { nodes: { drv: { status: 'ok', note: 'file removed' } } },
      evidence: {
        observed: 'I removed the faulty Falcon configuration file from each VM.',
        concluded: 'Without the bad file, the sensor starts normally and Windows can finish booting.',
        action: 'Removed the file on each VM, then prepared to restart it.',
        records: [
          'folder: ...\\drivers\\CrowdStrike\\',
          'remove: C-00000291*.sys',
          '(path and pattern from the public guidance)'
        ]
      }
    },
    {
      id: 'boots', chapter: 'recover', time: 'Recovery', component: 'First repaired VMs',
      title: 'Windows boots',
      short: 'Restart into Windows',
      nodes: ['drv'],
      motion: [{ type: 'fan', from: 'drv', set: 'batch1' }],
      effects: {
        tiles: [{ set: 'batch1', status: 'online' }],
        nodes: { rec: { status: 'active', note: 'next VM' } }
      },
      evidence: {
        observed: 'I restarted the repaired VMs into Windows, and they stayed up.',
        concluded: 'The procedure worked, and the same steps applied to every other affected VM.',
        action: 'Repeated it on the remaining VMs.'
      }
    },
    {
      id: 'fleet', chapter: 'recover', time: 'Recovery', component: 'Remaining VMs',
      title: 'Repeat on the affected VMs',
      short: 'Same steps, VM after VM',
      nodes: ['rec', 'ops'],
      motion: [{ type: 'edge', edge: 'media', count: 3 }, { type: 'fan', from: 'drv', set: 'batch2' }],
      effects: { tiles: [{ set: 'batch2', status: 'online' }] },
      evidence: {
        observed: 'The remaining affected VMs were repaired the same way while the incident bridge was still running.',
        concluded: 'The fix was small, so the work was reaching each VM and doing it safely, repeatedly.',
        action: 'Kept going until the affected VMs were back.'
      }
    },
    {
      id: 'online', chapter: 'recover', time: 'Resolved', component: 'Managed Windows VMs',
      title: 'Services back online',
      short: 'During the active incident',
      nodes: ['vms'],
      motion: [{ type: 'edge', edge: 'loads' }],
      effects: {
        banner: 'Services back online',
        nodes: {
          itsm: { status: 'ok', note: 'resolving' },
          ops: { status: 'ok', note: 'monitoring' },
          bridge: { status: 'ok', note: 'resolving' },
          msft: { status: 'ok', note: 'procedure done' },
          rec: { status: 'idle', note: 'done' },
          serial: { status: 'idle', note: 'no longer needed' },
          drv: { status: 'ok', note: 'healthy' }
        }
      },
      evidence: {
        observed: 'The affected Windows VMs were running again and their services were back online.',
        concluded: 'I helped bring the affected services back online during the incident.',
        action: 'Stayed with the bridge as the incident wound down.'
      }
    },

    /* ---------- Chapter 4 ---------- */
    {
      id: 'pt-update', chapter: 'public', time: '04:09 UTC', component: 'Falcon content update',
      title: 'The update is released',
      short: 'What CrowdStrike documented',
      nodes: ['csc'],
      note: 'Public timeline of the incident, not from my own records.',
      motion: [{ type: 'edge', edge: 'push' }],
      effects: { nodes: { csc: { status: 'warn', note: 'faulty update' } } },
      evidence: {
        observed: 'CrowdStrike released a Falcon content update (Channel File 291) to Windows hosts. Hosts that were online at the time received it automatically.',
        concluded: 'Every online Windows host with the sensor was exposed at the same moment, so the impact was fleet-wide.',
        action: 'Not known to the team when the first tickets arrived.'
      }
    },
    {
      id: 'pt-withdrawn', chapter: 'public', time: '05:27 UTC', component: 'Falcon content update',
      title: 'The update is withdrawn',
      short: 'The VMs still needed recovery',
      nodes: ['csc'],
      note: 'Public timeline of the incident, not from my own records.',
      motion: [{ type: 'pulse', node: 'csc' }],
      effects: { nodes: { csc: { status: 'ok', note: 'update withdrawn' } } },
      evidence: {
        observed: 'CrowdStrike withdrew the update about 78 minutes after releasing it.',
        concluded: 'VMs already in a boot loop still needed hands-on recovery.',
        action: 'That recovery stayed with the teams responsible for the machines.'
      }
    }
  ],

  /* ------------------------------------------------------------------ */
  retrospective: {
    title: 'What I\u2019d change',
    kicker: 'Recovery readiness',
    intro:
      'The fix was one file per machine. The hard part was reaching each machine, because reboots and ping checks could not repair a boot loop. A recovery path that is prepared and tested before an incident turns this from a scramble into a routine.',
    before: {
      label: 'What happened',
      items: ['Tickets arrived as one unresponsive server at a time', 'Reboot and ping checks could not fix a boot loop', 'Recovery steps arrived from the vendor during the incident', 'Each VM needed hands-on repair from recovery media']
    },
    after: {
      label: 'Proposed',
      items: ['Keep a tested recovery runbook and recovery media ready for Windows VMs', 'Tag VMs by security agent so the affected scope is known in minutes', 'Prefer staged rollouts and delayed updates for agents that run in the kernel', 'Keep restorable snapshots or backups of critical VMs']
    }
  }
});

/* Header kicker and tab title: the shared page is written for Case 01, so this
   case sets its own once the engine has initialised (no engine changes). */
document.addEventListener('DOMContentLoaded', function () {
  if (new URLSearchParams(location.search).get('case') !== 'crowdstrike-bsod') return;
  document.getElementById('case-kicker').textContent = 'Case 02 \u00b7 Windows';
  document.title = 'Artifact Archives \u00b7 One Bad File, Every Windows VM';
});
