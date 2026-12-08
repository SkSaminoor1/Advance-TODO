from django.core.management.base import BaseCommand
from todos.services.reminders import process_due_deadline_reminders


class Command(BaseCommand):
    help = 'Send automated 1-hour deadline email reminders for organization tasks.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--console-fallback',
            action='store_true',
            help='Use Django console email backend when organization SMTP is not configured.',
        )

    def handle(self, *args, **options):
        use_console = options.get('console_fallback', False)
        result = process_due_deadline_reminders(use_console_fallback=use_console)
        self.stdout.write(
            self.style.SUCCESS(
                f"Checked {result['checked']} due org task(s): "
                f"{result['sent']} sent, {result['skipped']} skipped."
            )
        )
        for err in result['errors']:
            self.stdout.write(self.style.WARNING(f" - {err}"))
