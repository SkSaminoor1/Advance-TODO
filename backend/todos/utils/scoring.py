from todos.models import Todo


def calculate_user_performance_score(user, organization=None):
    """
    Calculate a 0-100 punctuality performance score for a user, mirroring frontend scoreUtils.js:
    - Baseline: 75 if 0 completed tasks, otherwise start at 50.
    - For each completed task (comparing completed_at or updated_at vs deadline):
      - Completed > 1 hour before deadline: +7
      - Completed within 1 hour before deadline (0 <= diff <= 1h): -3
      - Completed after deadline (diff < 0): -10
    - Clamped strictly between 0 and 100.
    """
    qs = Todo.objects.filter(user=user, is_completed=True)
    if organization is not None:
        qs = qs.filter(organization=organization)

    if not qs.exists():
        return 75

    score = 50
    for task in qs:
        completed_ref = task.completed_at or task.updated_at
        if completed_ref and task.deadline:
            diff_hours = (task.deadline - completed_ref).total_seconds() / 3600.0
            if diff_hours > 1:
                score += 7
            elif diff_hours >= 0:
                score -= 3
            else:
                score -= 10

    return max(0, min(100, round(score)))
