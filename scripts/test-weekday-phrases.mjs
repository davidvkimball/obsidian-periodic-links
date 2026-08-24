/**
 * Reliability checks for weekday phrase detection + upcoming-date math.
 * Run: node scripts/test-weekday-phrases.mjs
 */

const WEEKDAYS = {
	sunday: 0, monday: 1, tuesday: 2, wednesday: 3,
	thursday: 4, friday: 5, saturday: 6
};

const SINGULAR = Object.keys(WEEKDAYS).join('|');

function calculateUpcomingWeekday(weekday, refDay) {
	return weekday >= refDay ? weekday - refDay : 7 - (refDay - weekday);
}

function calculateNextWeekday(weekday, refDay) {
	if (weekday > refDay) return weekday - refDay;
	if (weekday === refDay) return 7;
	return 7 - (refDay - weekday);
}

function dayName(n) {
	return Object.keys(WEEKDAYS).find(k => WEEKDAYS[k] === n);
}

let passed = 0;
let failed = 0;

function assert(condition, message) {
	if (condition) {
		passed++;
	} else {
		failed++;
		console.error(`FAIL: ${message}`);
	}
}

function assertEq(actual, expected, message) {
	assert(actual === expected, `${message} (got ${actual}, expected ${expected})`);
}

// --- Date math: this/on/bare (today allowed, never past) ---
console.log('== Upcoming weekday math (this/on/bare) ==');
for (let ref = 0; ref <= 6; ref++) {
	for (let target = 0; target <= 6; target++) {
		const delta = calculateUpcomingWeekday(target, ref);
		assert(delta >= 0 && delta <= 6, `${dayName(ref)} → ${dayName(target)}: delta in 0..6`);
		if (target >= ref) {
			assertEq(delta, target - ref, `${dayName(ref)} → this ${dayName(target)} (same/future week)`);
		} else {
			assertEq(delta, 7 - (ref - target), `${dayName(ref)} → this ${dayName(target)} (rolls to next week)`);
		}
		// Never lands on a past day of the same week
		assert(!(delta === 0 && target < ref), `never past: ${dayName(ref)} → ${dayName(target)}`);
	}
}

// Today is Thursday → this Thursday = today (0)
assertEq(calculateUpcomingWeekday(4, 4), 0, 'Thursday → this Thursday = today');
// Friday → this Thursday = next week (+6)
assertEq(calculateUpcomingWeekday(4, 5), 6, 'Friday → this Thursday = next Thursday');
// Monday → this Thursday = +3
assertEq(calculateUpcomingWeekday(4, 1), 3, 'Monday → this Thursday = +3');

// next Thursday skips today
assertEq(calculateNextWeekday(4, 4), 7, 'Thursday → next Thursday = +7');
assertEq(calculateNextWeekday(4, 1), 3, 'Monday → next Thursday = +3');

// --- Detection patterns (mirror main.ts) ---
console.log('== Phrase detection ==');

const staticPhrases = [
	...SINGULAR.split('|').map(d => `this ${d}`),
	...SINGULAR.split('|').map(d => `on ${d}`),
];

function matchStatic(beforeCursor, phrase) {
	const pattern = new RegExp(`\\b${phrase}([\\s.,;:!?"']+)$`, 'i');
	return beforeCursor.match(pattern);
}

function matchBare(beforeCursor) {
	const pattern = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)([\s.,;:!?"']+)$/i;
	const m = beforeCursor.match(pattern);
	if (!m || m.index === undefined) return null;
	const before = beforeCursor.substring(0, m.index);
	if (/(?:next|last|this|on|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s+$/i.test(before)) {
		return null;
	}
	return m;
}

function matchNextLast(beforeCursor) {
	const pattern = new RegExp(`(next|last)\\s+(${SINGULAR})([\\s.,;:!?"']+)$`, 'i');
	return beforeCursor.match(pattern);
}

// Issue #1 example context
const issueLine = 'Alex out tomorrow, not this Thursday ';
assert(!!matchStatic(issueLine, 'this thursday'), 'detects "this Thursday " in issue sentence');
assertEq(matchStatic(issueLine, 'this thursday')[0].trim().toLowerCase().replace(/[.,;:!?"']+$/, ''), 'this thursday', 'captures this thursday');

for (const day of SINGULAR.split('|')) {
	assert(!!matchStatic(`meet this ${day} `, `this ${day}`), `detects this ${day}`);
	assert(!!matchStatic(`due on ${day}.`, `on ${day}`), `detects on ${day}`);
	assert(!!matchStatic(`This ${day.charAt(0).toUpperCase()}${day.slice(1)} `, `this ${day}`), `case-insensitive this ${day}`);
}

// Bare off by default: we only check the regex when enabled
assert(!!matchBare('see you Thursday '), 'bare regex matches Thursday');
assert(!matchBare('see you next Thursday '), 'bare does not steal next Thursday');
assert(!matchBare('see you last Thursday '), 'bare does not steal last Thursday');
assert(!matchBare('see you this Thursday '), 'bare does not steal this Thursday');
assert(!matchBare('see you on Thursday '), 'bare does not steal on Thursday');
assert(!matchBare('in 2 Thursdays '), 'bare does not match plural Thursdays');
assert(!matchBare('three Thursdays from now '), 'bare ignores number+weekday contexts via plural');

// Decorated patterns still work
assert(!!matchNextLast('next Thursday '), 'detects next Thursday');
assert(!!matchNextLast('last Tuesday '), 'detects last Tuesday');

// Consistency: every static this/on phrase is listed
assertEq(staticPhrases.length, 14, '7 this + 7 on phrases');

// Parser-style full-phrase match for this/on
const thisOnPattern = new RegExp(`^(this|on)\\s+(${SINGULAR})$`, 'i');
for (const day of SINGULAR.split('|')) {
	assert(!!`this ${day}`.match(thisOnPattern), `parser accepts this ${day}`);
	assert(!!`on ${day}`.match(thisOnPattern), `parser accepts on ${day}`);
	assert(!`this ${day}s`.match(thisOnPattern), `parser rejects this ${day}s`);
}

// Bare setting gate (simulated)
function parseBare(phrase, enableBare) {
	if (!enableBare) return null;
	const m = phrase.toLowerCase().trim().match(new RegExp(`^(${SINGULAR})$`, 'i'));
	return m ? m[1] : null;
}
assertEq(parseBare('Thursday', false), null, 'bare off → no parse');
assertEq(parseBare('Thursday', true), 'thursday', 'bare on → parses');
assertEq(parseBare('this Thursday', true), null, 'bare parser only exact weekday');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
