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
  /** The answer given to the pending question, tied to its pause point. */
  answered: { choice: string; correct: boolean } | null;
  score: { correct: number; total: number };
  questionCount: number;
  /** 1-based place of the question in hand, so the card can say "2 of 5". */
  index: number;
  /** How each question went, in order, for the run of dashes above the question. */
  outcomes: ('correct' | 'wrong' | null)[];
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
  // Keyed by pause point so leaving a question and coming back restores its answer instead of
  // asking again (which would score it twice).
  const [answers, setAnswers] = useState<Record<number, { choice: string; correct: boolean }>>({});
  const [passed, setPassed] = useState<number>(-1);
  const questions = useMemo(() => (trace ? buildQuestions(trace) : []), [trace]);

  // A new trace, or a restart, begins a new round (state reset during render, per the React docs).
  const [seenTrace, setSeenTrace] = useState(trace);
  if (seenTrace !== trace) {
    setSeenTrace(trace);
    setAnswers({});
    setPassed(-1);
  }
  // Returning to the start begins a new round; answering a question that sits at cursor 0 does not.
  const [prevCursor, setPrevCursor] = useState(cursor);
  if (prevCursor !== cursor) {
    setPrevCursor(cursor);
    if (cursor === 0 && prevCursor > 0) {
      setAnswers({});
      setPassed(-1);
    }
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
  const answered = pending ? (answers[pending.pauseAt] ?? null) : null;
  const score = useMemo(() => {
    const given = Object.values(answers);
    return { correct: given.filter((a) => a.correct).length, total: given.length };
  }, [answers]);

  // Keep the controller's gate on the upcoming question.
  useEffect(() => {
    controller.setLimit(enabled && upcoming ? upcoming.pauseAt : null);
  }, [controller, enabled, upcoming]);

  const toggle = useCallback(() => {
    setEnabled((v) => !v);
  }, []);

  const answer = useCallback(
    (choiceId: string) => {
      if (!pending || answers[pending.pauseAt]) return;
      setAnswers((prev) => ({
        ...prev,
        [pending.pauseAt]: { choice: choiceId, correct: choiceId === pending.answer },
      }));
    },
    [pending, answers],
  );

  const advance = useCallback(() => {
    if (!pending) return;
    setPassed(pending.pauseAt);
    controller.setLimit(null);
    controller.seek(pending.revealTo);
  }, [controller, pending]);

  const outcomes = useMemo(
    () =>
      questions.map((q) => {
        const given = answers[q.pauseAt];
        return given === undefined
          ? null
          : given.correct
            ? ('correct' as const)
            : ('wrong' as const);
      }),
    [questions, answers],
  );
  // Past the last question there is no "question in hand", so the counter holds at the end of
  // the run rather than falling back to zero and reading as though nothing had been asked.
  const index =
    upcoming === null
      ? questions.length
      : questions.findIndex((q) => q.pauseAt === upcoming.pauseAt) + 1;

  return {
    enabled,
    pending,
    upcoming,
    answered,
    score,
    questionCount: questions.length,
    index,
    outcomes,
    toggle,
    answer,
    continueAfter: advance,
    skip: advance,
  };
}
