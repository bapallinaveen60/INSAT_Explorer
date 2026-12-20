export interface QuizCompletionRecord {
  questionId: string;
  selectedOptionId: string;
  isCorrect: boolean;
  completedAt: string;
}

export type ProgressMap = Record<string, QuizCompletionRecord>;

const STORAGE_KEY = 'insat_explorer_quiz_progress_v1';
export const PROGRESS_UPDATED_EVENT = 'insat-progress-updated';

export function getAllQuizCompletions(): ProgressMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ProgressMap) : {};
  } catch {
    return {};
  }
}

export function getQuizCompletion(questionId: string): QuizCompletionRecord | null {
  const all = getAllQuizCompletions();
  return all[questionId] ?? null;
}

export function recordQuizCompletion(
  questionId: string,
  selectedOptionId: string,
  isCorrect: boolean
): ProgressMap {
  const all = getAllQuizCompletions();
  const updated: ProgressMap = {
    ...all,
    [questionId]: {
      questionId,
      selectedOptionId,
      isCorrect,
      completedAt: new Date().toISOString(),
    },
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent(PROGRESS_UPDATED_EVENT));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  return updated;
}

export function getCompletedQuizCount(questionIds?: string[]): number {
  const all = getAllQuizCompletions();
  if (!questionIds) {
    return Object.keys(all).length;
  }
  return questionIds.filter((id) => Boolean(all[id])).length;
}
