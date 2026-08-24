import { TFile } from 'obsidian';
import { PeriodicNoteType } from './periodic-note-detector';

// moment is bundled with Obsidian - import the function
import { moment } from 'obsidian';

// Type for moment instances - use the actual moment.Moment type
type Moment = ReturnType<typeof moment>;

export interface LinkTarget {
	type: PeriodicNoteType;
	date: Moment;
}

interface DateMatch {
	date: Moment;
}

export class NaturalLanguageParser {
	private writtenNumbers: Record<string, number> = {
		'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
		'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
		'eleven': 11, 'twelve': 12, 'thirteen': 13, 'fourteen': 14, 'fifteen': 15,
		'sixteen': 16, 'seventeen': 17, 'eighteen': 18, 'nineteen': 19, 'twenty': 20,
		'thirty': 30, 'forty': 40, 'fifty': 50, 'sixty': 60, 'seventy': 70,
		'eighty': 80, 'ninety': 90
	};

	private weekdays: Record<string, number> = {
		'sunday': 0, 'monday': 1, 'tuesday': 2, 'wednesday': 3,
		'thursday': 4, 'friday': 5, 'saturday': 6
	};

	private agoPattern: RegExp;
	private nextLastWeekdayPattern: RegExp;
	private thisOnWeekdayPattern: RegExp;
	private bareWeekdayPattern: RegExp;
	private numberWeekdayPattern: RegExp;
	private inWeekdayPattern: RegExp;
	private inPattern: RegExp;
	private fromNowPattern: RegExp;

	constructor() {
		const numberPattern = '(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)';
		const unitPattern = '(days?|weeks?|months?|quarters?|years?)';
		const weekdayPattern = '(sundays|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sunday|monday|tuesday|wednesday|thursday|friday|saturday)';
		const singularWeekdayPattern = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday)';

