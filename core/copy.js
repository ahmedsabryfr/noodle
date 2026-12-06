// Every line Noodle says. Early levels are Noodle, needy and dramatic.
// From the pressure level on, the deadpan voice takes over and he only does the acting.

const pick = (list, seed) => list[Math.abs(Math.floor(seed)) % list.length];

export const quip = {
    fresh: ['Spine like a breadstick. Enjoy it.', 'Fully upright. Take a picture.', 'New cycle. I believe in us.'],
    lean: ["I'm still mostly upright. Mostly.", 'A slight lean. Nothing to tell your mother about.', "We're fine. I'm fine. Are you fine?"],
    slump: ['I am becoming a croissant.', "This is the shape of someone who said 'one more commit'.", "I can't feel my lower half. Neither can you."],
    headsUp: ['Finish the thought, not the feature.', 'Two minutes. Wrap up the sentence.', 'Start landing the plane.'],
    due: ["I'm a question mark. You're a question mark. Stand up.", 'Time. Up. Both of us.', 'The chair has had enough of you.'],
    late: ["I've tied myself in a knot about it.", "I'm sweating. Noodles shouldn't sweat.", 'Every minute you sit, I lose a vertebra. I had none to begin with.'],
    held: ['Headphones on. The break goes on your tab.', "Whispering. I'll collect later.", 'You talk. I count.'],
    snoozed: ['Fine. A few more minutes. I am timing it.', 'Snoozed. I wrote it down.'],
    brk: ["Don't look at Slack. Look at me.", 'Reaching for the ceiling.', 'This is the good part.'],
    away: ["You left. I'm so proud.", 'Empty chair. Beautiful.'],
    paused: ['Clocked out. The chair is yours, unsupervised.', 'Headphones on. Wake me if you stand up.'],
};

export function quipFor(key, seed) {
    return pick(quip[key], seed);
}

export const nudge = [
    {title: 'Psst. Down here.', body: "That's {w} minutes. Stand up with me for {b}?"},
    {title: 'Hello from your spine.', body: "It's time. {b} minutes, then you can sit like a shrimp again."},
    {title: 'Knock knock.', body: "It's your lower back. We need to talk. Standing."},
];

export const owe = [
    {title: "Call's over. You owe me one.", body: 'I kept quiet through the whole thing. {b} minutes, on your feet.'},
    {title: 'Welcome back. I kept the receipt.', body: 'One break, held while you were busy. Payable now, in legs.'},
];

export const nag = [
    {title: "Hi. It's me. Your spine.", body: 'You ignored the small card, so here is the big one. There are bigger ones. Do not make me fetch them.'},
    {title: 'Still here? Me too. Unfortunately.', body: "I've climbed out of the bar for this. Please make it worth the trip."},
    {title: 'Second notice.', body: 'The first one was polite. Excuse on file is "one more commit".'},
];

export const pressure = [
    {title: 'FINAL NOTICE.', body: 'The colour is leaving your screen. It will come back when you do. There is no snooze button left, only the floor.'},
    {title: 'THE CHAIR HAS FILED A COMPLAINT.', body: 'Offence: sitting, with intent to continue. Stand up or skip. Skipping goes on your record.'},
    {title: 'THIS IS GETTING AWKWARD.', body: 'One of us has to stand up, and I do not have legs.'},
];

// The small print on the cards. Kept here so every platform says the same thing.
export const cards = {
    nudgeKicker: min => `MINUTE ${min} · BREAK IS DUE`,
    oweKicker: 'CALL OVER · BREAK OWED',
    letGo: sec => `I'll let go in ${sec} s`,
    snoozeBtn: min => `${min} more minutes`,
    snoozesLeft: n => n === 1 ? '1 snooze left' : `${n} snoozes left`,
    nagKicker: min => min === 1 ? 'IGNORED FOR 1 MINUTE' : `IGNORED FOR ${min} MINUTES`,
    otherScreen: "I'm on your other screen too. Looking away won't help.",
    eyeHint: "Keep typing if you like. I'll leave on my own.",
};

