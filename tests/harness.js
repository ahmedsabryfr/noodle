// A test runner small enough to read in one go. Run a test file with: gjs -m tests/<name>.test.js
let failed = 0, passed = 0;

export function test(name, fn) {
    try {
        fn();
        passed++;
        print(`  ok   ${name}`);
    } catch (e) {
        failed++;
        print(`  FAIL ${name}\n       ${e.message}`);
    }
}

export function eq(actual, expected, what = '') {
    const a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b)
        throw new Error(`${what} expected ${b}, got ${a}`);
}

export function ok(cond, what = 'condition') {
    if (!cond)
        throw new Error(`${what} is false`);
}

export function done() {
    print(`\n${passed} passed, ${failed} failed`);
    if (failed)
        imports.system.exit(1);
}
