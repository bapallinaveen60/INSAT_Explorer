import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getAllQuizCompletions,
  getQuizCompletion,
  recordQuizCompletion,
  getCompletedQuizCount,
  PROGRESS_UPDATED_EVENT,
} from '../progressStorage';

function createMockStorage() {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => (key in store ? store[key] : null),
    setItem: (key: string, value: string) => {
      store[key] = String(value);
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
}

describe('progressStorage', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const mockStorage = createMockStorage();
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {
      localStorage: mockStorage,
      dispatchEvent,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalWindow !== undefined) {
      globalThis.window = originalWindow;
    }
  });

  it('returns an empty map when no completions are stored', () => {
    expect(getAllQuizCompletions()).toEqual({});
    expect(getQuizCompletion('q-1.1')).toBeNull();
    expect(getCompletedQuizCount()).toBe(0);
  });

  it('records and retrieves quiz completions and dispatches progress event', () => {
    const updated = recordQuizCompletion('q-1.1', 'opt-a', true);
    expect(updated['q-1.1']).toMatchObject({
      questionId: 'q-1.1',
      selectedOptionId: 'opt-a',
      isCorrect: true,
    });
    expect(typeof updated['q-1.1'].completedAt).toBe('string');

    const fetched = getQuizCompletion('q-1.1');
    expect(fetched).not.toBeNull();
    expect(fetched?.selectedOptionId).toBe('opt-a');
    expect(fetched?.isCorrect).toBe(true);

    expect(window.dispatchEvent).toHaveBeenCalledTimes(1);
    const dispatchedEvent = vi.mocked(window.dispatchEvent).mock.calls[0][0];
    expect(dispatchedEvent.type).toBe(PROGRESS_UPDATED_EVENT);
  });

  it('counts all completed quizzes or filters by questionIds', () => {
    recordQuizCompletion('q-1.1', 'opt-a', true);
    recordQuizCompletion('q-2.1', 'opt-b', false);
    recordQuizCompletion('q-3.1', 'opt-c', true);

    expect(getCompletedQuizCount()).toBe(3);
    expect(getCompletedQuizCount(['q-1.1', 'q-3.1', 'q-4.1'])).toBe(2);
    expect(getCompletedQuizCount([])).toBe(0);
  });

  it('handles corrupted JSON in localStorage gracefully', () => {
    window.localStorage.setItem('insat_explorer_quiz_progress_v1', '{bad-json');
    expect(getAllQuizCompletions()).toEqual({});
  });

  it('returns safe defaults when window is undefined (SSR)', () => {
    vi.stubGlobal('window', undefined);
    expect(getAllQuizCompletions()).toEqual({});
    expect(getQuizCompletion('q-1.1')).toBeNull();
    expect(getCompletedQuizCount(['q-1.1'])).toBe(0);
  });
});
