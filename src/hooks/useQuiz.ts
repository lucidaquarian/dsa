import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildQuestions, nextQuestion, type Question } from '@/engine/quiz';
import { usePlaybackController, usePlaybackState } from './usePlayback';
import { useSessionStore } from '@/store/sessionStore';

export interface QuizState {
  enabled: boolean;
  /** Question being asked, when playback is held at its pause point. */
  pending: Question | null;
  /** The next question ahead of the cursor (pending or not). */
  upcoming: Question | null;
  answered: { choice: string; correct: boolean } | null;
  score: { correct: number; total: number };
  questionCount: number;
  toggle: () => void;
  answer: (choiceId: string) => void;
  continueAfter: () => void;
  skip: () => void;
}

/** Holds playback at each question, collects answers, and releases the gate when told. */
export function useQuiz(): QuizState {
  const controller = usePlaybackController();
  const { cursor } = usePlaybackState();
  const trace = useSessionStore((s) => s.trace);
  const [enabled, setEnabled] = useState(false);
  const [answered, setAnswered] = useState<QuizState['answered']>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [passed, setPassed] = useState<number>(-1);
  const questions = useMemo(() => (trace ? buildQuestions(trace) : []), [trace]);

  // A new trace starts a new round (state reset during render, per the React docs pattern).
  const [seenTrace, setSeenTrace] = useState(trace);
  if (seenTrace !== trace) {
    setSeenTrace(trace);
    setScore({ correct: 0, total: 0 });
    setAnswered(null);
    setPassed(-1);
  }

  const upcoming = useMemo(
    () =>
      enabled
        ? nextQuestion(
            questions.filter((q) => q.pauseAt > passed),
            cursor,
          )
        : null,
    [enabled, questions, cursor, passed],
  );
  const pending = upcoming?.pauseAt === cursor ? upcoming : null;

  // Keep the controller's gate on the upcoming question.
  useEffect(() => {
    controller.setLimit(enabled && upcoming ? upcoming.pauseAt : null);
  }, [controller, enabled, upcoming]);

  const toggle = useCallback(() => {
    setEnabled((v) => !v);
    setAnswered(null);
  }, []);

  const answer = useCallback(
    (choiceId: string) => {
      if (!pending || answered) return;
      const correct = choiceId === pending.answer;
      setAnswered({ choice: choiceId, correct });
      setScore((s) => ({ correct: s.correct + (correct ? 1 : 0), total: s.total + 1 }));
    },
    [pending, answered],
  );

  const continueAfter = useCallback(() => {
    if (!pending) return;
    setPassed(pending.pauseAt);
    setAnswered(null);
    controller.setLimit(null);
    controller.seek(pending.revealTo);
  }, [controller, pending]);

  const skip = useCallback(() => {
    if (!pending) return;
    setPassed(pending.pauseAt);
    setAnswered(null);
    controller.setLimit(null);
    controller.seek(pending.revealTo);
  }, [controller, pending]);

  return {
    enabled,
    pending,
    upcoming,
    answered,
    score,
    questionCount: questions.length,
    toggle,
    answer,
    continueAfter,
    skip,
  };
}
