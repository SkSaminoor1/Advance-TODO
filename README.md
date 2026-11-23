# TaskMaster — Full-Stack TODO Application

A modern, full-stack TODO List web application built with **Django REST Framework (DRF)** on the backend and **React (Vite)** on the frontend, featuring user authentication, customized Django administration, task priority color-coding, and an automated **1-hour deadline notification system** with browser alerts and audio chimes.

---

## Table of Contents
- [Architecture & Tech Stack](#architecture--tech-stack)
- [Directory Structure](#directory-structure)
- [Prerequisites](#prerequisites)
- [Step-by-Step Setup Guide](#step-by-step-setup-guide)
  - [1. Backend Setup (Django & DRF)](#1-backend-setup-django--drf)
  - [2. Create Initial Superuser & Demo Data](#2-create-initial-superuser--demo-data)
  - [3. Frontend Setup (React & Vite)](#3-frontend-setup-react--vite)
- [Testing the 1-Hour Deadline Notification System](#testing-the-1-hour-deadline-notification-system)
- [Admin Portal](#admin-portal)
- [API Endpoints Reference](#api-endpoints-reference)
- [Running Automated Tests](#running-automated-tests)

---

## Architecture & Tech Stack

| Layer | Technology | Key Features |
|---|---|---|
| **Backend** | Python 3, Django, Django REST Framework (`djangorestframework`, `django-cors-headers`) | Built-in Auth, Token Authentication, Custom Django Admin for Tasks & Users, Strict User Task Isolation, RESTful CRUD |
| **Frontend** | React 19, Vite, Standard JavaScript, HTML5, CSS3, `lucide-react` | Responsive Dashboard, Priority Tagging, Active/Completed Tabs, HTML5 Notification API, Web Audio API Sound Chimes |
| **Database** | SQLite (default development DB) | Pre-configured with automatic migrations |

---

## Directory Structure

```
TO-DO/
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── seed_data.py                  # Seed script for superuser & sample tasks
│   ├── todo_backend/
│   │   ├── settings.py               # Django & DRF settings, CORS, Auth
│   │   ├── urls.py                   # Root URLs: /admin/ and /api/
│   │   ├── wsgi.py
│   │   └── asgi.py
│   └── todos/
│       ├── admin.py                  # Customized Task & User Admin with badges
│       ├── models.py                 # Todo model (user, title, deadline, priority, is_completed)
│       ├── serializers.py            # DRF serializers (Todo, User, Register)
│       ├── views.py                  # ViewSet with user isolation & auth endpoints
│       ├── urls.py                   # /api/todos/ and /api/auth/ routing
│       └── tests.py                  # Automated test suite
├── frontend/
│   ├── package.json
│   ├── vite.config.js                # Vite config with backend proxy
│   ├── index.html
│   └── src/
│       ├── App.jsx                   # Main React dashboard & 1-hr alert loop
│       ├── App.css                   # Custom responsive styling
│       ├── index.css
│       ├── api/
│       │   └── client.js             # Token-authenticated API client
│       ├── utils/
│       │   ├── sound.js              # Web Audio API chime generator
│       │   └── dateUtils.js          # Countdown & 1-hour window calculation
│       └── components/
│           ├── Navbar.jsx            # Top navigation & Admin link for staff
│           ├── AuthModal.jsx         # Sign in & registration modal
│           ├── TaskCard.jsx          # Individual task cards with priority badges
│           ├── TaskModal.jsx         # Add/edit task modal with 57m preset
│           ├── NotificationBanner.jsx# Urgent 1-hour banner inside UI
│           ├── StatsOverview.jsx     # Dashboard counters
│           └── TestAlertModal.jsx    # Quick 1-click test center
└── README.md
```

---

## Prerequisites

- **Python**: 3.10 or higher
- **Node.js**: 18.0 or higher
- **npm**: 9.0 or higher

---

## Quick Start (Windows 1-Click Launchers)

For convenience on Windows, you can simply double-click or run:
- **`start_backend.bat`** — Launches the Django server at `http://127.0.0.1:8000/` using the proper environment.
- **`start_frontend.bat`** — Launches the Vite React dev server at `http://localhost:5173/`.

---

## Step-by-Step Setup Guide

### 1. Backend Setup (Django & DRF)

Open a terminal in the project root (`TO-DO`):

#### On Windows (PowerShell):
```powershell
# Navigate to backend directory
cd backend

# Option A: Run directly using the virtual environment python:
.\venv\Scripts\python.exe manage.py runserver

# Option B: If you prefer running standard 'python':
# (Packages are already installed in both virtual environment and system python)
python manage.py runserver

# Note: If PowerShell shows 'activate.ps1 cannot be loaded because running scripts is disabled',
# run this once in PowerShell:
# Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
# .\venv\Scripts\activate
```

#### On Linux / macOS:
```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python3 -m venv venv

# Activate virtual environment
source venv/bin/activate

# Install required Python packages
pip install -r requirements.txt

# Run database migrations
python manage.py migrate
```

---

### 2. Create Initial Superuser & Demo Data

You can automatically seed the database with an admin user and demo tasks (including a task due in 58 minutes to test the 1-hour alert immediately):

```bash
# Run the automated seed script
python seed_data.py
```
> **Default Superuser Credentials:**
> - **Username:** `admin`
> - **Password:** `admin123`
> - **Email:** `admin@example.com`

*Alternatively, create a custom superuser manually:*
```bash
python manage.py createsuperuser
```

#### Start the Django Development Server:
```bash
python manage.py runserver
```
The Django backend will be running at **`http://127.0.0.1:8000/`**.

---

### 3. Frontend Setup (React & Vite)

Open a **second terminal** in the project root:

#### On Windows (PowerShell):
```powershell
# Navigate to frontend directory
cd frontend

# Use npm.cmd (bypasses Windows PowerShell script restriction):
npm.cmd run dev

# Or enable PowerShell scripts permanently:
# Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
# npm run dev
```

#### On Linux / macOS or Command Prompt (cmd.exe):
```bash
# Navigate to frontend directory
cd frontend

# Start the Vite development server
npm run dev
```

Open your browser at **`http://localhost:5173/`**.

---

## Testing the 1-Hour Deadline Notification System

The application includes an automated deadline checker that monitors active tasks against your local time every minute. If any task is **between 55 and 60 minutes away from its deadline** and not marked complete:
1. **Web Audio Sound Chime**: Plays a melodic 3-tone notification arpeggio.
2. **Native Browser Notification**: Triggers an OS-level notification using the HTML5 Notification API.
3. **Urgent In-App Banner**: Displays a glowing orange/red top banner with task details and 1-click completion.
4. **Card Highlight**: The task card highlights with an orange border and alert tag.
5. **Deduplication**: Notified task IDs are persisted in `localStorage` so duplicate alerts do not repeat for the same task.

### How to Test It:

#### Method 1: Log in with Seeded Admin Account
1. Open `http://localhost:5173/` and sign in with `admin` / `admin123`.
2. Allow browser notifications when prompted.
3. The seeded task **"Quarterly Client Roadmap Review"** is set to **58 minutes from now**.
4. The system will immediately detect the 55–60 minute window, play the audio chime, and display the notification banner!

#### Method 2: Click the "Test 1-Hr Alert" Button in the Navbar
1. In the top navbar, click **"Test 1-Hr Alert"**.
2. Select **"Option 1: Add Real Task (Due in 57 mins)"** — this creates a task scheduled 57 minutes from now in the database.
3. Or click **"Option 2: Direct Audio & Banner Test"** to immediately hear the chime and see the notification banner in action.

#### Method 3: Use the Quick Preset in the "Add Task" Modal
1. Click **"+ Add Task"**.
2. Enter a task title.
3. Under the due date picker, click the button **"Due in 57m (Trigger 1-Hr Alert)"**.
4. Click **"Create Task"**. The alert will trigger right away.

---

## Admin Portal

The Django Administration portal has been customized for both **Tasks** and **Users**:

- **URL:** `http://localhost:8000/admin/` (or click the **"Django Admin"** button in the React navbar when logged in as a staff user).
- **Task Customizations:**
  - Priority colored badges (Red = High, Amber = Medium, Green = Low).
  - Status indicator badges (Completed, Overdue, Due in < 1 hr, Active).
  - Filtering by completion status, priority, user, and deadline hierarchy.
  - Search across title, description, and user email/username.
  - Quick inline toggle for completion in the list view.
- **User Customizations:**
  - Displays total task count and active task count per user.
  - Includes a direct **Todo Inline table** inside each user's edit view.

---

## API Endpoints Reference

All endpoints are prefixed with `/api/`.

### Authentication
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register/` | Register new user; returns `{ token, user }` |
| `POST` | `/api/auth/login/` | Authenticate; returns `{ token, user }` |
| `POST` | `/api/auth/logout/` | Revoke current token |
| `GET` | `/api/auth/user/` | Get current authenticated user details |

### Todos (Requires `Authorization: Token <token>`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/todos/` | List user's tasks (supports `?is_completed=false`, `?priority=High`, `?search=...`) |
| `POST` | `/api/todos/` | Create new task for current user |
| `GET` | `/api/todos/{id}/` | Retrieve single task |
| `PATCH` | `/api/todos/{id}/` | Update task fields |
| `DELETE` | `/api/todos/{id}/` | Delete task |
| `POST` | `/api/todos/{id}/toggle/` | Toggle task completion status |
| `GET` | `/api/todos/active/` | Get active (uncompleted) tasks sorted by deadline |
| `GET` | `/api/todos/summary/` | Summary metrics (total, active, completed, high_priority) |

---

## Running Automated Tests

### Backend Unit Tests
To run the automated Django test suite (covering registration, login, user task isolation, and completion toggling):
```bash
cd backend
python manage.py test
```

### Frontend Build Test
To test the production build of the React application:
```bash
cd frontend
npm run build
```