		this.agoPattern = new RegExp(`${numberPattern}\\s+${unitPattern}\\s+ago`, 'i');
		this.nextLastWeekdayPattern = new RegExp(`(next|last)\\s+${weekdayPattern}`, 'i');
		this.thisOnWeekdayPattern = new RegExp(`(this|on)\\s+${singularWeekdayPattern}`, 'i');
		this.bareWeekdayPattern = new RegExp(`^${singularWeekdayPattern}$`, 'i');
		this.numberWeekdayPattern = new RegExp(`${numberPattern}\\s+${weekdayPattern}\\s+(from\\s+now|ago)`, 'i');
		this.inWeekdayPattern = new RegExp(`in\\s+${numberPattern}\\s+${weekdayPattern}`, 'i');
		this.inPattern = new RegExp(`in\\s+${numberPattern}\\s+${unitPattern}`, 'i');
		this.fromNowPattern = new RegExp(`${numberPattern}\\s+${unitPattern}\\s+from\\s+now`, 'i');
	}


	private parseNumber(word: string): number | null {
		const lower = word.toLowerCase();
		if (this.writtenNumbers[lower]) {
			return this.writtenNumbers[lower];
		}
		const num = parseInt(lower);
		return isNaN(num) ? null : num;
	}

	private isValidPluralization(count: number, unit: string): boolean {
		// For count = 1, accept both "day" and "days"
		// For count > 1, require plural form ("days", not "day")
		if (count === 1) {
			return unit === 'day' || unit === 'days' || unit === 'week' || unit === 'weeks' ||
				unit === 'month' || unit === 'months' || unit === 'quarter' || unit === 'quarters' ||
				unit === 'year' || unit === 'years';
		} else {
			const isPlural = unit.endsWith('s');
			return isPlural;
		}
	}

	parsePhrase(phrase: string, currentType: PeriodicNoteType | null, currentFile: TFile, enableWrittenNumbers: boolean = true, workAcrossAllPeriodicNotes: boolean = false, workEverywhere: boolean = false, enablePrintedDates: boolean = true, enableBareWeekdays: boolean = false): LinkTarget | null {
		const now = moment();

		// Handle current file's date as reference point
		let referenceDate: moment.Moment;
		if (currentType) {
			const config = this.extractDateFromFilename(currentFile.basename, currentType);
			if (config) {
				referenceDate = config.date;
			} else {
				referenceDate = now;
			}
		} else {
			referenceDate = now;
		}

		if (enablePrintedDates) {
			const explicitDate = this.parseExplicitDate(phrase);
			if (explicitDate) {
				return { type: 'daily', date: explicitDate };
			}
		}

		const lowerPhrase = phrase.toLowerCase().trim();

		// Static phrases
		switch (lowerPhrase) {
			case 'yesterday':
				if (workAcrossAllPeriodicNotes || currentType === 'daily') {
					return { type: 'daily', date: referenceDate.clone().subtract(1, 'day') };
				}
				break;

			case 'tomorrow':
				if (workAcrossAllPeriodicNotes || currentType === 'daily') {
					return { type: 'daily', date: referenceDate.clone().add(1, 'day') };
				}
				break;

			case 'last week':
				if (workAcrossAllPeriodicNotes || currentType === 'weekly') {
					return { type: 'weekly', date: referenceDate.clone().subtract(1, 'week') };
				}
				break;

			case 'next week':
				if (workAcrossAllPeriodicNotes || currentType === 'weekly') {
					return { type: 'weekly', date: referenceDate.clone().add(1, 'week') };
				}
				break;

			case 'this week':
				if (workAcrossAllPeriodicNotes || currentType === 'weekly') {
					return { type: 'weekly', date: referenceDate.clone() };
				}
				break;

			case 'last month':
				if (workAcrossAllPeriodicNotes || currentType === 'monthly') {
					return { type: 'monthly', date: referenceDate.clone().subtract(1, 'month') };
				}
				break;

			case 'next month':
				if (workAcrossAllPeriodicNotes || currentType === 'monthly') {
					return { type: 'monthly', date: referenceDate.clone().add(1, 'month') };
				}
				break;

			case 'this month':
				if (workAcrossAllPeriodicNotes || currentType === 'monthly') {
					return { type: 'monthly', date: referenceDate.clone() };
				}
				break;

			case 'last quarter':
			case 'previous quarter':
				if (workAcrossAllPeriodicNotes || currentType === 'quarterly') {
					return { type: 'quarterly', date: referenceDate.clone().subtract(3, 'months') };
				}
				break;

			case 'next quarter':
				if (workAcrossAllPeriodicNotes || currentType === 'quarterly') {
					return { type: 'quarterly', date: referenceDate.clone().add(3, 'months') };
				}
				break;

			case 'this quarter':
				if (workAcrossAllPeriodicNotes || currentType === 'quarterly') {
					return { type: 'quarterly', date: referenceDate.clone() };
				}
				break;

			case 'last year':
			case 'previous year':
				if (workAcrossAllPeriodicNotes || currentType === 'yearly') {
					return { type: 'yearly', date: referenceDate.clone().subtract(1, 'year') };
				}
				break;

			case 'next year':
				if (workAcrossAllPeriodicNotes || currentType === 'yearly') {
					return { type: 'yearly', date: referenceDate.clone().add(1, 'year') };
				}
				break;

			case 'this year':
				if (workAcrossAllPeriodicNotes || currentType === 'yearly') {
					return { type: 'yearly', date: referenceDate.clone() };
				}
				break;
		}

		// this/on [weekday] — upcoming occurrence (today allowed, never past)
		const thisOnMatch = lowerPhrase.match(this.thisOnWeekdayPattern);
		if (thisOnMatch && thisOnMatch[2] && thisOnMatch[0] === lowerPhrase) {
			const weekday = this.weekdays[thisOnMatch[2]];
			if (weekday !== undefined) {
				const date = this.calculateUpcomingWeekday(weekday, referenceDate);
				const type = this.unitToType('days', currentType, workAcrossAllPeriodicNotes);
				if (type) {
					return { type, date };
				}
			}
		}

		// Dynamic patterns
		// X units ago
		const agoMatch = phrase.match(this.agoPattern);
		if (agoMatch && agoMatch[1] && agoMatch[2]) {
			const count = this.parseNumber(agoMatch[1]);
			const unit = this.normalizeUnit(agoMatch[2]);
			if (count && unit && this.isValidPluralization(count, agoMatch[2])) {
				const type = this.unitToType(unit, currentType, workAcrossAllPeriodicNotes);
				if (type) {
					return { type, date: referenceDate.clone().subtract(count, unit) };
				}
			}
		}

		// next/last [weekday]
		const nextLastMatch = phrase.match(this.nextLastWeekdayPattern);
		if (nextLastMatch && nextLastMatch[1] && nextLastMatch[2]) {
			const direction = nextLastMatch[1].toLowerCase();
			const weekdayName = nextLastMatch[2].toLowerCase().replace(/s$/, ''); // Remove plural 's'
			const weekday = this.weekdays[weekdayName];

			if (weekday !== undefined) {
				const isFuture = direction === 'next';
				const date = this.calculateWeekdayDate(weekday, 1, isFuture, referenceDate);
				const type = this.unitToType('days', currentType, workAcrossAllPeriodicNotes);
				if (type) {
					return { type, date };
				}
			}
		}

		// [number] [weekday] from now / ago
		const numberWeekdayMatch = phrase.match(this.numberWeekdayPattern);
		if (numberWeekdayMatch && numberWeekdayMatch[1] && numberWeekdayMatch[2] && numberWeekdayMatch[3]) {
			const count = this.parseNumber(numberWeekdayMatch[1]);
			const matchedWeekday = numberWeekdayMatch[2].toLowerCase();
			const isPlural = matchedWeekday.endsWith('s');
			const weekdayName = matchedWeekday.replace(/s$/, ''); // Remove plural 's'
			const direction = numberWeekdayMatch[3].toLowerCase();
			const weekday = this.weekdays[weekdayName];

			// Check pluralization: count=1 should be singular, count>1 should be plural
			const correctPluralization = (count === 1 && !isPlural) || (count !== 1 && isPlural);

			if (count && weekday !== undefined && correctPluralization) {
				const isFuture = direction === 'from now';
				const date = this.calculateWeekdayDate(weekday, count, isFuture, referenceDate);
				const type = this.unitToType('days', currentType, workAcrossAllPeriodicNotes);
				if (type) {
					return { type, date };
				}
			}
		}

		// in [number] [weekday]
		const inWeekdayMatch = phrase.match(this.inWeekdayPattern);
		if (inWeekdayMatch && inWeekdayMatch[1] && inWeekdayMatch[2]) {
			const count = this.parseNumber(inWeekdayMatch[1]);
			const matchedWeekday = inWeekdayMatch[2].toLowerCase();
			const isPlural = matchedWeekday.endsWith('s');
			const weekdayName = matchedWeekday.replace(/s$/, ''); // Remove plural 's'
			const weekday = this.weekdays[weekdayName];

			// Check pluralization: count=1 should be singular, count>1 should be plural
			const correctPluralization = (count === 1 && !isPlural) || (count !== 1 && isPlural);

			if (count && weekday !== undefined && correctPluralization) {
				const date = this.calculateWeekdayDate(weekday, count, true, referenceDate); // Always future for "in"
				const type = this.unitToType('days', currentType, workAcrossAllPeriodicNotes);
				if (type) {
					return { type, date };
				}
			}
		}

		// in X units
		const inMatch = phrase.match(this.inPattern);
		if (inMatch && inMatch[1] && inMatch[2]) {
			const count = this.parseNumber(inMatch[1]);
			const unit = this.normalizeUnit(inMatch[2]);
			if (count && unit && this.isValidPluralization(count, inMatch[2])) {
				const type = this.unitToType(unit, currentType, workAcrossAllPeriodicNotes);
				if (type) {
					return { type, date: referenceDate.clone().add(count, unit) };
				}
			}
		}

		// X units from now
		const fromNowMatch = phrase.match(this.fromNowPattern);
		if (fromNowMatch && fromNowMatch[1] && fromNowMatch[2]) {
			const count = this.parseNumber(fromNowMatch[1]);
			const unit = this.normalizeUnit(fromNowMatch[2]);
			if (count && unit && this.isValidPluralization(count, fromNowMatch[2])) {
				const type = this.unitToType(unit, currentType, workAcrossAllPeriodicNotes);
				if (type) {
					return { type, date: now.clone().add(count, unit) };
				}
			}
		}

		// Bare weekday (optional) — same upcoming semantics as this/on
		if (enableBareWeekdays) {
			const bareMatch = lowerPhrase.match(this.bareWeekdayPattern);
			if (bareMatch && bareMatch[1]) {
				const weekday = this.weekdays[bareMatch[1]];
				if (weekday !== undefined) {
					const date = this.calculateUpcomingWeekday(weekday, referenceDate);
					const type = this.unitToType('days', currentType, workAcrossAllPeriodicNotes);
					if (type) {
						return { type, date };
					}
				}
			}
		}

		return null;
	}

	private parseExplicitDate(phrase: string): Moment | null {
		const formats = [
			'MMMM D, YYYY',
			'MMMM Do, YYYY',
			'MMM D, YYYY',
			'YYYY-MM-DD',
			'M/D/YYYY',
			'M.D.YYYY',
			'M-D-YYYY',
			'M/D/YY',
			'M.D.YY',
			'M-D-YY'
		];

		for (const format of formats) {
			const m = moment(phrase, format, true);
			if (m.isValid()) {
				return m;
			}
		}

		return null;
	}

	private extractDateFromFilename(filename: string, type: PeriodicNoteType): DateMatch | null {
		// Simple date extraction - in a real implementation this would be more sophisticated
		// and use the actual format strings from the plugin configurations

		switch (type) {
			case 'daily': {
				const dailyMatch = filename.match(/(\d{4})-(\d{2})-(\d{2})/);
				if (dailyMatch) {
					return { date: moment(`${dailyMatch[1]}-${dailyMatch[2]}-${dailyMatch[3]}`, 'YYYY-MM-DD') };
				}
				break;
			}

			case 'weekly': {
				const weeklyMatch = filename.match(/(\d{4})-W(\d{2})/);
				if (weeklyMatch && weeklyMatch[1] && weeklyMatch[2]) {
					return { date: moment().year(parseInt(weeklyMatch[1])).week(parseInt(weeklyMatch[2])) };
				}
				break;
			}

			case 'monthly': {
				const monthlyMatch = filename.match(/(\d{4})-(\d{2})/);
				if (monthlyMatch && monthlyMatch[1] && monthlyMatch[2]) {
					return { date: moment(`${monthlyMatch[1]}-${monthlyMatch[2]}-01`, 'YYYY-MM-DD') };
				}
				break;
			}

			case 'quarterly': {
				const quarterlyMatch = filename.match(/(\d{4})-Q([1-4])/);
				if (quarterlyMatch && quarterlyMatch[1] && quarterlyMatch[2]) {
					const year = parseInt(quarterlyMatch[1]);
					const quarter = parseInt(quarterlyMatch[2]);
					return { date: moment().year(year).quarter(quarter) };
				}
				break;
			}

			case 'yearly': {
				const yearlyMatch = filename.match(/(\d{4})/);
				if (yearlyMatch) {
					return { date: moment(`${yearlyMatch[1]}-01-01`, 'YYYY-MM-DD') };
				}
				break;
			}
		}

		return null;
	}

	private normalizeUnit(unit: string): moment.unitOfTime.DurationConstructor {
		switch (unit.toLowerCase()) {
			case 'day':
			case 'days':
				return 'days';
			case 'week':
			case 'weeks':
				return 'weeks';
			case 'month':
			case 'months':
				return 'months';
			case 'quarter':
			case 'quarters':
				return 'quarters';
			case 'year':
			case 'years':
				return 'years';
			default:
				return 'days';
		}
	}

	private unitToType(unit: moment.unitOfTime.DurationConstructor, currentType: PeriodicNoteType | null, workAcrossAllPeriodicNotes: boolean): PeriodicNoteType | null {
		switch (unit) {
			case 'days':
				return workAcrossAllPeriodicNotes || currentType === 'daily' ? 'daily' : null;
			case 'weeks':
				return workAcrossAllPeriodicNotes || currentType === 'weekly' ? 'weekly' : null;
			case 'months':
				return workAcrossAllPeriodicNotes || currentType === 'monthly' ? 'monthly' : null;
			case 'quarters':
				return workAcrossAllPeriodicNotes || currentType === 'quarterly' ? 'quarterly' : null;
			case 'years':
				return workAcrossAllPeriodicNotes || currentType === 'yearly' ? 'yearly' : null;
			default:
				return null;
		}
	}

	private calculateWeekdayDate(weekday: number, count: number = 1, isFuture: boolean = true, referenceDate: Moment = moment()): Moment {
		const currentDay = referenceDate.day();
		let daysToAdd: number;

		if (isFuture) {
			// For future dates - always find the NEXT occurrence, never today
			if (weekday > currentDay) {
				daysToAdd = weekday - currentDay;
			} else if (weekday === currentDay) {
				daysToAdd = 7; // Next week if it's today
			} else {
				daysToAdd = 7 - (currentDay - weekday);
			}
			// Add additional weeks for count > 1
			daysToAdd += (count - 1) * 7;
		} else {
			// For past dates - always find the PREVIOUS occurrence, never today
			if (weekday < currentDay) {
				daysToAdd = -(currentDay - weekday);
			} else if (weekday === currentDay) {
				daysToAdd = -7; // Previous week if it's today
			} else {
				daysToAdd = -(7 - (weekday - currentDay));
			}
			// Subtract additional weeks for count > 1
			daysToAdd -= (count - 1) * 7;
		}

		return referenceDate.clone().add(daysToAdd, 'days');
	}

	/** Upcoming weekday: today allowed, never a past day in the current week. */
	private calculateUpcomingWeekday(weekday: number, referenceDate: Moment = moment()): Moment {
		const currentDay = referenceDate.day();
		const daysToAdd = weekday >= currentDay
			? weekday - currentDay
			: 7 - (currentDay - weekday);
		return referenceDate.clone().add(daysToAdd, 'days');
	}
}