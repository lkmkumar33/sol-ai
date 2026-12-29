import React from 'react';

import {fireEvent, render} from '../../../../jest/test-utils';
import {learnStore, LearnStore, dayKey} from '../../../store/LearnStore';
import {dailyWords, pickQuestions, QUESTIONS, WORDS} from '../content';
import {LearnScreen} from '../LearnScreen';

describe('content', () => {
  it('has a valid answer for every question', () => {
    for (const q of QUESTIONS) {
      expect(q.options[q.answer]).toBeDefined();
      expect(new Set(q.options).size).toBe(q.options.length);
    }
    expect(new Set(WORDS.map(w => w.word)).size).toBe(WORDS.length);
  });

  it('changes the daily words from one day to the next', () => {
    const one = dailyWords(new Date(2026, 0, 1));
    const two = dailyWords(new Date(2026, 0, 2));
    expect(one).toHaveLength(8);
    expect(one[0]).not.toEqual(two[0]);
  });

  it('picks ten different questions', () => {
    expect(new Set(pickQuestions()).size).toBe(10);
  });
});

describe('LearnStore', () => {
  it('counts a streak across days, even before today’s practice', () => {
    const store = new LearnStore();
    const today = new Date(2026, 2, 1);
    store.days = {
      [dayKey(new Date(2026, 1, 28))]: 1,
      [dayKey(new Date(2026, 1, 27))]: 2,
    };
    expect(store.streak(today)).toBe(2);
    expect(store.week(today)).toHaveLength(7);
  });

  it('gives points once per word', () => {
    const store = new LearnStore();
    store.markLearned('honest');
    store.markLearned('honest');
    store.recordQuiz(70);
    expect(store.points).toBe(30);
    expect(store.bestScore).toBe(70);
  });
});

describe('LearnScreen', () => {
  it('runs a full quiz and saves the score', () => {
    const before = learnStore.quizzesDone;
    const screen = render(<LearnScreen />, {withNavigation: true});
    fireEvent.press(screen.getByTestId('learn-tile-quiz'));
    for (let i = 0; i < 10; i++) {
      fireEvent.press(screen.getByTestId('quiz-option-0'));
      expect(screen.getByTestId('quiz-why')).toBeTruthy();
      fireEvent.press(screen.getByTestId('quiz-next'));
    }
    expect(screen.getByTestId('quiz-score')).toBeTruthy();
    expect(learnStore.quizzesDone).toBe(before + 1);
  });

  it('marks a daily word as learned', () => {
    const screen = render(<LearnScreen />, {withNavigation: true});
    fireEvent.press(screen.getByTestId('learn-start'));
    const word = dailyWords()[0]!.word;
    fireEvent.press(screen.getByTestId(`learn-word-${word}`));
    expect(learnStore.learnedWords).toContain(word);
  });
});
