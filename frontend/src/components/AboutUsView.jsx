import React from 'react';
import {
  Briefcase,
  GraduationCap,
  Code2,
  ExternalLink,
  Award,
  Sparkles,
  Mail,
  MapPin,
  ArrowRight,
  Cpu,
  Cloud,
} from 'lucide-react';

export default function AboutUsView({ onNavigateContact }) {
  return (
    <div className="about-page-container">
      {/* Hero Section (Inspired by clean modern portfolio layout) */}
      <section className="about-hero-card">
        <div className="about-hero-content">
          <div className="about-eyebrow">
            <Sparkles size={14} />
            <span>Creator &amp; Full-Stack Engineer</span>
          </div>

          <h1 className="about-hero-title">
            Building Systems That <span className="about-accent-text">Deliver</span>, Scale, and Connect
          </h1>

          <p className="about-hero-bio">
            Hi, I&apos;m <strong>Sk Saminoor Hossain</strong> — a Computer Science graduate and{' '}
            <strong>Software Engineer Trainee at Zenius IT Solutions</strong>, focused on building
            scalable REST APIs, real-time database-driven web applications, and reliable full-stack
            products with <strong>Python, Django, FastAPI, React.js, and AWS</strong>.
          </p>

          <div className="about-cta-row">
            <a
              href="https://www.linkedin.com/in/sk-saminoor-hossain-4a20a2331/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-gradient-cta"
            >
              <span>Connect on LinkedIn</span>
              <ExternalLink size={15} />
            </a>
            <a
              href="https://github.com/SkSaminoor1"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline"
            >
              <Code2 size={16} />
              <span>GitHub Profile</span>
              <ExternalLink size={14} />
            </a>
            {onNavigateContact && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onNavigateContact}
              >
                <span>Contact Us</span>
                <ArrowRight size={15} />
              </button>
            )}
          </div>

          <div className="about-stats-row">
            <div className="about-stat-item">
              <span className="about-stat-num">8.03</span>
              <span className="about-stat-lbl">B.E. CSE CGPA</span>
            </div>
            <div className="about-stat-item">
              <span className="about-stat-num">3+</span>
              <span className="about-stat-lbl">Full-Stack Platforms</span>
            </div>
            <div className="about-stat-item">
              <span className="about-stat-num">2</span>
              <span className="about-stat-lbl">IEEE Publications</span>
            </div>
          </div>
        </div>

        <div className="about-hero-visual">
          <div className="about-portrait-ring">
            <img
              src="/founder-saminoor.jpg"
              alt="Sk Saminoor Hossain"
              className="about-portrait-img"
            />
            <div className="about-float-badge badge-top">
              <Code2 size={14} />
              <span>Django &amp; React</span>
            </div>
            <div className="about-float-badge badge-bottom">
              <Cloud size={14} />
              <span>AWS &amp; Docker</span>
            </div>
            <div className="about-float-badge badge-left">
              <Cpu size={14} />
              <span>AI / R&amp;D</span>
            </div>
          </div>
        </div>
      </section>

      {/* Experience, Education & Skills Grid */}
      <section className="about-details-grid">
        <div className="about-detail-card">
          <div className="about-card-head">
            <Briefcase size={18} className="text-indigo-600" />
            <h3>Work Experience</h3>
          </div>
          <div className="about-timeline">
            <div className="about-timeline-item">
              <div className="timeline-top">
                <strong>Software Engineer Trainee — Zenius IT Solutions</strong>
                <span className="timeline-date">Oct 2026 – Present</span>
              </div>
              <p>
                Developing and maintaining full-stack applications with Python, FastAPI, React.js,
                REST APIs, and PostgreSQL, focusing on reliability, testing, and clean collaboration.
              </p>
            </div>
            <div className="about-timeline-item">
              <div className="timeline-top">
                <strong>Artificial Superintelligence System R&amp;D Intern — Chiac ASI</strong>
                <span className="timeline-date">Feb 2026 – May 2026</span>
              </div>
              <p>
                Designed deterministic state machines and an agent observability layer with Run IDs,
                Pydantic schemas, and PostgreSQL execution logging.
              </p>
            </div>
          </div>
        </div>

        <div className="about-detail-card">
          <div className="about-card-head">
            <GraduationCap size={18} className="text-indigo-600" />
            <h3>Education &amp; Publications</h3>
          </div>
          <div className="about-timeline">
            <div className="about-timeline-item">
              <div className="timeline-top">
                <strong>B.E. in Computer Science &amp; Engineering</strong>
                <span className="timeline-date">2022 – 2026</span>
              </div>
              <p>HKBK College of Engineering, VTU &bull; CGPA: 8.03</p>
            </div>
            <div className="about-timeline-item">
              <div className="timeline-top">
                <strong>
                  <Award size={14} style={{ display: 'inline', marginRight: 4 }} />
                  IEEE &amp; IEEE Xplore Research Papers
                </strong>
                <span className="timeline-date">2025 – 2026</span>
              </div>
              <p>
                Authored both a Survey Research Paper (IEEE) and an Implementation Research Paper
                (IEEE Xplore), alongside Commonwealth Bank Software Engineering Job Simulation.
              </p>
            </div>
          </div>

          <div className="about-contact-meta">
            <span><MapPin size={14} /> Hyderabad, India</span>
            <span><Mail size={14} /> sksaminoor25@gmail.com</span>
          </div>
        </div>
      </section>

      {/* Selected Projects & Stack */}
      <section className="about-detail-card">
        <div className="about-card-head">
          <Code2 size={18} className="text-indigo-600" />
          <h3>Featured Engineering Work &amp; Stack</h3>
        </div>
        <div className="about-projects-grid">
          <div className="about-proj-box">
            <h4>BeforTym — Multi-Tenant Task &amp; Proof-of-Work SaaS</h4>
            <p>
              Multi-tenant workspaces, RBAC, mandatory proof-of-work verification, 0–100 punctuality
              speedometer, APScheduler alerts, immutable audit logs, and multi-sheet .xlsx export.
            </p>
          </div>
          <div className="about-proj-box">
            <h4>Circle Marketplace — Schema-Driven Listings Platform</h4>
            <p>
              Config-driven dynamic forms, atomic wallet transactions with row-level locking &amp;
              idempotency keys, Django REST + React 18 + PostgreSQL.
            </p>
          </div>
          <div className="about-proj-box">
            <h4>Face Recognition Attendance System</h4>
            <p>
              Real-time facial recognition with Python, OpenCV, MediaPipe, and Random Forest paired
              with a FastAPI analytics dashboard.
            </p>
          </div>
        </div>

        <div className="about-skills-pills">
          {['Python', 'Django REST', 'FastAPI', 'React.js', 'PostgreSQL', 'MySQL', 'MongoDB', 'AWS', 'Docker', 'CI/CD', 'OpenCV', 'Git/GitHub'].map((skill) => (
            <span key={skill} className="about-skill-pill">{skill}</span>
          ))}
        </div>
      </section>
    </div>
  );
}
