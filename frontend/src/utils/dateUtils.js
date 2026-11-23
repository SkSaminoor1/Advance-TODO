// Date and countdown utilities for Todo tasks

export function formatDateTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return isoString;

  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimeOnly(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// Convert a Date to input[type="datetime-local"] format: YYYY-MM-DDTHH:MM
export function toDateTimeLocalString(date) {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

// Returns detailed status including minutes left and countdown description
export function getDeadlineInfo(deadlineIso, isCompleted = false) {
  if (!deadlineIso) {
    return {
      minutesLeft: null,
      isOverdue: false,
      isOneHourWindow: false,
      badgeText: 'No deadline',
      badgeClass: 'badge-neutral',
    };
  }

  if (isCompleted) {
    return {
      minutesLeft: null,
      isOverdue: false,
      isOneHourWindow: false,
      badgeText: 'Completed',
      badgeClass: 'badge-completed',
    };
  }

  const deadline = new Date(deadlineIso);
  const now = new Date();
  const diffMs = deadline.getTime() - now.getTime();
  const diffMinutes = Math.round(diffMs / (1000 * 60));

  // Check 1-hour window: 55 to 60 minutes
  const isOneHourWindow = diffMinutes >= 55 && diffMinutes <= 60;
  const isOverdue = diffMinutes < 0;

  let badgeText = '';
  let badgeClass = 'badge-normal';

  if (isOverdue) {
    const overdueMins = Math.abs(diffMinutes);
    if (overdueMins < 60) {
      badgeText = `Overdue by ${overdueMins}m`;
    } else if (overdueMins < 1440) {
      badgeText = `Overdue by ${Math.floor(overdueMins / 60)}h ${overdueMins % 60}m`;
    } else {
      badgeText = `Overdue by ${Math.floor(overdueMins / 1440)}d`;
    }
    badgeClass = 'badge-overdue';
  } else if (isOneHourWindow) {
    badgeText = `Due in ${diffMinutes}m (1-Hour Alert!)`;
    badgeClass = 'badge-urgent';
  } else if (diffMinutes < 55) {
    if (diffMinutes <= 1) {
      badgeText = `Due in < 1m`;
    } else {
      badgeText = `Due in ${diffMinutes}m`;
    }
    badgeClass = 'badge-critical';
  } else if (diffMinutes <= 120) {
    badgeText = `Due in ${diffMinutes}m`;
    badgeClass = 'badge-warning';
  } else if (diffMinutes < 1440) {
    const hrs = Math.floor(diffMinutes / 60);
    const mins = diffMinutes % 60;
    badgeText = mins > 0 ? `Due in ${hrs}h ${mins}m` : `Due in ${hrs}h`;
    badgeClass = 'badge-soon';
  } else {
    const days = Math.floor(diffMinutes / 1440);
    badgeText = days === 1 ? 'Due tomorrow' : `Due in ${days} days`;
    badgeClass = 'badge-normal';
  }

  return {
    minutesLeft: diffMinutes,
    isOverdue,
    isOneHourWindow,
    badgeText,
    badgeClass,
  };
}
