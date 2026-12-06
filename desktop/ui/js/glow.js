// The pressure level's tomato glow along every edge of one monitor.
// The window is click-through and transparent; only the four strips are drawn.
import {h} from './dom.js';

document.body.append(h('div', {class: 'glow'}, h('i', {class: 't'}), h('i', {class: 'b'}), h('i', {class: 'l'}), h('i', {class: 'r'})));
