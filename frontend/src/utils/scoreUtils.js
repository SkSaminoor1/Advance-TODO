/**
 * Calculate a 0-100 punctuality performance score from a list of tasks.
 *
 * Rules:
 * - Baseline: 75 if zero completed tasks, otherwise start at 50.
 * - For each completed task (comparing completed_at || updated_at vs deadline):
 *   - Completed > 1 hour before deadline: +7
 *   - Completed within 1 hour before deadline (0 <= diff <= 1h): -3
 *   - Completed after deadline (diff < 0): -10
 * - Clamped strictly to [0, 100].
 */
export function calculatePerformanceScore(tasks = []) {
  const list = Array.isArray(tasks) ? tasks : [];
  const completedTasks = list.filter((t) => t && t.is_completed);

  let score;
  const changes = [];
  if (completedTasks.length === 0) {
    score = 75;
  } else {
    score = 50;
    for (const task of completedTasks) {
      const completedRef = task.completed_at || task.updated_at;
      if (!completedRef || !task.deadline) continue;

      const completedMs = new Date(completedRef).getTime();
      const deadlineMs = new Date(task.deadline).getTime();
      if (Number.isNaN(completedMs) || Number.isNaN(deadlineMs)) continue;

      const diffHours = (deadlineMs - completedMs) / (1000 * 60 * 60);
      let delta = 0;
      let reason = '';
      let tone = 'pos';
      if (diffHours > 1) {
        delta = 7;
        reason = 'Completed early (>1h)';
        tone = 'pos';
      } else if (diffHours >= 0) {
        delta = -3;
        reason = 'Near deadline (<1h)';
        tone = 'warn';
      } else {
        delta = -10;
        reason = 'Completed late';
        tone = 'neg';
      }

      score += delta;
      changes.push({
        id: task.id,
        taskCode: task.task_code || '',
        title: task.title || 'Untitled task',
        delta,
        reason,
        tone,
        completedAtMs: completedMs,
      });
    }
  }

  changes.sort((a, b) => b.completedAtMs - a.completedAtMs);
  const recentChanges = changes.slice(0, 5);

  score = Math.max(0, Math.min(100, Math.round(score)));

  let label = 'GOOD';
  let color = '#84CC16';

  if (score <= 25) {
    label = 'POOR';
    color = '#EF4444';
  } else if (score <= 50) {
    label = 'FAIR';
    color = '#F59E0B';
  } else if (score <= 75) {
    label = 'GOOD';
    color = '#84CC16';
  } else {
    label = 'EXCELLENT';
    color = '#16A34A';
  }

  // Needle rotates from -90deg (score 0) to +90deg (score 100)
  const angle = -90 + (score / 100) * 180;

  return {
    score,
    label,
    color,
    angle,
    completedCount: completedTasks.length,
    recentChanges,
  };
}
