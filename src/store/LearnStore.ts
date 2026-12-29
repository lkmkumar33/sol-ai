import {makeAutoObservable} from 'mobx';
import {makePersistable} from 'mobx-persist-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Local date as YYYY-MM-DD, so a day ends at the learner's midnight. */
export const dayKey = (date: Date = new Date()): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

const daysBefore = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() - days);

/** English-learning progress. Kept on the phone only. */
export class LearnStore {
  learnedWords: string[] = [];
  quizzesDone = 0;
  bestScore = 0;
  /** Activities finished per day, keyed by `dayKey`. */
  days: Record<string, number> = {};

  constructor() {
    makeAutoObservable(this);
    makePersistable(this, {
      name: 'LearnStore',
      properties: ['learnedWords', 'quizzesDone', 'bestScore', 'days'],
      storage: AsyncStorage,
    });
  }

  private countToday() {
    const key = dayKey();
    this.days = {...this.days, [key]: (this.days[key] ?? 0) + 1};
  }

  markLearned(word: string) {
    if (this.learnedWords.includes(word)) {
      return;
    }
    this.learnedWords.push(word);
    this.countToday();
  }

  /** `percent` is the share of correct answers, 0 to 100. */
  recordQuiz(percent: number) {
    this.quizzesDone += 1;
    this.bestScore = Math.max(this.bestScore, percent);
    this.countToday();
  }

  get points(): number {
    return this.learnedWords.length * 10 + this.quizzesDone * 20;
  }

  /** Days in a row with some practice. Today may still be empty. */
  streak(today: Date = new Date()): number {
    let back = this.days[dayKey(today)] ? 0 : 1;
    let count = 0;
    while (this.days[dayKey(daysBefore(today, back))]) {
      count++;
      back++;
    }
    return count;
  }

  /** The last seven days, oldest first. */
  week(today: Date = new Date()): {date: Date; count: number}[] {
    return Array.from({length: 7}, (_, i) => {
      const date = daysBefore(today, 6 - i);
      return {date, count: this.days[dayKey(date)] ?? 0};
    });
  }
}

export const learnStore = new LearnStore();
