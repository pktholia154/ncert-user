import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeQuizAttempt,
  buildNormalizedQuizzes,
  formatDuration,
  formatHumanDuration,
} from './analytics';
import type { QuizQuestion, QuizSetDTO } from '../types/curriculum';

const SAMPLE_SETS: QuizSetDTO[] = [
  {
    quizId: 'quiz_1',
    quizNumber: 1,
    title: 'Quiz 1: Core Concepts',
    difficultyTier: 'Easy',
    mappedTier: 'foundation',
    focusTopics: ['Photosynthesis', 'Chlorophyll'],
    estimatedMinutes: 8,
    questionCount: 2,
  },
  {
    quizId: 'quiz_2',
    quizNumber: 2,
    title: 'Quiz 2: Application & HOTS',
    difficultyTier: 'HOTS',
    mappedTier: 'competitive',
    focusTopics: ['Respiration'],
    estimatedMinutes: 10,
    questionCount: 2,
  },
];

const SAMPLE_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    tier: 'foundation',
    quizId: 'quiz_1',
    quizNumber: 1,
    prompt: 'Where does photosynthesis occur?',
    options: ['Chloroplast', 'Mitochondria', 'Nucleus', 'Ribosome'],
    correctIndex: 0,
    explanation: 'Chloroplasts contain chlorophyll.',
    conceptTag: 'Photosynthesis',
    bloomLevel: 'Remember',
  },
  {
    id: 'q2',
    tier: 'foundation',
    quizId: 'quiz_1',
    quizNumber: 1,
    prompt: 'Which gas is released during photosynthesis?',
    options: ['CO2', 'O2', 'N2', 'CH4'],
    correctIndex: 1,
    explanation: 'Oxygen is released by photolysis of water.',
    conceptTag: 'Chlorophyll',
    bloomLevel: 'Understand',
  },
  {
    id: 'q3',
    tier: 'competitive',
    quizId: 'quiz_2',
    quizNumber: 2,
    prompt: 'ATP synthesis occurs primarily in:',
    options: ['Golgi body', 'Mitochondria', 'Lysosome', 'Vacuole'],
    correctIndex: 1,
    explanation: 'Mitochondria produce ATP via oxidative phosphorylation.',
    conceptTag: 'Respiration',
    bloomLevel: 'Apply',
  },
  {
    id: 'q4',
    tier: 'competitive',
    quizId: 'quiz_2',
    quizNumber: 2,
    prompt: 'Anaerobic respiration in yeast produces:',
    options: ['Lactic acid', 'Ethanol & CO2', 'Glucose', 'Oxygen'],
    correctIndex: 1,
    explanation: 'Yeast fermentation yields ethanol and carbon dioxide.',
    conceptTag: 'Respiration',
    bloomLevel: 'Analyze',
  },
];

test('buildNormalizedQuizzes separates explicit quizSets cleanly', () => {
  const quizzes = buildNormalizedQuizzes(SAMPLE_SETS, SAMPLE_QUESTIONS, 'Life Processes');
  assert.equal(quizzes.length, 2);
  assert.equal(quizzes[0].quizId, 'quiz_1');
  assert.equal(quizzes[0].questions.length, 2);
  assert.equal(quizzes[1].quizId, 'quiz_2');
  assert.equal(quizzes[1].questions.length, 2);
});

test('buildNormalizedQuizzes falls back to tier-based quizzes when quizSets is empty', () => {
  const quizzes = buildNormalizedQuizzes([], SAMPLE_QUESTIONS, 'Life Processes');
  assert.equal(quizzes.length, 2);
  assert.equal(quizzes[0].quizId, 'tier_foundation');
  assert.equal(quizzes[1].quizId, 'tier_competitive');
});

test('analyzeQuizAttempt computes score, accuracy, skipped count, and concept/Bloom breakdown', () => {
  const quizzes = buildNormalizedQuizzes(SAMPLE_SETS, SAMPLE_QUESTIONS, 'Life Processes');
  const qz1 = quizzes[0];

  const report = analyzeQuizAttempt(qz1, { q1: 0, q2: 0 }, 150);
  assert.equal(report.total, 2);
  assert.equal(report.correctCount, 1);
  assert.equal(report.wrongCount, 1);
  assert.equal(report.skippedCount, 0);
  assert.equal(report.accuracyPercent, 50);
  assert.equal(report.attemptedAccuracyPercent, 50);
  assert.equal(report.masteryBand.level, 'developing');
  assert.equal(report.conceptBreakdown[0].label, 'Chlorophyll');
  assert.equal(report.conceptBreakdown[0].accuracyPercent, 0);
  assert.equal(report.conceptBreakdown[1].label, 'Photosynthesis');
  assert.equal(report.conceptBreakdown[1].accuracyPercent, 100);
  assert.equal(report.bloomBreakdown.length, 2);
});

test('analyzeQuizAttempt handles skipped questions accurately', () => {
  const quizzes = buildNormalizedQuizzes(SAMPLE_SETS, SAMPLE_QUESTIONS, 'Life Processes');
  const report = analyzeQuizAttempt(quizzes[1], { q3: 1 }, 60);
  assert.equal(report.correctCount, 1);
  assert.equal(report.wrongCount, 0);
  assert.equal(report.skippedCount, 1);
  assert.equal(report.accuracyPercent, 50);
  assert.equal(report.attemptedAccuracyPercent, 100);
});

test('duration formatters render clean zero-padded and human-readable strings', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(125), '02:05');
  assert.equal(formatHumanDuration(45), '45s');
  assert.equal(formatHumanDuration(120), '2m');
  assert.equal(formatHumanDuration(135), '2m 15s');
});
