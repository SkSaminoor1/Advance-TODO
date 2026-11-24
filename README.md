# TaskMaster — Full-Stack Multi-Tenant TODO Application

A modern, full-stack TODO List web application built with **Django REST Framework (DRF)** on the backend and **React (Vite)** on the frontend, featuring **Multi-Tenancy** (Personal Use vs Organization), Role-Based Access Control (RBAC), Employee Workspace Folders, customized Django administration, and an automated **1-hour deadline notification system** with browser alerts and audio chimes.

---

## Table of Contents
- [Multi-Tenancy & Architecture](#multi-tenancy--architecture)
- [Account Types & Roles](#account-types--roles)
- [Directory Structure](#directory-structure)
- [Prerequisites & Running the App](#prerequisites--running-the-app)
- [Employee Invitation & Onboarding Flow](#employee-invitation--onboarding-flow)
- [Employee Workspaces / Folders UI](#employee-workspaces--folders-ui)
- [Testing the 1-Hour Deadline Notification System](#testing-the-1-hour-deadline-notification-system)
- [Pre-Seeded Demo Accounts](#pre-seeded-demo-accounts)
- [API Endpoints Reference](#api-endpoints-reference)
- [Running Automated Tests](#running-automated-tests)

---

## Multi-Tenancy & Architecture

TaskMaster provides two primary modes of operation with strict tenant data isolation:

| Account Type | Description | Visibility & Access Control |
|---|---|---|
| **Personal Use (Default)** | Designed for standard individual users. | **100% Private & Isolated.** Tasks are strictly associated with the personal user. No organization or external user can view or access them. |
| **Organization** | Designed for companies, agencies, and teams. | **Scoped Multi-Tenancy.** Supports an Organization entity with domain validation, employee invite links, and role-based permissions. |

### Organization Roles (RBAC):
1. **Admin / Owner:** Full administrative control. Can manage company settings, invite/remove members, promote supervisors, and view/monitor all employee workspaces.
2. **Supervisor / Manager:** Granted `can_supervise` rights. Can inspect all employee folders, monitor workloads, and review upcoming/urgent deadlines.
3. **Employee:** Standard team member. Can only create, view, edit, and complete their own assigned tasks within the organization.

---

## Pre-Seeded Demo Accounts

To test all account types and roles immediately, run `python seed_data.py` inside `backend/`. The following test accounts are ready:

| Role | Username | Password | Email | Context |
|---|---|---|---|---|
| **Org Admin (Owner)** | `admin` | `admin123` | `admin@acmeworks.com` | Acme Corporation (Owner with full team management & folder view) |
| **Supervisor** | `sarah_manager` | `sarah123` | `sarah@acmeworks.com` | Acme Corporation (Supervisor with employee inspection rights) |
| **Employee** | `marcus_dev` | `marcus123` | `marcus@acmeworks.com` | Acme Corporation (Employee with task due in 56m) |
| **Personal User** | `john_doe` | `john123` | `john.doe@gmail.com` | 100% Private Personal Workspace |

---

## Quick Start Guide

### 1. Backend (Django)
```powershell
cd "Advance-TODO\backend"

# 1. (Optional) Activate your virtual environment if created:
# .\venv\Scripts\Activate.ps1

# 2. Apply database migrations
python manage.py migrate

# 3. Seed demo accounts and sample tasks
python seed_data.py

# 4. Start the Django server
python manage.py runserver
```
> Running at: **`http://127.0.0.1:8000/`**

### 2. Frontend (React + Vite)
In a second terminal:
```powershell
cd "Advance-TODO\frontend"

# 1. Install npm dependencies (if not done yet)
npm install

# 2. Start the Vite dev server
npm run dev
```
> Running at: **`http://localhost:5173/`**

---

## Employee Invitation & Onboarding Flow

1. **Sending Invitations:**
   - Log in as the Organization Owner (`admin` / `admin123`).
   - Click the **"Manage Team"** button in the navbar.
   - Enter an employee email (e.g., `developer@acmeworks.com`).
   - The system checks that the email matches the company domain (`@acmeworks.com`).
   - Click **"Generate Invite Link"**.
2. **Employee Onboarding:**
   - Copy the generated link (e.g. `http://localhost:5173/?invite=<token>`).
   - Open the link in a private/incognito window.
   - The registration modal automatically opens in **"Activate Employee Account"** mode:
     - Organization name and corporate email are pre-filled and locked.
     - The employee enters their username, name, and password.
     - Once submitted, they are automatically logged in and joined to the organization as an Employee.

---

## Employee Workspaces / Folders UI

For Organization Owners and Supervisors:
- In the main interface, toggle to the **"Employee Workspaces / Folders"** tab.
- **Folder Navigation:**
  - Displays each employee in the organization as a folder card (e.g. `📁 Marcus Vance (3 tasks, 1 urgent)`).
  - Shows task counts (Total, Active, Done) and flags members with urgent tasks due in under 1 hour.
- **Folder Drilldown:**
  - Clicking any employee folder opens their dedicated workspace view.
  - Supervisors can inspect the employee's active and completed tasks, filter by priority or search queries.
  - Supervisors can directly click **"Assign Task"** to assign new tasks to that specific employee.

---

## Testing the 1-Hour Deadline Notification System

The application checks active tasks every minute (or 30 seconds):
1. **Window:** Detects incomplete tasks with deadlines **between 55 and 60 minutes away**.
2. **Audio Chime:** Plays a 3-tone melodic alert chime via the Web Audio API.
3. **In-App Urgent Banner:** Displays a glowing top alert banner with 1-click completion.
4. **Browser Notifications:** Native HTML5 desktop notifications (click "Enable Alerts" in the navbar).

---

## API Endpoints Reference

### Authentication
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register/` | Register Personal or Organization account |
| `POST` | `/api/auth/login/` | Sign in; returns `{ token, user }` |
| `POST` | `/api/auth/logout/` | Revoke session token |
| `GET` | `/api/auth/user/` | Retrieve current user profile and role |

### Organization Management & Multi-Tenancy
| Method | Endpoint | Access Level | Description |
|---|---|---|---|
| `POST` | `/api/organization/invite/` | Org Admin | Invite employee with domain validation |
| `GET` | `/api/organization/invite-info/` | Public | Validate invite token for onboarding screen |
| `POST` | `/api/organization/accept-invite/` | Public | Activate employee account via invite token |
| `GET` | `/api/organization/members/` | Org Supervisor/Admin | List team members with task metrics |
| `PATCH` | `/api/organization/members/<id>/` | Org Admin | Update supervisor rights (`can_supervise`) |
| `DELETE` | `/api/organization/members/<id>/` | Org Admin | Remove member from organization |
| `GET` | `/api/organization/invitations/` | Org Admin | List pending invitations |
| `DELETE` | `/api/organization/invitations/<id>/` | Org Admin | Revoke pending invitation |

### Tasks (Scoped by Role & Account Type)
| Method | Endpoint | Query Parameters | Description |
|---|---|---|---|
| `GET` | `/api/todos/` | `?is_completed=`, `?priority=`, `?employee_id=`, `?view=` | List tasks (Personal: private; Employee: own org tasks; Supervisor: org folder tasks) |
| `POST` | `/api/todos/` | — | Create task (allows `assigned_user_id` for supervisors) |
| `GET` | `/api/todos/<id>/` | — | Retrieve task details |
| `PATCH` | `/api/todos/<id>/` | — | Edit task |
| `DELETE` | `/api/todos/<id>/` | — | Delete task |
| `POST` | `/api/todos/<id>/toggle/` | — | Toggle completion status |
| `GET` | `/api/todos/summary/` | `?employee_id=`, `?view=` | Summary counters (total, active, completed, high_priority) |

---

## Running Automated Tests

Run the full Django test suite verifying multi-tenancy isolation and RBAC:
```powershell
cd "Advance-TODO\backend"
python manage.py test
```