// One-liners after something the user did, so a click never goes unanswered.
export const said = {
    snoozed: min => `Snoozed for ${min} minutes. I wrote it down.`,
    held: min => `Holding the break for ${min} minutes. I'll whisper.`,
    released: 'Hold released. Back to normal volume.',
    paused: "Done for today. I'm lying down too.",
    pausedBody: 'Nothing counts until tomorrow. Click me if you change your mind.',
    resumed: 'Back on duty. Sit up straight, we start fresh.',
    waterGoal: n => `${n} glasses. I'm mostly water, and now so are you.`,
};

// The first thing he says, once, right after install.
export const intro = {
    title: "Hi. I'm Noodle.",
    body: 'I live up here and copy your spine. Every {w} minutes we stand up together. Click me for the details.',
};

export const takeover = {
    forcedKicker: min => `TAKEOVER · IGNORED FOR ${min} MINUTES`,
    forcedTitle: 'GET UP.',
    forcedSub: "Fine. I'm taking the break for both of us. Your code will still be there when you get back. So will the bugs.",
    chosenKicker: 'BREAK · YOU STARTED IT. RESPECT.',
    chosenTitle: 'Go. Be vertical.',
    chosenSub: 'Both screens are mine for a bit. Walk somewhere with a door.',
    owedSub: 'This is the break you owed from that call. Pay it standing.',
    escForced: streak => streak > 1
        ? `Hold Esc for 3 seconds to escape. It counts as a skip, ends your ${streak} day streak, and I melt.`
        : 'Hold Esc for 3 seconds to escape. It counts as a skip, and I melt.',
    escChosen: 'Hold Esc for 3 seconds to come back early. Past the halfway mark it still counts.',
    escHalf: 'Hold Esc for 3 seconds to come back. You did more than half, so this one counts.',
    escMouse: 'No keyboard? Press and hold the key.',
    done: ['Back already? You look taller.', 'Break done. Sit like you mean it.'],
};

export const tease = [
    n => `That was ${n} keystrokes. Your hands aren't on a break either.`,
    () => "Still typing. I'm telling your chiropractor.",
    n => `${n} keys. We are counting these too.`,
    () => 'The keyboard will be here in {b} minutes. So will the bugs.',
    () => 'Typing during a break. Bold. Wrong, but bold.',
];

export const stretches = [
    {text: 'Stand up. All the way up.', sec: 20},
    {text: 'Reach for the ceiling, both arms.', sec: 30},
    {text: 'Lean left, lean right, slowly.', sec: 40},
    {text: 'Roll your shoulders back, 5 times.', sec: 30},
    {text: 'Walk somewhere with a door.', sec: 0},
];

export const stretchHeadline = [
    ['Reach up.', 'Like me.', 'Higher.', 'Pretend the ceiling owes you money.'],
    ['Stand tall.', 'Taller.', 'There.', 'This is what your spine is for.'],
];

export const eye = [
    {title: 'Look far away.', body: 'Something 6 metres off. A window counts. A second monitor does not.'},
    {title: 'Eyes off the screen.', body: 'Find the furthest thing in the room and stare at it like it owes you.'},
    {title: 'Twenty seconds, eyes up.', body: 'Look at something that is not a screen. Birds count double.'},
];

export const water = [
    'I drank a glass',
    'The kitchen is a walk. That is the point.',
];

export const ended = {
    taken: ['Break done. You look taller.', 'Welcome back. Sit like you mean it.'],
    skipped: ['Skipped. It is on your record.', 'Noted. I melted a little.'],
    away: ["You were gone a while. That counts. I'm proud."],
    cancelled: ['Changed your mind? Fine. The clock carries on.'],
};

// What to call each reason a break is held. The keys are the names a platform reports.
export const REASON_LABEL = {
    mic: 'mic is live',
    camera: 'camera is on',
    share: 'screen is shared',
    video: 'fullscreen video',
    dnd: 'Do Not Disturb',
    manual: 'you asked for quiet',
    paused: 'done for today',
};

export {pick};

export function fill(text, cfg) {
    return text.replace('{w}', cfg.moveEveryMin).replace('{b}', cfg.moveMin);
}
