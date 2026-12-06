// Every window loads index.html?w=<role>. This picks the code for the role.
import {role} from './bridge.js';

const ROLES = {
    brain: './brain.js',
    pill: './pill.js',
    popover: './popover.js',
    card: './card.js',
    alert: './alert.js',
    glow: './glow.js',
    take: './takeover.js',
    settings: './settings.js',
    stats: './stats.js',
};

document.documentElement.dataset.role = role;
if (ROLES[role])
    import(ROLES[role]);
else
    console.error(`Noodle: no window called ${role}`);
