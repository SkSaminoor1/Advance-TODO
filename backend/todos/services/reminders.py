from datetime import timedelta
import logging
from django.core.mail import get_connection, EmailMultiAlternatives
from django.utils import timezone
from django.utils.html import escape

from todos.models import Todo, OrganizationEmailSettings

logger = logging.getLogger(__name__)


def send_task_reminder_email(todo, is_manual=False, sender_user=None, use_console_fallback=False):
    """Send a branded HTML + plain-text deadline reminder email for an organization task."""
    if not todo.organization_id:
        return False, "Reminders are only supported for organization tasks."

    recipient_email = (todo.user.email or "").strip()
    if not recipient_email:
        return False, f"User '{todo.user.username}' does not have an email address."

    email_settings = OrganizationEmailSettings.objects.filter(
        organization=todo.organization,
        is_active=True,
    ).first()

    if email_settings:
        connection = get_connection(
            backend='django.core.mail.backends.smtp.EmailBackend',
            host='smtp.gmail.com',
            port=587,
            username=email_settings.sender_email,
            password=email_settings.app_password,
            use_tls=True,
            fail_silently=False,
            timeout=15,
        )
        display = (email_settings.display_name or "").strip()
        from_email = f"{display} <{email_settings.sender_email}>" if display else email_settings.sender_email
    elif use_console_fallback:
        connection = get_connection(backend='django.core.mail.backends.console.EmailBackend')
        from_email = f"BeforTym ({todo.organization.name}) <noreply@befortym.local>"
    else:
        return False, "Organization mail provider is not configured or automated reminders are paused."

    now = timezone.now()
    mins_left = round((todo.deadline - now).total_seconds() / 60)
    time_status = f"in {mins_left} minute(s)" if mins_left >= 0 else f"overdue by {abs(mins_left)} minute(s)"
    nudge_label = "Supervisor Reminder" if is_manual else "1-Hour Deadline Alert"
    assignee_name = todo.user.get_full_name() or todo.user.username
    sender_note = f" (sent by {sender_user.get_full_name() or sender_user.username})" if is_manual and sender_user else ""

    subject = f"[{todo.organization.name}] {nudge_label}: {todo.title} ({todo.priority} Priority)"
    text_body = (
        f"Hello {assignee_name},\n\n"
        f"This is a {nudge_label.lower()}{sender_note} for your task in {todo.organization.name}:\n\n"
        f"Task: {todo.title}\n"
        f"Priority: {todo.priority}\n"
        f"Deadline: {todo.deadline.strftime('%Y-%m-%d %H:%M UTC')} ({time_status})\n"
    )
    if todo.description:
        text_body += f"Details: {todo.description}\n"
    text_body += "\nPlease log in to BeforTym to review and complete this task.\n"

    priority_color = "#dc2626" if todo.priority == "High" else ("#d97706" if todo.priority == "Medium" else "#16a34a")
    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); color: #ffffff; padding: 20px 24px;">
        <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.85;">{escape(todo.organization.name)} &bull; {escape(nudge_label)}</div>
        <h2 style="margin: 6px 0 0; font-size: 20px;">{escape(todo.title)}</h2>
      </div>
      <div style="padding: 24px; background: #ffffff; color: #0f172a;">
        <p style="margin: 0 0 14px;">Hello <strong>{escape(assignee_name)}</strong>,</p>
        <p style="margin: 0 0 18px; color: #475569;">
          This is a {escape(nudge_label.lower())}{escape(sender_note)} for your assigned task.
        </p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin-bottom: 18px;">
          <p style="margin: 0 0 8px;"><strong>Priority:</strong> <span style="color: {priority_color}; font-weight: 700;">{escape(todo.priority)}</span></p>
          <p style="margin: 0 0 8px;"><strong>Deadline:</strong> {escape(todo.deadline.strftime('%Y-%m-%d %H:%M UTC'))} ({escape(time_status)})</p>
          {f'<p style="margin: 0;"><strong>Details:</strong> {escape(todo.description)}</p>' if todo.description else ''}
        </div>
        <p style="margin: 0; font-size: 13px; color: #64748b;">Please open BeforTym to update or complete this task.</p>
      </div>
    </div>
    """

    try:
        msg = EmailMultiAlternatives(
            subject=subject,
            body=text_body,
            from_email=from_email,
            to=[recipient_email],
            connection=connection,
        )
        msg.attach_alternative(html_body, "text/html")
        msg.send(fail_silently=False)

        todo.reminder_sent = True
        todo.reminder_sent_at = timezone.now()
        todo.save(update_fields=['reminder_sent', 'reminder_sent_at'])

        if not is_manual:
            try:
                from todos.models import Notification
                Notification.objects.create(
                    recipient=todo.user,
                    sender=None,
                    organization=todo.organization,
                    todo=todo,
                    notification_type='DEADLINE_SOON',
                    title='Deadline Approaching',
                    message=f"Task {todo.task_code}: {todo.title} is due {time_status}.",
                )
            except Exception as notify_exc:
                logger.warning("Failed to create DEADLINE_SOON notification for todo %s: %s", todo.id, notify_exc)

        return True, f"Reminder email sent to {recipient_email}."
    except Exception as exc:
        logger.warning("Failed to send reminder for todo %s: %s", todo.id, exc)
        return False, f"Failed to send reminder email: {str(exc)}"


def process_due_deadline_reminders(use_console_fallback=False):
    """
    Query organization-only incomplete High/Medium tasks due within 1 hour
    that have not yet had a reminder sent, and dispatch reminder emails.
    """
    now = timezone.now()
    cutoff = now + timedelta(minutes=60)

    due_todos = Todo.objects.filter(
        organization__isnull=False,
        is_completed=False,
        priority__in=['High', 'Medium'],
        deadline__gt=now,
        deadline__lte=cutoff,
        reminder_sent=False,
    ).select_related('user', 'organization')

    checked = 0
    sent = 0
    skipped = 0
    errors = []

    for todo in due_todos:
        checked += 1
        ok, message = send_task_reminder_email(
            todo,
            is_manual=False,
            use_console_fallback=use_console_fallback,
        )
        if ok:
            sent += 1
        else:
            skipped += 1
            errors.append(f"Todo #{todo.id} ({todo.title}): {message}")

    # Also evaluate non-owner organization members for low-performance warnings
    from todos.models import UserProfile
    org_profiles = UserProfile.objects.filter(
        account_type='ORGANIZATION',
        organization__isnull=False,
    ).exclude(role='OWNER').select_related('user', 'organization')

    warnings_sent = 0
    for prof in org_profiles:
        try:
            warn_ok, _ = check_and_send_performance_warning(
                prof.user,
                use_console_fallback=use_console_fallback,
            )
            if warn_ok:
                warnings_sent += 1
        except Exception:
            pass

    return {
        'checked': checked,
        'sent': sent,
        'skipped': skipped,
        'warnings_sent': warnings_sent,
        'errors': errors,
    }


def check_and_send_performance_warning(user, use_console_fallback=False):
    """
    Evaluate an organization member's punctuality score and send a low-performance
    warning email if score < 25 (with anti-spam tracking and role escalation).
    """
    from django.contrib.auth.models import User
    from django.db.models import Q
    from todos.models import UserProfile
    from todos.utils.scoring import calculate_user_performance_score

    profile, _ = UserProfile.objects.get_or_create(user=user)
    if profile.account_type != 'ORGANIZATION' or not profile.organization or profile.role == 'OWNER':
        return False, "Performance warnings apply only to non-owner organization members."

    org = profile.organization
    score = calculate_user_performance_score(user, organization=org)

    if score >= 25:
        if profile.low_performance_alert_sent:
            profile.low_performance_alert_sent = False
            profile.save(update_fields=['low_performance_alert_sent'])
        return False, f"Score {score}/100 is within acceptable range."

    if profile.low_performance_alert_sent:
        return False, f"Low-performance warning already sent for {user.username} (score {score}/100)."

    recipient_email = (user.email or "").strip()
    if not recipient_email:
        return False, f"User '{user.username}' has no email address."

    # Escalation rule: Employee -> Supervisor (fallback Admin); Supervisor -> Admin (OWNER)
    is_target_supervisor = (profile.role == 'SUPERVISOR' or profile.can_supervise)
    if is_target_supervisor:
        escalator = org.owner or User.objects.filter(
            profile__organization=org,
            profile__role='OWNER',
        ).first()
        escalator_role_label = "Organization Admin"
    else:
        escalator = User.objects.filter(
            profile__organization=org
        ).filter(
            Q(profile__role='SUPERVISOR') | Q(profile__can_supervise=True)
        ).exclude(
            profile__role='OWNER'
        ).exclude(
            id=user.id
        ).first()
        if escalator:
            escalator_role_label = "Supervisor"
        else:
            escalator = org.owner
            escalator_role_label = "Organization Admin"

    escalator_name = (escalator.get_full_name() or escalator.username) if escalator else org.name
    escalator_email = (escalator.email or "").strip() if escalator else ""

    email_settings = OrganizationEmailSettings.objects.filter(
        organization=org,
        is_active=True,
    ).first()

    if email_settings:
        connection = get_connection(
            backend='django.core.mail.backends.smtp.EmailBackend',
            host='smtp.gmail.com',
            port=587,
            username=email_settings.sender_email,
            password=email_settings.app_password,
            use_tls=True,
            fail_silently=False,
            timeout=15,
        )
        from_email = f"{escalator_name} ({escalator_role_label} - {org.name}) <{email_settings.sender_email}>"
    elif use_console_fallback:
        connection = get_connection(backend='django.core.mail.backends.console.EmailBackend')
        from_email = f"{escalator_name} ({escalator_role_label} - {org.name}) <noreply@befortym.local>"
    else:
        return False, "Organization mail provider is not configured or automated reminders are paused."

    target_name = user.get_full_name() or user.username
    subject = f"[Performance Warning] Action Required: Your BeforTym Score is Low ({score}/100)"
    warning_statement = (
        "Warning: You must improve your task completion performance and meet upcoming deadlines. "
        "Continued delays may require review by your supervisor/organization admin."
    )
    dashboard_url = "http://localhost:5173/"

    text_body = (
        f"Hello {target_name},\n\n"
        f"Your current BeforTym punctuality performance score in {org.name} is {score}/100 (POOR status).\n"
        f"Your recent task completion timeliness has dropped your performance score below the acceptable threshold (25).\n\n"
        f"{warning_statement}\n\n"
        f"Sent on behalf of: {escalator_name} ({escalator_role_label})\n"
        f"Open your BeforTym dashboard: {dashboard_url}\n"
    )

    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #fecaca; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); color: #ffffff; padding: 20px 24px;">
        <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.9;">{escape(org.name)} &bull; Performance Warning</div>
        <h2 style="margin: 6px 0 0; font-size: 20px;">Action Required: Score {score}/100 (POOR)</h2>
      </div>
      <div style="padding: 24px; background: #ffffff; color: #0f172a;">
        <p style="margin: 0 0 14px;">Hello <strong>{escape(target_name)}</strong>,</p>
        <p style="margin: 0 0 16px; color: #475569;">
          Your recent task completion timeliness in <strong>{escape(org.name)}</strong> has dropped your performance score to
          <strong style="color: #dc2626;">{score}/100 (POOR)</strong>, which is below the acceptable threshold (25).
        </p>
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-left: 4px solid #dc2626; border-radius: 8px; padding: 14px 16px; margin-bottom: 20px; color: #991b1b; font-weight: 600;">
          {escape(warning_statement)}
        </div>
        <p style="margin: 0 0 18px; font-size: 13px; color: #475569;">
          Escalated by: <strong>{escape(escalator_name)}</strong> ({escape(escalator_role_label)})
        </p>
        <a href="{dashboard_url}" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; font-weight: 600; padding: 10px 18px; border-radius: 8px;">
          Open BeforTym Dashboard
        </a>
      </div>
    </div>
    """

    try:
        msg = EmailMultiAlternatives(
            subject=subject,
            body=text_body,
            from_email=from_email,
            to=[recipient_email],
            reply_to=[escalator_email] if escalator_email else None,
            connection=connection,
        )
        msg.attach_alternative(html_body, "text/html")
        msg.send(fail_silently=False)

        profile.low_performance_alert_sent = True
        profile.last_performance_warning_at = timezone.now()
        profile.save(update_fields=['low_performance_alert_sent', 'last_performance_warning_at'])
        return True, f"Performance warning sent to {recipient_email} (score {score}/100)."
    except Exception as exc:
        logger.warning("Failed to send performance warning for %s: %s", user.username, exc)
        return False, f"Failed to send performance warning: {str(exc)}"
